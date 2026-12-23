import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

async function availablePort(){
  const listener=net.createServer();listener.listen(0,'127.0.0.1');
  await once(listener,'listening');const port=listener.address().port;
  await new Promise(resolve=>listener.close(resolve));return port;
}
async function launchTCP(overrides={}){
  const port=await availablePort();
  const child=spawn(process.execPath,['src/backend/index.mjs'],{cwd:fileURLToPath(new URL('..',import.meta.url)),env:{...process.env,PORT:String(port),NODE_ENV:'production',APP_URL:'https://multiprofile.silentbot.online',DB_HOST:'',DB_USER:'',DB_PASSWORD:'',DB_NAME:'',SMTP_USER:'',SMTP_PASS:'',...overrides},stdio:['ignore','pipe','pipe']});
  const url=`http://127.0.0.1:${port}`;
  for(let attempts=0;attempts<80;attempts++){
    if(child.exitCode!==null)throw Error(`Server exited: ${child.exitCode}`);
    try{const response=await fetch(url);if(response.status===200)return {child,url,fetch:globalThis.fetch};}catch(e){if(e.cause?.code==='EACCES'){child.kill();throw Error('Loopback HTTP unavailable (EACCES)');}}
    await delay(50);
  }
  child.kill();throw Error('Server did not become ready');
}
test('browser start page and request-only connection report work without an account',async()=>{
  const {child,url,fetch}=await launch();
  try{
    for(const path of ['/start','/start/']){
      const page=await fetch(url+path);
      assert.equal(page.status,200);
      assert.match(page.headers.get('content-type'),/text\/html/);
      assert.equal(page.headers.get('x-robots-tag'),'noindex, nofollow');
      assert.equal(page.headers.get('cache-control'),'no-store');
      assert.equal(page.headers.get('referrer-policy'),'no-referrer');
      assert.match(page.headers.get('permissions-policy'),/geolocation=\(\)/);
      assert.doesNotMatch(page.headers.get('content-security-policy'),/https?:/);
      assert.equal(page.headers.get('set-cookie'),null);
      const html=await page.text();
      assert.match(html,/<title>Connection &amp; device \| Silent MultiProfile<\/title>/);
      assert.match(html,/name="robots" content="noindex, nofollow"/);
      assert.match(html,/<main>/);
      assert.match(html,/\/app\.js\?v=[a-f0-9]{12}/);
      assert.match(html,/\/style\.css\?v=[a-f0-9]{12}/);
      assert.doesNotMatch(html,/landing-hero|fonts\.googleapis|fonts\.gstatic/);
    }
    assert.equal((await fetch(url+'/start',{method:'POST'})).status,405);
    const report=await fetch(url+'/api/connection');
    assert.equal(report.status,200);
    assert.equal(report.headers.get('cache-control'),'no-store');
    assert.equal(report.headers.get('cross-origin-resource-policy'),'same-origin');
    assert.equal(report.headers.get('set-cookie'),null);
    const value=await report.json();
    assert.deepEqual(value,value.source==='local'?{address:'127.0.0.1',source:'local'}:{address:null,source:'unavailable'});
    const relay=await fetch(url+'/api/connection',{headers:{'X-Forwarded-For':'192.0.2.11, 198.51.100.6'}});
    assert.deepEqual(await relay.json(),{address:'198.51.100.6',source:'relay'});
    assert.equal((await fetch(url+'/api/connection?address=192.0.2.11')).status,400);
  }finally{if(child.close)await new Promise(resolve=>child.close(resolve));else {child.kill('SIGTERM');await Promise.race([once(child,'exit'),delay(2000)]);}}
});
test('actual HTTP app serves assets, never leaks backend and validates requests',async()=>{
  const {child,url,fetch}=await launch();
  try{
    let r=await fetch(url+'/');assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/html/);assert.match(await r.text(),/Digital Identity Management/);
    for(const route of ['/login','/register','/forgot','/resend','/forgot-password','/reset-password','/verify-email','/resend-verification','/login/','/dashboard/devices','/dashboard/profiles','/dashboard/account','/dashboard/admin','/dashboard/activity','/dashboard/settings','/privacy','/terms','/about','/contact']){r=await fetch(url+route);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/html/);}
    r=await fetch(url+'/style.css');assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/css/);
    r=await fetch(url+'/app.js');assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/javascript/);
    for(const path of ['/dashboard','/dashboard/profiles','/dashboard/devices','/dashboard/settings','/dashboard/account','/dashboard/team','/dashboard/browsers','/dashboard/activity']){
      r=await fetch(url+path);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/html/);
      assert.equal(r.headers.get('cache-control'),'no-store');
      const html=await r.text();assert.match(html,/id="root".*Opening your workspace/);
      assert.doesNotMatch(html,/<div class="public-site"|landing-hero/);assert.match(html,/app\.js/);
    }
    for(const path of ['/downloads','/dashboard/browsers']){r=await fetch(url+path);assert.equal(r.status,200);assert.match(await r.text(),/app\.js/);}
    const catalogue=await (await fetch(url+'/api/releases')).json();
    assert.equal(catalogue.version,'1.1.0');
    assert.deepEqual(catalogue.files.map(x=>x.kind).sort(),['android-apk','windows-setup']);
    assert.equal(catalogue.files.find(x=>x.kind==='windows-setup').url,'/downloads/Silent-MultiProfile-Setup-1.1.0.exe');
    assert.equal(catalogue.files.find(x=>x.kind==='android-apk').url,'/downloads/Silent-MultiProfile-1.1.0.apk');
    for(const kind of ['source','preview'])for(const method of ['GET','HEAD']){
      const stale=await fetch(url+'/downloads/portal-windows-'+kind+'-1.1.0.zip',{method});
      assert.equal(stale.status,404);
      assert.equal(stale.headers.has('content-disposition'),false);
    }
    for(const file of catalogue.files){
      const setup=file.kind==='windows-setup';
      const head=await fetch(url+file.url,{method:'HEAD'});
      assert.equal(head.status,200);
      assert.equal((await head.arrayBuffer()).byteLength,0);
      assert.equal(head.headers.get('content-length'),String(file.bytes));
      assert.equal(head.headers.get('etag'),'"'+file.sha256+'"');
      const download=await fetch(url+file.url);
      assert.equal(download.status,200);
      assert.equal(download.headers.get('content-type'),setup?'application/octet-stream':'application/vnd.android.package-archive');
      assert.equal(head.headers.get('content-type'),download.headers.get('content-type'));
      assert.equal(download.headers.get('content-disposition'),'attachment; filename="'+file.file+'"');
      assert.equal(download.headers.get('x-content-type-options'),'nosniff');
      assert.match(download.headers.get('cache-control'),/no-cache/);
      const bytes=Buffer.from(await download.arrayBuffer());
      assert.equal(bytes.length,file.bytes);
      assert.equal(bytes.subarray(0,2).toString(),setup?'MZ':'PK');
      if(!setup)assert.ok(bytes.includes('AndroidManifest.xml')&&bytes.includes('classes.dex'));
      assert.equal(createHash('sha256').update(bytes).digest('hex'),file.sha256);
    }
    for(const path of ['/downloads/portal-missing.zip','/downloads/manifest.json','/windows/Browser.cs','/downloads/portal-1.1.0.exe','/downloads/Silent-MultiProfile-Setup-1.1.0.exe.bak','/downloads/Silent-MultiProfile-Setup-1.0.0.exe'])assert.equal((await fetch(url+path)).status,404);
    assert.equal((await fetch(url+'/downloads/Silent-MultiProfile-Setup-1.1.0.exe',{method:'POST'})).status,405);
    for(const path of ['/package.json','/unknown','/database/schema.sql','/scripts/migrate.mjs'])assert.equal((await fetch(url+path)).status,404);
    for(const path of ['/api/me','/api/account/profile-tools','/api/account/preferences','/api/account/network-references','/api/admin/stats','/api/profiles','/api/devices','/api/auth/sessions','/api/profiles?archived=1','/api/account/activity'])assert.equal((await fetch(url+path)).status,401);
    for(const path of ['/api/auth/verify-email','/api/auth/reset-password','/api/auth/login']){
      r=await fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
      assert.equal(r.status,400);
    }
    for(const [method,route] of [['PUT','account'],['POST','account/password'],['DELETE','devices/others'],['PUT','devices/current/profile'],['POST','profiles/1/restore']]){
      const denied=await fetch(url+'/api/'+route,{method,headers:{'Content-Type':'application/json'},body:'{}'});
      assert.equal(denied.status,401,route);
    }
    for(const path of ['/manifest.json','/manifest.webmanifest','/logo.svg','/touch-180.png','/icon-192.png','/icon-512.png'])assert.equal((await fetch(url+path)).status,200,path);
    r=await fetch(url+'/missing.js');assert.equal(r.status,404);
    r=await fetch(url+'/.env');assert.equal(r.status,404);
    r=await fetch(url+'/src/backend/index.mjs');assert.equal(r.status,404);
    r=await fetch(url+'/api/health');assert.equal(r.status,503);assert.equal((await r.json()).ok,false);
    for(const route of ['/api','/api/unknown']){r=await fetch(url+route);assert.equal(r.status,404);assert.match(r.headers.get('content-type'),/application\/json/);}
    r=await fetch(url+'/api/live');assert.equal(r.status,200);assert.equal((await r.json()).ok,true);
    r=await fetch(url+'/api/profiles');assert.equal(r.status,401);
    r=await fetch(url+'/api/login',{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://evil.example'},body:'{}'});assert.equal(r.status,403);
    r=await fetch(url+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'not-json'});assert.equal(r.status,400);
    r=await fetch(url+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'[]'});assert.equal(r.status,400);
    r=await fetch(url+'/api/login',{method:'POST',body:'{}'});assert.equal(r.status,415);
    r=await fetch(url+'/api/login',{method:'PATCH',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(r.status,405);
  }finally{if(child.close)await new Promise(resolve=>child.close(resolve));else {child.kill('SIGTERM');await Promise.race([once(child,'exit'),delay(2000)]);}}
});

