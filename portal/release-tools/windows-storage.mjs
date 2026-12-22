// Run only with the SHA-256 verified preview on a disposable Windows CI worker.
// Exercise the shipping launch path. No debugger, external accounts, or browser data access.
import http from 'node:http';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
assert.equal(process.env.RUNNER_OS,'Windows');
assert.equal(process.env.GITHUB_ACTIONS,'true');
const exe=process.argv[2];
const required=process.argv[3];
if(required)assert.ok(['Chrome','Edge','Brave','Opera','Firefox'].includes(required));
const manifest=JSON.parse(readFileSync(new URL('../downloads/manifest.json',import.meta.url)));
assert.equal(createHash('sha256').update(readFileSync(exe)).digest('hex'),manifest.launcherSha256);
const ps=`
$ErrorActionPreference="Stop"
$type=[Reflection.Assembly]::LoadFile($env:PREVIEW_FILE).GetType("Browser+Selection",$true)
$flags=[Reflection.BindingFlags]'Instance,NonPublic'
$message='open:'+$env:TEST_USER+':'+$env:TEST_PROFILE+':'+$env:TEST_BROWSER+':'+$env:TEST_URL
$request=$type.GetMethod("Parse",[Reflection.BindingFlags]'Static,NonPublic').Invoke($null,@($message))
if (!$request) { throw 'Launcher rejected the selected browser request' }
$browser=$type.GetMethod("Start",$flags).Invoke($request,$null)
if (!$browser) { Write-Output 'Unavailable';exit 3 }
if ($browser.GetType().GetProperty("Name",$flags).GetValue($browser,$null) -cne $env:TEST_BROWSER) { throw 'Wrong installed browser selected' }
Write-Output $browser.ToString()
`;
let test;
const server=http.createServer((req,res)=>{
  if(!test||req.headers.host!==authority||req.method!=='GET'){res.writeHead(404);res.end();return;}
  if(req.url==='/'+test.nonce){
    console.log('Test page requested');
    res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
    res.end(`<!doctype html><title>Temporary browser test ${test.nonce}</title><script>
    const key='smp_ci';
    const saved=localStorage.getItem(key);
    const cookie=document.cookie.split('; ').find(s=>s.startsWith(key+'='));
    const expected=${JSON.stringify(test.before)};
    const value=${JSON.stringify(test.after)};
    // A session cookie may be discarded when the Firefox window closes.
    // Use a 30-minute marker so a clean restart must retain both values.
    const previous=saved===expected && cookie===(expected?key+'='+expected:undefined);
    localStorage.setItem(key,value);document.cookie=key+'='+value+'; Max-Age=1800; SameSite=Strict; Path=/';
    const ok=previous && localStorage.getItem(key)===value && document.cookie.split('; ').includes(key+'='+value);
    fetch('/${test.nonce}/'+(ok?'ok':'error'));
    </script>`);return;
  }
  if(req.url==='/'+test.nonce+'/ok'||req.url==='/'+test.nonce+'/error'){
    res.writeHead(204);res.end();test.complete(req.url.endsWith('/ok'));return;
  }
  res.writeHead(404);res.end();
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const authority='127.0.0.1:'+server.address().port;
let runs=0;
try{
  for(const name of required?[required]:['Chrome','Edge','Brave']){
    const cases=[[91,21,randomUUID()],[91,22,randomUUID()],[92,21,randomUUID()]];
    const first=cases.map(([user,id,key])=>[user,id,null,key]);
    const reuse=cases.map(([user,id,key])=>[user,id,key,key]);
    for(const [user,id,before,after] of [...first,...reuse]){
      const result=new Promise(complete=>{test={nonce:randomUUID(),before,after,complete};});
      console.log('Launching '+name+' for '+user+'/'+id);
      const launch=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',ps],{
        windowsHide:true,timeout:25000,stdio:['ignore','inherit','inherit'],
        env:{...process.env,PREVIEW_FILE:exe,TEST_BROWSER:name,TEST_USER:user,TEST_PROFILE:id,TEST_URL:'http://'+authority+'/'+test.nonce}
      });
      const [status]=await once(launch,'exit');
      if(status===3 && after===cases[0][2] && !before && !required){console.log(name+' unavailable');break;}
      assert.equal(status,0,'Preview launch process failed');
      let timer;
      try{
        assert.equal(await Promise.race([result,new Promise(resolve=>{timer=setTimeout(()=>resolve('timeout'),35000)})]),true,name+' failed marker verification at '+user+'/'+id);
      }finally{clearTimeout(timer);}
      console.log('PASS '+name+' '+user+'/'+id+(before?' reopened':' new'));
      if(name==='Firefox'&&!before){
        // Close only this temporary test window before reopening the Firefox folder.
        const close=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',`
          $app=Get-Process firefox -ErrorAction Stop | Where-Object { $_.MainWindowTitle.Contains($env:TEST_TITLE) }
          if (@($app).Count -ne 1 -or !$app.CloseMainWindow() -or !$app.WaitForExit(15000)) { exit 1 }`],
          {windowsHide:true,timeout:20000,stdio:'inherit',env:{...process.env,TEST_TITLE:'Temporary browser test '+test.nonce}});
        assert.equal((await once(close,'exit'))[0],0,'Firefox test window did not exit');
      }
      if(before)runs++;
    }
  }
  assert.ok(runs>=3,'No supported browser verified');
  if(required)assert.equal(runs,3);
}finally{server.close();server.closeAllConnections();}
