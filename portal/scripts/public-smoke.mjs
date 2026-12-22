// One bounded, anonymous deployment check for these two portal origins.
// No credentials, redirects, private session data or request bodies in logs.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {initializeDatabase} from '../src/database/schema.mjs';
import {verifyMail} from '../src/services/email.mjs';
import {getRelease} from '../src/services/releases.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const live='https://multiprofile.silentbot.online';
const stage='https://flowing-mediumblue-deer-51.hostingersite.com';
export async function reportReadiness(){
  const origin=process.env.APP_URL?.replace(/\/$/,'');
  if(process.env.NODE_ENV!=='production'||![live,stage].includes(origin))return;
  let step='schema';
  try{
    await initializeDatabase();
    if(origin===live){
      step='mail';
      if(!await verifyMail())throw Error();
    }
    step='packages';
    const release=await getRelease();
    if(release.files.length!==2)throw Error();
    const js=await readFile(new URL('../dist/app.js',import.meta.url));
    const tag=hash(js).slice(0,12);
    console.log('Readiness PASS schema '+(origin===live?'SMTP ':'')+'packages '+tag);
    await new Promise(resolve=>setTimeout(resolve,5000));
    const deadline=AbortSignal.timeout(24000);
    async function check(route,status,verify,method='GET'){
      const res=await fetch(origin+route,{method,redirect:'manual',signal:deadline,headers:{'cache-control':'no-cache'}});
      if(res.status!==status||!await verify(res))throw Error();
    }
    step='public HTTPS';
    for(const route of ['/','/login','/dashboard/account','/downloads']){
      await check(route,200,async r=>(await r.text()).includes('/app.js?v='+tag));
    }
    step='web bundle';
    await check('/app.js?v='+tag,200,async r=>hash(Buffer.from(await r.arrayBuffer()))===hash(js));
    step='health';
    await check('/api/live',200,async r=>(await r.json()).release===release.version);
    await check('/api/health',origin===live?200:503,async r=>{
      const body=await r.json();
      return origin===live?body.ok===true:body.error==='Mail service unavailable';
    });
    step='authorization';
    await check('/api/me',401,async r=>Boolean((await r.json()).error));
    step='release catalogue';
    await check('/api/releases',200,async r=>{
      const remote=await r.json();
      return remote.version===release.version&&remote.files.length===release.files.length&&release.files.every(pkg=>
        remote.files.some(x=>x.kind===pkg.kind&&x.url===pkg.url&&x.sha256===pkg.sha256&&x.bytes===pkg.bytes));
    });
    for(const pkg of release.files){
      step=pkg.kind;
      await check(pkg.url,200,async r=>
        r.headers.get('content-type')===(pkg.kind==='windows-setup'?'application/octet-stream':'application/vnd.android.package-archive')&&
        r.headers.get('content-disposition')==='attachment; filename="'+pkg.file+'"'&&
        hash(Buffer.from(await r.arrayBuffer()))===pkg.sha256);
    }
    step='retired ZIPs';
    for(const kind of ['source','preview'])for(const method of ['GET','HEAD']){
      await check('/downloads/portal-windows-'+kind+'-1.1.0.zip',404,async r=>!r.headers.has('content-disposition'),method);
    }
    console.log('HTTPS PASS pages bundle health authorization EXE APK and retired ZIPs '+tag);
  }catch(err){
    const code=String(err?.cause?.code||err?.code||'CHECK').replace(/[^A-Z_0-9]/g,'').slice(0,40);
    console.error('Readiness CHECK '+step+' '+code);
  }
}
