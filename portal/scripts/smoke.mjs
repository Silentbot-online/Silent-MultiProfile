/** Read-only deployment smoke test; no real accounts, mail or DB writes. */
import {createHash} from 'node:crypto';
import {getRelease} from '../src/services/releases.mjs';
const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:3000';
const degraded = process.env.SMOKE_EXPECT_DEGRADED === '1';
const origin = new URL(base);
if (!['http:', 'https:'].includes(origin.protocol)) throw Error('SMOKE_BASE_URL must use HTTP(S)');
if (origin.username || origin.password) throw Error('Credentials are not allowed in SMOKE_BASE_URL');

let failed = false;
async function check(path, expectedStatus, contentType, verify, method='GET') {
  try {
    const res = await fetch(new URL(path, origin), {method,signal: AbortSignal.timeout(25000), redirect:'manual'});
    const type = res.headers.get('content-type') || '';
    const binary = contentType==='application/octet-stream'||contentType==='application/vnd.android.package-archive';
    const body = binary ? Buffer.from(await res.arrayBuffer()) : await res.text();
    const ok = res.status === expectedStatus && type.includes(contentType) && (!verify || verify(body,res.headers));
    console.log(`${ok ? 'PASS' : 'FAIL'} ${path} expected=${expectedStatus} actual=${res.status} type=${type.split(';')[0]}`);
    if (!ok) failed = true;
  } catch (err) {
    failed = true;
    console.log(`FAIL ${path} error=${err.name}`);
  }
}
await check('/', 200, 'text/html', body => body.includes('Silent MultiProfile'));
await check('/start',200,'text/html',(body,headers)=>
  body.includes('<title>Connection &amp; device | Silent MultiProfile</title>')&&body.includes('/app.js?v=')&&
  !body.includes('fonts.googleapis.com')&&headers.get('cache-control')?.includes('no-store')&&
  headers.get('x-robots-tag')?.includes('noindex'));
for(const path of ['/login','/register','/forgot','/forgot-password','/reset-password','/verify-email','/resend','/downloads','/dashboard/browsers','/dashboard/settings','/dashboard','/privacy','/terms','/about','/contact'])await check(path,200,'text/html',html=>html.includes('/app.js'));
await check('/app.js', 200, 'javascript', body => body.includes('Silent MultiProfile'));
await check('/api/live', 200, 'application/json', body => JSON.parse(body).ok === true);
const release=await getRelease();
await check('/api/releases',200,'application/json',body=>{
  const remote=JSON.parse(body);
  return release.files.length===2&&remote.files.length===2&&remote.version===release.version&&release.files.every(pkg=>
    remote.files.some(x=>x.kind===pkg.kind&&x.url===pkg.url&&x.sha256===pkg.sha256&&x.bytes===pkg.bytes));
});
for(const file of release.files){
  await check(file.url,200,file.kind==='windows-setup'?'application/octet-stream':'application/vnd.android.package-archive',(body,headers)=>
    headers.get('content-disposition')==='attachment; filename="'+file.file+'"'&&
    body.length===file.bytes&&createHash('sha256').update(body).digest('hex')===file.sha256);
}
for(const kind of ['source','preview'])for(const method of ['GET','HEAD']){
  await check('/downloads/portal-windows-'+kind+'-1.1.0.zip',404,'application/json',(_,headers)=>!headers.has('content-disposition'),method);
}
await check('/api/not-an-endpoint', 404, 'application/json', body => Boolean(JSON.parse(body).error));
await check('/api/account/profile-tools',401,'application/json',body=>Boolean(JSON.parse(body).error));
await check('/api/account/network-references',401,'application/json',body=>Boolean(JSON.parse(body).error));
await check('/dashboard/devices',200,'text/html',body=>body.toString().includes('app.js'));
await check('/api/connection',200,'application/json',(body,headers)=>{
  const value=JSON.parse(body);
  if(['peer','relay','local','unavailable'].includes(value.source))console.log('Connection report type',value.source);
  return headers.get('cache-control')?.includes('no-store')&&['peer','relay','local','unavailable'].includes(value.source)&&
    (value.source==='unavailable'?value.address===null:typeof value.address==='string'&&value.address.length>0);
});
await check('/api/account/preferences', 401, 'application/json', body => Boolean(JSON.parse(body).error));
await check('/api/me', 401, 'application/json', body => Boolean(JSON.parse(body).error));
await check('/api/health', degraded ? 503 : 200, 'application/json', body => JSON.parse(body).ok === !degraded);
if (failed) process.exitCode = 1;