// Local development must permit loopback origins without weakening production origin enforcement.
test('development origin fallback permits local requests and rejects foreign origins',async()=>{
  const {child,url,fetch}=await launch({NODE_ENV:'development',APP_URL:''});
  try{
    const options={method:'POST',headers:{'Content-Type':'application/json','Origin':url},body:'{}'};
    let r=await fetch(url+'/api/register',options);
    assert.equal(r.status,503);
    assert.match((await r.json()).error,/Verification email is not configured/);
    r=await fetch(url+'/api/register',{...options,headers:{...options.headers,Origin:'https://evil.example'}});
    assert.equal(r.status,403);
  }finally{if(child.close)await new Promise(resolve=>child.close(resolve));else {child.kill('SIGTERM');await Promise.race([once(child,'exit'),delay(2000)]);}}
});

import http from 'node:http';
import {randomUUID} from 'node:crypto';
// An IPC socket exercises the same Node HTTP parser and request handler on
// workstations where Windows disallows even 127.0.0.1 outbound TCP.
async function launch(overrides={}){
  if(process.platform!=='win32'||process.env.TEST_TCP==='1')return launchTCP(overrides);
  Object.assign(process.env,{NODE_ENV:'production',APP_URL:'https://multiprofile.silentbot.online',DB_HOST:'',DB_USER:'',DB_PASSWORD:'',DB_NAME:'',SMTP_USER:'',SMTP_PASS:''},overrides);
  const socketPath=String.raw`\\.\pipe\smp-`+randomUUID();
  const {handleRequest}=await import('../src/backend/app.mjs?run='+randomUUID());
  const child=http.createServer(handleRequest);
  child.listen(socketPath);await once(child,'listening');
  const url='http://127.0.0.1:3000';
  const fetch=(path,opts={})=>new Promise((resolve,reject)=>{
    const target=new URL(path);
    const req=http.request({socketPath,path:target.pathname+target.search,method:opts.method||'GET',agent:false,headers:{Host:target.host,...(opts.body?{'Content-Length':Buffer.byteLength(opts.body)}:{}),...opts.headers}},res=>{
      const chunks=[];
      res.on('data',v=>chunks.push(v)).on('error',reject).on('end',()=>resolve(new Response(Buffer.concat(chunks),{status:res.statusCode,headers:res.headers})));
    });
    req.on('error',reject);
    req.end(opts.body);
  });
  return {child,url,fetch};
}

