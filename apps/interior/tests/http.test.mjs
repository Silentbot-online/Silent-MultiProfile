import { fileURLToPath } from 'node:url';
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
async function launch(overrides={}){
  const port=await availablePort();
  const child=spawn(process.execPath,['server/index.mjs'],{cwd:fileURLToPath(new URL('..',import.meta.url)),env:{...process.env,PORT:String(port),NODE_ENV:'production',APP_URL:'https://multiprofile.silentbot.online',DB_HOST:'',DB_USER:'',DB_PASSWORD:'',DB_NAME:'',...overrides},stdio:['ignore','pipe','pipe']});
  const url=`http://127.0.0.1:${port}`;
  for(let attempts=0;attempts<80;attempts++){
    if(child.exitCode!==null)throw Error(`Server exited: ${child.exitCode}`);
    try{const response=await fetch(url+"/api/live");if(response.status===200)return {child,url};}catch{}
    await delay(50);
  }
  child.kill();throw Error('Server did not become ready');
}
test('actual HTTP app serves assets, never leaks backend and validates requests',async()=>{
  const {child,url}=await launch();
  try{
    let r=await fetch(url+'/');assert.equal(r.status,404);r=await fetch(url+'/index.html');assert.equal(r.status,404);
    for(const route of ['/login','/register','/forgot','/forgot-password','/resend','/verify-email','/reset-password','/dashboard']){r=await fetch(url+route);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/html/);}
    r=await fetch(url+'/portal-assets/style.css');assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/css/);
    r=await fetch(url+'/portal-assets/app.js');assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/javascript/);
    r=await fetch(url+'/dashboard');assert.equal(r.status,200);assert.match(await r.text(),/portal-assets\/app\.js/);assert.equal(r.headers.get('cache-control'),'no-store');
    for(const path of ['/missing.js','/app.js','/style.css','/assets/legacy.js','/arbitrary','/portal-assets/unknown.svg']){r=await fetch(url+path);assert.equal(r.status,404);}
    r=await fetch(url+'/.env');assert.equal(r.status,404);
    r=await fetch(url+'/server/index.mjs');assert.equal(r.status,404);
    r=await fetch(url+'/portal-assets/portal.webmanifest');assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/application\/manifest\+json/);
    const manifest=await r.json();assert.equal(manifest.start_url,'/dashboard');assert.equal(manifest.display,'standalone');assert.equal(manifest.serviceworker,undefined);
    for(const i of [...manifest.icons,{src:'/portal-assets/touch-180.png',sizes:'180x180'}]){
      r=await fetch(url+i.src);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/png');
      const png=Buffer.from(await r.arrayBuffer());const n=Number(i.sizes.split('x')[0]);assert.equal(png.readUInt32BE(16),n);assert.equal(png.readUInt32BE(20),n);
    }
    r=await fetch(url+'/sw.js');assert.equal(r.status,404);
    r=await fetch(url+'/api/health');assert.equal(r.status,503);assert.equal((await r.json()).ok,false);
    for(const route of ['/api','/api/unknown']){r=await fetch(url+route);assert.equal(r.status,404);assert.match(r.headers.get('content-type'),/application\/json/);}
    r=await fetch(url+'/api/live');assert.equal(r.status,200);assert.equal((await r.json()).ok,true);
    r=await fetch(url+'/api/profiles');assert.equal(r.status,401);
    r=await fetch(url+'/api/login',{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://evil.example'},body:'{}'});assert.equal(r.status,403);
    r=await fetch(url+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'not-json'});assert.equal(r.status,400);
    r=await fetch(url+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'[]'});assert.equal(r.status,400);
    r=await fetch(url+'/api/login',{method:'POST',body:'{}'});assert.equal(r.status,415);
    r=await fetch(url+'/api/login',{method:'PATCH',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(r.status,405);
  }finally{child.kill('SIGTERM');await Promise.race([once(child,'exit'),delay(2000)]);}
});

// Local development must permit loopback origins without weakening production origin enforcement.
test('development origin fallback permits local requests and rejects foreign origins',async()=>{
  const {child,url}=await launch({NODE_ENV:'development',APP_URL:''});
  try{
    const options={method:'POST',headers:{'Content-Type':'application/json','Origin':url},body:'{}'};
    let r=await fetch(url+'/api/register',options);
    assert.equal(r.status,503);
    assert.match((await r.json()).error,/Verification email is not configured/);
    r=await fetch(url+'/api/register',{...options,headers:{...options.headers,Origin:'https://evil.example'}});
    assert.equal(r.status,403);
  }finally{child.kill('SIGTERM');await Promise.race([once(child,'exit'),delay(2000)]);}
});
