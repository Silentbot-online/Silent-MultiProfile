// Optional manual QA page. This process uses synthetic markers only.
// Nothing is read from a browser profile directory, logged from requests or forwarded.
import http from 'node:http';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';

const html='<!doctype html><meta charset="utf-8"><title>Profile storage check</title>'+
'<h1>Profile storage check</h1><p>Use a disposable profile. Compare the labels in two separate browsers or profiles, then reopen the first profile.</p>'+
'<p id="result">Storage unavailable.</p><button id="clear">Clear these two test markers</button><script src="/proof.js"></script>';
const script=[
  "const key='smp_manual_check_120';",
  "const result=document.getElementById('result');",
  "const marker=localStorage.getItem(key)||crypto.randomUUID();",
  "localStorage.setItem(key,marker);",
  "const read=()=>document.cookie.split('; ').find(x=>x.startsWith(key+'='))?.split('=')[1];",
  "if(!read())document.cookie=key+'='+marker+'; Path=/; Max-Age=1800; SameSite=Strict';",
  "result.textContent='Test marker '+marker+' | '+(read()===marker?'Cookie matches':'Cookie mismatch or cookies disabled');",
  "document.getElementById('clear').onclick=()=>{localStorage.removeItem(key);document.cookie=key+'=; Path=/; Max-Age=0; SameSite=Strict';result.textContent='Cleared. Close this tab.'};"
].join('\n');
const host='127.0.0.1:39871';
const server=http.createServer((req,res)=>{
  if(req.method!=='GET'||req.headers.host!==host||!['/','/proof.js'].includes(req.url)){
    res.writeHead(404);res.end();return;
  }
  res.writeHead(200,{'Content-Type':(req.url==='/'?'text/html':'text/javascript')+'; charset=utf-8',
    'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'"});
  res.end(req.url==='/'?html:script);
});
if(process.argv[2]==='--self-test'){
  new Script(script);
  if(process.platform==='win32')server.listen('\\\\.\\pipe\\smp-marker-'+randomUUID());
  else server.listen(0,'127.0.0.1');
  await once(server,'listening');
  try{
    const address=server.address();
    const send=(path,authority)=>new Promise((resolve,reject)=>{
      http.get({...(typeof address==='string'?{socketPath:address}:{host:'127.0.0.1',port:address.port}),
        path,headers:{Host:authority},agent:false},response=>{
          let body='';
          response.on('data',data=>body+=data);
          response.on('end',()=>resolve([response.statusCode,body]));
        }).on('error',reject);
    });
    assert.deepEqual(await send('/',host),[200,html]);
    assert.deepEqual(await send('/proof.js',host),[200,script]);
    assert.deepEqual(await send('/unexpected',host),[404,'']);
    assert.deepEqual(await send('/','example.invalid'),[404,'']);
    console.log('PASS test-page delivery and route boundaries');
  }finally{server.close();}
}else{
  server.listen(39871,'127.0.0.1',()=>console.log('Open http://127.0.0.1:39871/ on this Windows PC. Press Ctrl+C to stop.'));
}