test('company pages and public reference documents are usable before JavaScript',async()=>{
  const {child,url,fetch}=await launch();
  try{
    for(const [route,type] of [['/about','AboutPage'],['/contact','ContactPage']]){
      const r=await fetch(url+route);
      assert.equal(r.status,200);
      assert.ok(r.headers.get('link').includes(route+'.md'));
      const html=await r.text();
      assert.match(html,/class="company-page"/);
      assert.equal((html.match(/<main\b/g)||[]).length,1);
      assert.equal((html.match(/rel="canonical"/g)||[]).length,1);
      assert.equal((html.match(/name="description"/g)||[]).length,1);
      assert.doesNotMatch(html,/landing-hero|domain-card/);
      const graph=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
      assert.equal(graph.find(n=>n['@type']===type).url,'https://multiprofile.silentbot.online'+route);
      const support=graph.find(n=>n['@type']==='Organization');
      assert.equal(support.email,'support@silentbot.online');
      assert.equal(support.telephone,'+15304816886');
      const md=await fetch(url+route+'.md');
      assert.match(md.headers.get('content-type'),/text\/markdown/);
      const body=await md.text();
      assert.match(body,/^# /);
      assert.doesNotMatch(body,/<script|<a href=|<br>/i);
      if(type==='ContactPage')assert.match(body,/Silicon Tower, Tech Avenue/);
    }
    assert.match(await (await fetch(url+'/llms.txt')).text(),/contact\.md/);
    assert.equal((await fetch(url+'/about.md',{method:'HEAD'})).status,200);
    assert.equal((await fetch(url+'/dashboard.md')).status,404);
  }finally{if(child.close)await new Promise(resolve=>child.close(resolve));else {child.kill('SIGTERM');await Promise.race([once(child,'exit'),delay(2000)]);}}
});
