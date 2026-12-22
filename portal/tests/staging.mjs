// CLI only. A separate process runs with a disposable TLS mail receiver. No QA route exists.
import {readFileSync,mkdtempSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync,spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import {randomUUID,randomBytes} from 'node:crypto';
import http from 'node:http';
import {getPool} from '../src/database/db.mjs';
import {totpCode} from '../src/services/totp.mjs';
import {captureMail} from './smtp-capture.mjs';
import {checkTables} from '../src/database/schema.mjs';
const origin=process.env.APP_URL;
console.log('QA PASS runner');
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
let step='isolation';
function guard(){
  if(!/^https:\/\/[a-z0-9-]+\.hostingersite\.com$/.test(origin)||process.env.SMP_STAGE!=='mpqa1222'||
    !/^u\d+_mpqa1222$/.test(process.env.DB_NAME)||process.env.DB_NAME!==process.env.DB_USER)throw Error('Isolation required');
}
function ok(condition){if(!condition)throw Error('Assertion failed');}
async function prepare(){
  guard();
  step='mysql';
  const db=await getPool();
  const [tables]=await db.query('SHOW TABLES');
  if(!tables.length){
    for(const name of ['database/schema.sql','database/seed.sql']){
      const source=read(name).replace(/^--.*$/gm,'');
      for(const sql of source.split(';').map(s=>s.trim()).filter(Boolean))await db.query(sql);
    }
  }
  await checkTables(db);
  await db.end();
  console.log('QA PASS isolated schema');
  step='certificate';
  const dir=mkdtempSync(join(tmpdir(),'smp-sink-'));
  const key=join(dir,'key.pem'),cert=join(dir,'cert.pem');
  try{
    execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',key,'-out',cert,'-subj','/CN=127.0.0.1','-days','1','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1'],{stdio:'ignore',timeout:15000});
    step='child';
    const child=spawn(process.execPath,[fileURLToPath(import.meta.url),'--isolated'],{env:{...process.env,NODE_EXTRA_CA_CERTS:cert,QA_KEY:key},stdio:['ignore','pipe','ignore'],timeout:90000});
    let output='';
    child.stdout.on('data',c=>{output+=c.toString();});
    const [code]=await once(child,'close');
    for(const line of output.split('\n'))if(/^QA (PASS|FAIL) [a-zA-Z0-9_ -]+$/.test(line))console.log(line);
    ok(code===0);
  }finally{
    for(const f of [cert,key])try{unlinkSync(f);}catch{}
    try{rmdirSync(dir);}catch{}
  }
}
async function run(){
  guard();
  step='transport';
  const initialError=console.error;
  console.error=(msg,code,status)=>{if(msg==='SMTP readiness failed')console.log('QA FAIL mail '+code+' '+status);else initialError(msg);};
  let {handleRequest}=await import('../src/backend/app.mjs');
  const server=http.createServer((req,res)=>handleRequest(req,res));
  const socketPath=join(tmpdir(),'smp-'+randomUUID()+'.sock');
  server.listen(socketPath);await once(server,'listening');
  const a={},b={},other={};
  const rand=()=>randomBytes(18).toString('hex');
  const loginA={email:'member-'+randomUUID()+'@stage.invalid',password:rand()};
  const loginB={email:'member-'+randomUUID()+'@stage.invalid',password:rand()};
  const request=async(jar,route,method='GET',body,expected=200,withCSRF=true)=>{
    if(step.startsWith('routes'))step='routes '+route.replaceAll('/','_');
    const agent=jar===other?'SilentMultiProfile/1.1 (Windows NT 10.0)':
      jar===b?'Mozilla/5.0 (iPhone) Mobile Safari/604.1':'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0';
    const headers={Origin:origin,Accept:'application/json','User-Agent':agent};
    if(jar.cookie)headers.Cookie=jar.cookie;
    if(jar.account!==undefined)headers['X-Portal-Account']=String(jar.account);
    if(method!=='GET')headers['Content-Type']='application/json';
    if(jar.csrf&&withCSRF)headers['X-CSRF-Token']=jar.csrf;
    const content=body===undefined?'':JSON.stringify(body);
    if(content)headers['Content-Length']=Buffer.byteLength(content);
    const prior=step;step+=' '+method+' '+route.split('/').slice(0,3).join('_').replace(/[^a-zA-Z_0-9-]/g,'');
    const res=await new Promise((resolve,reject)=>{
      const client=http.request({socketPath,method,path:route,headers,agent:false,signal:AbortSignal.timeout(10000)},reply=>{
        const chunks=[];
        reply.on('data',chunk=>chunks.push(chunk)).on('error',reject).on('end',()=>resolve(new Response(Buffer.concat(chunks),{status:reply.statusCode,headers:reply.headersDistinct?Object.entries(reply.headersDistinct).flatMap(([k,vs])=>vs.map(v=>[k,v])):reply.headers})));
      });
      client.on('error',reject);client.end(content);
    });
    if(res.status!==expected){step+=' '+route.split('/').slice(0,3).join('_').replace(/[^a-zA-Z_0-9-]/g,'')+' http '+res.status;throw Error('Status');}
    step=prior;
    const cookies=res.headers.getSetCookie().map(c=>c.split(';')[0]);
    if(cookies.length){jar.cookie=cookies.join('; ');jar.csrf=cookies.find(v=>v.startsWith('__Host-smp_csrf='))?.split('=')[1];}
    if(route.startsWith('/api/')){ok(res.headers.get('content-type').includes('application/json'));return res.json();}
    return res.text();
  };
  const pass=title=>console.log('QA PASS '+title);
  step='routes';
  const start=await request({},'/start');
  ok(start.includes('<title>Connection &amp; device | Silent MultiProfile</title>')&&start.includes('/app.js?v=')&&!start.includes('fonts.googleapis.com'));
  const report=await request({},'/api/connection');
  ok(report.source==='unavailable'&&report.address===null);
  await request({},'/api/connection?address=192.0.2.11','GET',undefined,400);
  pass('public browser start and connection without signed-in session');
  for(const page of ['/','/login','/register','/dashboard','/dashboard/devices','/dashboard/profiles','/dashboard/activity','/dashboard/account','/dashboard/browsers','/dashboard/settings','/dashboard/team','/downloads'])ok((await request({},page)).includes('/app.js'));
  await request({},'/api/unknown','GET',undefined,404);
  ok((await request({},'/api/live')).release==='1.1.0');
  const releases=await request({},'/api/releases');
  ok(releases.version==='1.1.0'&&releases.files.length===2&&releases.files.every(file=>file.bytes>0&&file.sha256.length===64));
  ok(releases.files.find(x=>x.kind==='windows-setup')?.url==='/downloads/Silent-MultiProfile-Setup-1.1.0.exe');
  ok(releases.files.find(x=>x.kind==='android-apk')?.url==='/downloads/Silent-MultiProfile-1.1.0.apk');
  for(const kind of ['source','preview'])for(const method of ['GET','HEAD']){
    await request({},'/downloads/portal-windows-'+kind+'-1.1.0.zip',method,undefined,404);
  }
  pass('Windows setup Android APK and retired ZIP downloads');
  const health=await request({},'/api/health','GET',undefined,503);if(health.error!=='Mail service unavailable'){step='dependency unavailable';ok(false);}
  await request({},'/api/register','POST',{name:'Stage Member',email:loginA.email,password:loginA.password,agree:true},503);
  pass('routes and degraded SMTP');
  step='SMTP sink';
  const sink=await captureMail({cert:readFileSync(process.env.NODE_EXTRA_CA_CERTS),key:readFileSync(process.env.QA_KEY)});
  const proof=()=>{
    const message=sink.messages.at(-1)||'';
    const [header,...parts]=message.split('\n\n');
    let body=parts.join('\n\n');
    if(/content-transfer-encoding:\s*base64/i.test(header))body=Buffer.from(body,'base64').toString();
    else if(/content-transfer-encoding:\s*quoted-printable/i.test(header))body=body.replace(/=\n/g,'').replace(/=([0-9A-F]{2})/g,(_,n)=>String.fromCharCode(parseInt(n,16)));
    const code=body.match(/#(?:verify|reset)=([a-f0-9]{64})/)?.[1];
    if(!message||!code||!body.includes(origin)){
      step+=!message?' no mail':!body?' empty mime':!code?' no code':' wrong origin';ok(false);
    }
    return code;
  };
  await request({},'/api/health');
  step='registration';
  await request({},'/api/register','POST',{email:'invalid',agree:true},400);
  for(const [jar,login] of [[a,loginA],[b,loginB]]){
    const data={...login,agree:true,name:'Stage Member'};
    await request({},'/api/register','POST',{...data,agree:false},400);
    await request({},'/api/register','POST',data,201);
    await request({},'/api/register','POST',data,409);
    await request({},'/api/login','POST',login,403);
    if(jar===a)await request({},'/api/resend-verification','POST',{email:login.email});
    const token=proof();
    await request({},'/api/verify','POST',{token});
    await request({},'/api/verify','POST',{token},400);
    await request(jar,'/api/login','POST',login);
    await request(jar,'/api/me');
    const terms=(await request(jar,'/api/account/activity')).activity.filter(e=>e.action==='terms.accepted.2026-12-22');
    ok(terms.length===1);
    await request(jar,'/api/admin/stats','GET',undefined,403);
  }
  pass('terms registration duplicate verification resend login member roles');
  step='profiles';
  const rec={name:'Alpha',homepage:'https://example.com/',device_type:'phone',browser:'Safari',os:'iOS'};
  await request(a,'/api/profiles','POST',rec,403,false);
  await request(a,'/api/profiles','POST',{...rec,homepage:'javascript:invalid'},400);
  const first=await request(a,'/api/profiles','POST',rec,201);
  const second=await request(a,'/api/profiles','POST',{name:'Beta'},201);
  const path='/api/profiles/'+first.id;
  await request(a,path,'PUT',{...rec,name:'Updated'});
  ok((await request(b,'/api/profiles')).profiles.length===0);
  await request(b,path,'PUT',rec,404);
  await request(b,path,'DELETE',{},404);
  await request(b,'/api/devices/current/profile','PUT',{profileId:first.id},404);
  await request(a,'/api/devices/current/profile','PUT',{profileId:first.id});
  const own=(await request(a,'/api/devices')).devices[0];
  ok(own.current&&own.profileId===first.id&&own.system==='Windows');
  await request(a,'/api/devices/'+own.id,'PUT',{label:'Studio laptop'});
  await request(b,'/api/devices/'+own.id,'DELETE',{},404);
  step='session assignment';
  await request(other,'/api/login','POST',loginA);
  const launcher=(await request(other,'/api/devices')).devices[0];
  ok(launcher.current&&launcher.browser==='Windows launcher'&&launcher.system==='Windows'&&launcher.kind==='Computer');
  const endpoint='/api/devices/'+launcher.id+'/profile';
  const selection=async()=> (await request(other,'/api/devices')).devices[0].profileId;
  const foreign=await request(b,'/api/profiles','POST',{name:'Private'},201);
  await request(a,endpoint,'PUT',{profileId:first.id},403,false);
  await request(a,endpoint,'PUT',{profileId:String(first.id)},400);
  await request(a,endpoint,'PUT',{},400);
  await request(a,endpoint,'PUT',{profileId:foreign.id},404);
  await request(b,endpoint,'PUT',{profileId:foreign.id},404);
  ok(await selection()===null);
  await request(a,endpoint,'PUT',{profileId:first.id});
  ok(await selection()===first.id);
  await request(b,endpoint,'PUT',{profileId:null},404);
  ok(await selection()===first.id);
  await request(a,endpoint,'PUT',{profileId:second.id});
  ok(await selection()===second.id);
  ok((await request(a,'/api/devices')).devices[0].profileId===first.id);
  await request(a,endpoint,'PUT',{profileId:null});
  ok(await selection()===null);
  await request(a,endpoint,'PUT',{profileId:first.id});
  // Prove that the launcher session still has its original CSRF binding.
  await request(other,'/api/devices/'+launcher.id,'PUT',{label:'Office desktop'});
  ok(await selection()===first.id);
  pass('launcher detection remote profile assignment change clear and account boundaries');
  step='workspace settings';
  {
    const route='/api/account/preferences';
    const member=(await request(a,'/api/me')).user;
    const memberB=(await request(b,'/api/me')).user;
    const db=await getPool();
    const tables=async()=> (await db.query("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='smp_portal_preferences_v1'"))[0].length;
    const present=await tables();
    const initial=await request(a,route);
    ok(initial.revision===0&&initial.settings.start==='overview'&&initial.settings.quick&&initial.settings.profileReview&&initial.settings.fileCheck);
    const settings={...initial.settings,start:'profiles',preset:7,quick:false,order:'name:up',density:'compact',
      motion:'reduced',showTools:false,protectExports:true,profileReview:false,fileCheck:false};
    const draft={revision:0,settings};
    await request({},route,'GET',undefined,401);
    await request({},route,'PUT',draft,401);
    await request(a,route,'PUT',draft,403,false);
    await request({...a,account:memberB.id},route,'PUT',draft,401);
    await request(b,route+'?user_id='+member.id,'GET',undefined,400);
    await request(a,route,'PUT',{...draft,owner_id:memberB.id},400);
    await request(a,route,'PUT',{...draft,settings:{...settings,profileReview:'false'}},400);
    await request(a,route,'PUT',{...draft,revision:2},409);
    ok(await tables()===present);
    const saved=await request(a,route,'PUT',draft);
    ok(saved.revision===1&&JSON.stringify(saved.settings)===JSON.stringify(settings));
    ok(JSON.stringify(await request(other,route))===JSON.stringify(saved));
    await request(other,route,'PUT',initial,409);
    ok(JSON.stringify(await request(a,route))===JSON.stringify(saved));
    ok(JSON.stringify(await request(b,route))===JSON.stringify(initial));
    const reset=await request(other,route,'PUT',{...initial,revision:1});
    ok(reset.revision===2&&JSON.stringify((await request(a,route)).settings)===JSON.stringify(initial.settings));
    const [audits]=await db.execute("SELECT id FROM audit_logs WHERE user_id=? AND event='portal' AND action='account.preferences_changed'",[member.id]);
    ok(audits.length===2);
    pass('workspace settings save cross session sync conflict reset CSRF and account isolation');
  }
  step='network references';
  {
    const route='/api/account/network-references';
    const ids=[first.id,second.id], address='192.0.2.41';
    const peek=async jar=>(await request(jar,route)).references;
    ok((await peek(a)).length===0);
    await request({},route,'GET',undefined,401);
    await request(a,route,'PUT',{ids,address},403,false);
    await request(a,route,'PUT',{ids,address:'https://example.org/'},400);
    await request(a,route,'PUT',{ids:[second.id,foreign.id],address},404);
    ok((await peek(a)).length===0);
    ok((await request(a,route,'PUT',{ids,address})).updated===2);
    const saved=await peek(other);
    ok(saved.length===2&&saved.every(row=>row.address===address));
    ok((await peek(b)).length===0);
    await request(b,route,'PUT',{ids:[foreign.id,second.id],address:null},404);
    ok((await peek(a)).length===2);
    await request(a,route,'PUT',{ids:[first.id],address:'2001:db8:0::1'});
    const edited=await peek(a);
    ok(edited.some(r=>r.id===first.id&&r.address==='2001:db8::1')&&edited.some(r=>r.id===second.id&&r.address===address));
    await request(other,route,'PUT',{ids,address:null});
    ok((await peek(a)).length===0);
    pass('network references single bulk IPv6 clear ownership CSRF and atomic rejection');
  }
  step='profile tools';
  {
    const url='/api/account/profile-tools',empty={revision:0,pins:[],presets:[],addons:[]};
    const preset={name:'Mobile',os:'Android',browser:'Chrome',device_type:'phone'};
    const draft={revision:0,pins:[second.id,first.id],presets:[preset],addons:['tags','layout']};
    const read=jar=>request(jar,url);
    await request({},url,'GET',undefined,401);
    await request(a,url,'PUT',draft,403,false);
    await request(a,url,'PUT',{...draft,pins:[second.id,foreign.id]},404);
    await request(a,url,'PUT',{...draft,presets:[{...preset,browser:'Safari'}]},400);
    await request(a,url,'PUT',{...draft,addons:['other']},400);
    ok(JSON.stringify(await read(a))===JSON.stringify(empty));
    const saved=await request(a,url,'PUT',draft);
    ok(saved.revision===1&&JSON.stringify(await read(other))===JSON.stringify(saved));
    ok(JSON.stringify(await read(b))===JSON.stringify(empty));
    await request(other,url,'PUT',empty,409);
    await request(a,url,'PUT',{...saved,pins:[foreign.id]},404);
    ok(JSON.stringify(await read(a))===JSON.stringify(saved));
    await request(a,path,'DELETE',{});
    const remaining=await read(a);
    ok(String(remaining.pins)===String(second.id));
    await request(other,url,'PUT',saved,404);
    const cleaned=await request(other,url,'PUT',{...remaining,addons:[]});
    ok(cleaned.revision===2&&String(cleaned.pins)===String(second.id)&&cleaned.presets[0].name==='Mobile');
    pass('profile tools pins presets add-ons conflict ownership CSRF and archived profile rejection');
  }
  step='archive across sessions';
  const cleared=(await request(a,'/api/devices')).devices;
  ok(cleared.length===2&&cleared.every(s=>s.profileId===null));
  await request(a,endpoint,'PUT',{profileId:first.id},404);
  ok((await request(a,'/api/profiles?archived=1')).profiles.length===1);
  const tagsRoute='/api/profiles/tags';
  await request(a,tagsRoute,'POST',{ids:[second.id,first.id],action:'add',tag:'Archived'},404);
  ok(!(await request(a,'/api/profiles')).profiles.find(row=>row.id===second.id).notes);
  await request(b,path+'/restore','POST',{},404);
  await request(a,path+'/restore','POST',{});
  ok((await request(other,'/api/devices')).devices.every(s=>s.profileId===null));
  const rows=(await request(other,'/api/profiles')).profiles;
  ok(rows.length===2&&rows.some(r=>r.id===second.id&&r.name==='Beta')&&rows.some(r=>r.id===first.id&&r.name==='Updated'&&r.browser==='Safari'&&r.device_type==='phone'&&r.os==='iOS'&&r.homepage===rec.homepage));
  pass('profiles edit isolation persistence CSRF archive restore selection');
  step='browser preferences';
  for(const [browser,os,device_type] of [
    ['Chrome','ChromeOS','laptop'],['Firefox','Linux','desktop'],['Edge','Windows','desktop'],
    ['Brave','MacOS','laptop'],['Opera','Android','tablet'],['Samsung Internet','Android','phone'],['Safari','iOS','phone']
  ]){
    const sample={name:'Browser preference',browser,os,device_type,homepage:'https://example.org/',notes:'Selection test'};
    const {id}=await request(a,'/api/profiles','POST',sample,201);
    const saved=(await request(other,'/api/profiles')).profiles.find(p=>p.id===id);
    ok(saved&&Object.entries(sample).every(([key,value])=>saved[key]===value));
    await request(a,endpoint,'PUT',{profileId:id});
    ok(await selection()===id);
    await request(a,'/api/profiles/'+id,'DELETE',{});
    ok(await selection()===null);
  }
  pass('seven saved browser preferences four device types and six platforms');
  step='batch creation';
  const batchRoute='/api/profiles/batch';
  const batch={profiles:[{name:'One'},{name:'Two',browser:'Edge',os:'Windows',device_type:'laptop',homepage:'https://example.org/'}]};
  const before=(await request(a,'/api/profiles')).profiles;
  const beforeAudit=(await request(a,'/api/account/activity')).activity;
  const memberB=(await request(b,'/api/me')).user;
  await request({},batchRoute,'POST',batch,401);
  await request(a,batchRoute,'POST',batch,403,false);
  await request({...a,account:memberB.id},batchRoute,'POST',batch,401);
  await request(a,batchRoute,'POST',{profiles:[{name:'One'},{name:'Foreign',user_id:memberB.id}]},400);
  await request(a,batchRoute,'POST',{profiles:[{name:'Private',cookies:[]}]},400);
  await request(a,batchRoute,'POST',{profiles:[]},400);
  await request(a,batchRoute,'POST',{profiles:Array.from({length:201},(_,i)=>({name:'Too many '+i}))},400);
  const invalid=await request(a,batchRoute,'POST',{profiles:[{name:'Do not insert'},{name:'Invalid',homepage:'file:///wrong'}]},400);
  ok(invalid.error.startsWith('Profile 2:'));
  ok(JSON.stringify((await request(other,'/api/profiles')).profiles)===JSON.stringify(before));
  ok(JSON.stringify((await request(a,'/api/account/activity')).activity)===JSON.stringify(beforeAudit));
  pass('batch validation account isolation CSRF and no partial writes');
  const created=await request(a,batchRoute,'POST',batch,201);
  ok(created.ok&&created.count===2&&new Set(created.ids).size===2);
  const savedRows=(await request(other,'/api/profiles')).profiles;
  ok(savedRows.length===before.length+2);
  ok(batch.profiles.every((item,index)=>{
    const saved=savedRows.find(profile=>profile.id===created.ids[index]);
    return saved&&Object.entries(item).every(([key,value])=>saved[key]===value);
  }));
  const largeBatch={profiles:Array.from({length:200},(_,i)=>({name:'Group '+i,notes:'\u09ac'.repeat(1200)}))};
  const bulk=await request(a,batchRoute,'POST',largeBatch,201);
  ok(bulk.ok&&bulk.count===200&&new Set(bulk.ids).size===200);
  const allRows=(await request(other,'/api/profiles')).profiles;
  ok(allRows.length===before.length+202&&bulk.ids.every((id,i)=>allRows.some(row=>row.id===id&&row.name===largeBatch.profiles[i].name&&row.notes===largeBatch.profiles[i].notes)));
  const privateIds=new Set([...created.ids,...bulk.ids]);
  ok((await request(b,'/api/profiles')).profiles.every(row=>!privateIds.has(row.id)));
  await request(b,'/api/profiles/'+created.ids[0],'PUT',{name:'Blocked'},404);
  pass('batch shared across owned sessions ordered IDs and 200 Unicode records');
  step='activity history';
  {
    const base='/api/account/activity', filtered=base+'?category=profiles';
    const recent=await request(a,filtered);
    ok(recent.activity.length===25&&recent.nextCursor===recent.activity.at(-1).id);
    const previous=await request(other,filtered+'&cursor='+recent.nextCursor);
    ok(previous.activity.length>0);
    const joined=recent.activity.concat(previous.activity);
    ok(joined.every(item=>item.action.startsWith('profile.')&&Object.keys(item).sort().join(',')==='action,created_at,id'));
    ok(new Set(joined.map(item=>item.id)).size===joined.length);
    ok(joined.every((item,index)=>!index||item.created_at<joined[index-1].created_at||
      (item.created_at===joined[index-1].created_at&&BigInt(item.id)<BigInt(joined[index-1].id))));
    const security=await request(a,base+'?category=security');
    ok(security.activity.some(item=>item.action==='account.login'));
    ok(security.activity.every(item=>/^(account|device)\./.test(item.action)));
    const foreignPage=await request(b,base+'?cursor='+recent.nextCursor);
    ok(foreignPage.activity.length===0&&foreignPage.nextCursor===null);
    await request(a,base+'?category=invalid','GET',undefined,400);
    await request(a,base+'?cursor=0','GET',undefined,400);
    await request(a,base+'?user_id='+memberB.id,'GET',undefined,400);
    await request({},base+'?cursor='+recent.nextCursor,'GET',undefined,401);
  }
  pass('activity filters cursor pagination security and account isolation');
  step='profile tags';
  {
    const add={ids:bulk.ids,action:'add',tag:'Review'};
    const after=async()=> (await request(other,'/api/profiles')).profiles;
    const audit=async()=> (await request(a,'/api/account/activity?category=profiles')).activity;
    const untouched=await after(),history=await audit();
    await request({},tagsRoute,'POST',add,401);
    await request(a,tagsRoute,'POST',add,403,false);
    await request({...a,account:memberB.id},tagsRoute,'POST',add,401);
    await request(a,tagsRoute,'POST',{...add,ids:[first.id,first.id]},400);
    await request(a,tagsRoute,'POST',{...add,ids:[first.id,foreign.id]},404);
    ok(JSON.stringify(await after())===JSON.stringify(untouched));
    ok(JSON.stringify(await audit())===JSON.stringify(history));
    const added=await request(a,tagsRoute,'POST',add);
    ok(added.ok&&added.count===200&&added.changed===200);
    const tagged=await after();
    ok(bulk.ids.every((id,i)=>tagged.find(row=>row.id===id)?.notes===largeBatch.profiles[i].notes+' #Review'));
    const logged=await audit();
    ok(logged.slice(0,25).every(event=>event.action==='profile.updated')&&logged.length===25&&logged.every(e=>!history.some(h=>h.id===e.id)));
    ok((await request(a,tagsRoute,'POST',{...add,tag:'review'})).changed===0);
    ok(JSON.stringify(await audit())===JSON.stringify(logged));
    const removed=await request(other,tagsRoute,'POST',{...add,action:'remove',tag:'REVIEW'});
    ok(removed.ok&&removed.count===200&&removed.changed===200);
    const restored=await after();
    ok(bulk.ids.every((id,i)=>restored.find(row=>row.id===id)?.notes===largeBatch.profiles[i].notes));
    const limit=await request(a,'/api/profiles','POST',{name:'Notes limit',notes:'x'.repeat(2000)},201);
    const beforeLimit=await after(),previousAudit=await audit();
    await request(a,tagsRoute,'POST',{...add,ids:[first.id,limit.id]},409);
    ok(JSON.stringify(await after())===JSON.stringify(beforeLimit));
    ok(JSON.stringify(await audit())===JSON.stringify(previousAudit));
    await request(a,'/api/profiles/'+limit.id,'DELETE',{});
    pass('200 profile tags protected ownership CSRF idempotence and atomic overflow rejection');
  }
  step='bulk connection and team';
  {
    const refs='/api/account/network-references';
    const body={ids:bulk.ids,address:'2001:db8::42'};
    ok((await request(a,refs,'PUT',body)).updated===200);
    ok((await request(other,refs)).references.filter(x=>x.address===body.address).length===200);
    await request(a,refs,'PUT',{...body,ids:[...bulk.ids,first.id]},400);
    await request(a,refs,'PUT',{ids:[...bulk.ids.slice(1),foreign.id],address:null},404);
    ok((await request(other,refs)).references.filter(x=>x.address===body.address).length===200);
    ok((await request(a,refs,'PUT',{...body,address:null})).updated===200);
    pass('200 profile IP comparison updates clears and atomic rejection');
    const path='/api/team',send=(jar,data,status=200)=>request(jar,path,'POST',data,status);
    const get=async jar=>(await request(jar,path)).shares;
    const invite={action:'invite',email:memberB.email,project:'Review',role:'viewer',ids:bulk.ids};
    await request({},path,'GET',undefined,401);
    await request(a,path,'POST',invite,403,false);
    ok((await get(a)).length===0&&(await get(b)).length===0);
    await send(a,{...invite,ids:[first.id,foreign.id]},404);
    const {id,code}=await send(a,invite);
    const accept={action:'accept',code};
    ok((await get(b)).length===0);
    await send(a,accept,404);
    await send(b,accept);
    await send(b,accept,404);
    const [share]=await get(b);
    ok(share.id===id&&!share.owner&&!share.pending&&share.role==='viewer'&&share.profiles.length===200);
    ok(share.profiles.every(x=>Object.keys(x).sort().join(',')==='browser,device_type,id,name,os'));
    ok(!JSON.stringify(share).includes(code));
    const role={action:'role',id,revision:share.revision,role:'contributor'};
    const note={action:'note',note:'Keep only this note',id,revision:share.revision};
    await send(b,role,404);
    await send(b,note,404);
    await send(a,role);
    await send(b,note,409);
    await send(b,{...note,revision:share.revision+1});
    const [updated]=await get(other);
    ok(updated.owner&&updated.note===note.note);
    await send(a,{...role,role:'viewer',revision:updated.revision});
    await send(b,{...note,revision:updated.revision+1},404);
    const revoke={action:'revoke',id,revision:updated.revision+1};
    await send(b,revoke,404);
    await send(a,revoke);
    ok((await get(b)).length===0);
    await send(b,note,404);
    pass('team acceptance audience replay role boundaries metadata projection and revocation');
    const single={...invite,ids:[created.ids[0]]};
    const secondInvite=await send(a,single);
    await send(b,{action:'accept',code:secondInvite.code});
    await send(b,{action:'leave',id:secondInvite.id,revision:2});
    ok(!(await get(a)).length);
    const third=await send(a,single);
    await send(b,{action:'accept',code:third.code});
    await request(a,'/api/profiles/'+created.ids[0],'DELETE',{});
    await request(a,'/api/profiles/'+created.ids[0]+'/restore','POST',{});
    ok(!(await get(b)).length&&!(await get(a)).length);
    const expired=await send(a,single);
    await (await getPool()).execute('UPDATE smp_portal_team_v1 SET expires_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 SECOND) WHERE id=?',[expired.id]);
    await send(b,{action:'accept',code:expired.code},404);
    ok(!(await get(a)).length);
    ok((await request(a,'/api/account/activity')).activity.some(t=>t.action==='account.team_revoke'));
    pass('team leave expiry archive restore privacy and activity');
  }
  step='new profile address';
  {
    const route='/api/profiles',reference='/api/account/network-references',tools='/api/account/profile-tools';
    const active=async()=> (await request(a,route)).profiles;
    const archived=async()=> (await request(a,route+'?archived=1')).profiles;
    const before=await active();
    const draft={name:'Address comparison',expectedIp:'2001:DB8:0::17'};
    await request(a,route,'POST',draft,403,false);
    await request(a,route,'POST',{...draft,expectedIp:'192.0.2.500'},400);
    await request({...a,account:memberB.id},route,'POST',draft,401);
    ok(JSON.stringify(before)===JSON.stringify(await active()));
    const {id}=await request(a,route,'POST',draft,201);
    const retained=await request(a,route,'POST',{...draft,name:'Retain',expectedIp:'192.0.2.7'},201);
    const refs=async jar=>(await request(jar,reference)).references;
    const found=await refs(other);
    ok(found.some(r=>r.id===id&&r.address==='2001:db8::17'));
    ok(found.some(r=>r.id===retained.id&&r.address==='192.0.2.7'));
    ok(!(await refs(b)).some(r=>r.id===id||r.id===retained.id));
    ok((await active()).every(r=>!Object.hasOwn(r,'deleteToken')));
    pass('new profile IPv4 IPv6 validation CSRF and account binding');
    step='archive confirmation';
    const item=route+'/'+id,remove=item+'/delete';
    const pinned=await request(a,tools);
    const saved=await request(a,tools,'PUT',{...pinned,pins:[...pinned.pins,id]});
    await request(a,endpoint,'PUT',{profileId:id});
    const list=async()=> (await archived()).find(row=>row.id===id);
    const old={confirmId:id,deleteToken:'0'.repeat(64)};
    await request(a,remove,'POST',old,404);
    await request(a,item,'DELETE',{});
    ok(await selection()===null);
    await request(a,item,'DELETE',{},404);
    const firstArchive=await list();
    ok(/^[a-f0-9]{64}$/.test(firstArchive.deleteToken)&&!Object.hasOwn(firstArchive,'archiveVersion'));
    old.deleteToken=firstArchive.deleteToken;
    await request({},remove,'POST',old,401);
    await request(a,remove,'POST',old,403,false);
    await request({...a,account:memberB.id},remove,'POST',old,401);
    await request(b,remove,'POST',old,404);
    await request(a,remove,'POST',{confirmId:id},400);
    await request(a,remove,'POST',{...old,confirmId:retained.id},400);
    await request(a,remove,'POST',{...old,user_id:memberB.id},400);
    await request(other,remove,'POST',old,409);
    await request(a,item+'/restore','POST',{});
    ok((await refs(a)).some(row=>row.id===id)&& (await request(a,tools)).pins.includes(id));
    await request(a,remove,'POST',old,404);
    await request(a,item,'DELETE',{});
    await request(a,remove,'POST',old,409);
    const confirm={confirmId:id,deleteToken:(await list()).deleteToken};
    ok(confirm.deleteToken!==old.deleteToken);
    pass('permanent removal requires ownership archived status CSRF matching ID and fresh session confirmation');
    step='profile deletion';
    const result=await request(a,remove,'POST',confirm);
    ok(result.ok&&result.id===id);
    await request(a,remove,'POST',confirm,404);
    await request(a,item+'/restore','POST',{},404);
    ok(!await list()&&!(await active()).some(p=>p.id===id));
    const updated=await request(other,tools);
    ok(updated.revision===saved.revision+1&&JSON.stringify({...updated,revision:pinned.revision})===JSON.stringify(pinned));
    ok((await refs(other)).some(row=>row.id===retained.id&&row.address==='192.0.2.7'));
    ok((await request(b,route)).profiles.some(row=>row.id===foreign.id));
    const account=(await request(a,'/api/me')).user.id;
    const db=await getPool();
    const [addresses]=await db.execute('SELECT profile_id FROM smp_portal_network_refs_v1 WHERE owner_id=? AND profile_id=?',[account,id]);
    const [stored]=await db.execute('SELECT settings_json FROM smp_portal_profile_tools_v1 WHERE owner_id=?',[account]);
    ok(!addresses.length&&stored.length===1&&!JSON.parse(stored[0].settings_json).pins.includes(id));
    const audit=(await request(other,'/api/account/activity?category=profiles')).activity;
    ok(audit[0].action==='profile.deleted'&&audit.filter(e=>e.action==='profile.deleted').length===1);
    pass('permanent deletion removes one record reference and pin preserves unrelated data and audits once');
  }
  step='expired assignments';
  const expire=async(id,email)=>{
    const pool=await getPool();
    const [row]=await pool.execute("UPDATE sessions SET expires_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 MINUTE) WHERE id=? AND user_id=(SELECT id FROM users WHERE email=?)",[id,email]);
    ok(row.affectedRows===1);
  };
  const expiring={};
  await request(expiring,'/api/login','POST',loginA);
  const expired=(await request(expiring,'/api/devices')).devices[0];
  await expire(expired.id,loginA.email);
  await request(a,'/api/devices/'+expired.id+'/profile','PUT',{profileId:first.id},404);
  await request(expiring,endpoint,'PUT',{profileId:first.id},401);
  await request(expiring,batchRoute,'POST',batch,401);
  await request(expiring,tagsRoute,'POST',{ids:[first.id],action:'add',tag:'Expired'},401);
  ok(await selection()===null);
  pass('expired acting and target session denial');
  step='devices';
  const sessions=(await request(other,'/api/devices')).devices;
  ok(sessions.length===2&&sessions.some(r=>!r.current&&r.label==='Studio laptop')&&sessions.some(r=>r.current&&r.label==='Office desktop'));
  await request(other,'/api/devices/'+own.id,'DELETE',{});
  await request(other,'/api/devices/'+own.id+'/profile','PUT',{profileId:first.id},404);
  await request(a,'/api/me','GET',undefined,401);
  await request(a,'/api/login','POST',loginA);
  await request(a,'/api/devices/others','DELETE',{});
  await request(other,'/api/me','GET',undefined,401);
  ok((await request(b,'/api/devices')).devices[0].kind==='Phone');
  pass('device names phone detection single and bulk revocation');
  step='account';
  await request(a,'/api/account','PUT',{name:'Stage changed'});
  ok((await request(a,'/api/me')).user.name==='Stage changed');
  ok((await request(a,'/api/account/activity')).activity.some(e=>e.action==='account.name_changed'));
  const next=rand();
  await request(a,'/api/account/password','POST',{currentPassword:'invalid',password:next},403);
  await request(a,'/api/account/password','POST',{currentPassword:loginA.password,password:next});
  await request(a,'/api/me','GET',undefined,401);
  await request(a,'/api/login','POST',loginA,401);
  await request(a,'/api/login','POST',{...loginA,password:next});
  await request({},'/api/forgot','POST',{email:loginA.email});
  const reset={token:proof(),password:rand()};
  await request({},'/api/reset','POST',reset);
  await request({},'/api/reset','POST',reset,400);
  await request(a,'/api/me','GET',undefined,401);
  await request(a,'/api/login','POST',{...loginA,password:reset.password});
  await request(a,'/api/logout','POST',{});
  await request(a,'/api/me','GET',undefined,401);
  const current=(await request(b,'/api/devices')).devices[0];
  await expire(current.id,loginB.email);
  await request(b,'/api/me','GET',undefined,401);
  pass('session expiry');
  pass('account activity password change recovery logout');
  {
  // Use another worker instance for this suite to keep the public sign-in
  // request budget separate. Database lockouts and session state are shared.
  ({handleRequest}=await import('../src/backend/app.mjs?security-worker'));
  step='factor enrollment';
  const cred={email:loginA.email,password:reset.password};
  const setupUrl='/api/account/mfa/setup',enableUrl='/api/account/mfa/enable',disableUrl='/api/account/mfa/disable';
  const work={},second={};
  const login=(jar,body,status=200)=>request(jar,'/api/login','POST',body,status);
  const post=(jar,path,body,status=200)=>request(jar,path,'POST',body,status);
  const me=async jar=>(await request(jar,'/api/me')).user;
  await login(work,cred);await login(second,cred);
  ok((await me(work)).mfa===false);
  await post({},setupUrl,{},401);
  await request(work,setupUrl,'POST',cred,403,false);
  await post(work,setupUrl,{password:'wrong'},403);
  const dbSecurity=await getPool();
  const ownerId=(await me(work)).id;
  await post(work,setupUrl,cred);
  for(let attempt=0;attempt<5;attempt++)await post(work,enableUrl,{...cred,code:'wrong'},403);
  await post(work,enableUrl,{...cred,code:'wrong'},429);
  await post(work,setupUrl,cred);
  await dbSecurity.execute("UPDATE smp_portal_mfa_v1 SET pending_until=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 SECOND) WHERE owner_id=? AND pending_session IS NOT NULL",[ownerId]);
  await post(work,enableUrl,{...cred,code:'wrong'},409);
  pass('enrollment expiry and database rate limit');
  const enrollment=await post(work,setupUrl,cred);
  ok(enrollment.codes.length===8&&new Set(enrollment.codes).size===8&&enrollment.secret.length===32);
  const key=enrollment.secret, stepNow=()=>Math.floor(Date.now()/30000);
  const factor=delta=>totpCode(key,stepNow()+delta);
  await post(second,enableUrl,{...cred,code:factor(0)},409);
  await post(work,enableUrl,{...cred,code:'invalid'},403);
  // Keep enough time in the period for setup and login without reusing a code.
  if(Date.now()%30000>18500)await new Promise(f=>setTimeout(f,30500-Date.now()%30000));
  const first=factor(-1);
  ok((await post(work,enableUrl,{...cred,code:first})).reauthenticate);
  await request(second,'/api/me','GET',undefined,401);
  await request(work,'/api/me','GET',undefined,401);
  const waiting={};
  ok((await login(waiting,cred)).requiresSecondFactor&& !waiting.cookie);
  await login(waiting,{...cred,code:first},403);
  ok(!waiting.cookie);
  const valid=factor(0);
  await login(work,{...cred,code:valid});
  ok((await me(work)).mfa && (await me(work)).recoveryRemaining===8);
  await login({}, {...cred,code:valid},403);
  await request(work,'/api/profiles');
  const sample=await post(work,'/api/profiles',{name:'Security check'},201);
  await request(work,'/api/profiles/'+sample.id,'DELETE',{});
  pass('authenticator setup session binding revocation replay and authorized access');
  step='backup code and password';
  await login(second,{...cred,code:enrollment.codes[0]});
  await login({}, {...cred,code:enrollment.codes[0]},403);
  ok((await me(second)).recoveryRemaining===7);
  const nextCred={email:cred.email,password:rand()};
  const change={currentPassword:cred.password,password:nextCred.password};
  await post(work,'/api/account/password',{...change,code:enrollment.codes[1]},403);
  await post(work,'/api/account/password',{...change,code:factor(1)});
  await request(second,'/api/me','GET',undefined,401);
  await login({}, {...cred,code:enrollment.codes[2]},401);
  await login(second,{...nextCred,code:enrollment.codes[2]});
  ok((await me(second)).recoveryRemaining===6);
  await post(second,disableUrl,{...nextCred,code:enrollment.codes[3]});
  await login(second,nextCred);
  ok(!(await me(second)).mfa);
  pass('backup code one time use password rewrap and authenticated disable');
  step='factor reset';
  const another=await post(second,setupUrl,nextCred);
  await post(second,enableUrl,{...nextCred,code:totpCode(another.secret,stepNow())});
  await post({},'/api/forgot',{email:cred.email});
  const recover={token:proof(),password:rand()};
  ok((await post({},'/api/reset',recover)).requiresSecondFactor);
  await post({},'/api/reset',{...recover,code:'invalid'},400);
  ok((await post({},'/api/reset',{...recover,code:another.codes[1]})).ok);
  await post({},'/api/reset',{...recover,code:another.codes[2]},400);
  await login(second,{email:cred.email,password:recover.password});
  ok(!(await me(second)).mfa);
  const security=(await request(second,'/api/account/activity?category=security')).activity;
  ok(security.some(e=>e.action==='account.mfa_recovered')&&!JSON.stringify(security).includes(another.secret));
  await post(second,'/api/logout',{});
  pass('email plus backup code recovery and audit history');
  step='legacy MFA denial';
  await dbSecurity.execute('UPDATE users SET two_factor_enabled=1 WHERE id=? AND email=?',[ownerId,cred.email]);
  try{
    await login({}, {email:cred.email,password:recover.password},403);
    const sent=sink.messages.length;
    await post({},'/api/forgot',{email:cred.email});
    ok(sink.messages.length===sent);
  }finally{
    await dbSecurity.execute('UPDATE users SET two_factor_enabled=0 WHERE id=? AND email=?',[ownerId,cred.email]);
  }
  pass('preexisting second factor has no fallback sign in');
  }
  server.close();sink.server.close();
}
export async function validateStage(){
  try{await prepare();console.log('QA PASS complete');}
  catch(e){console.error('QA FAIL '+step+' '+String(e.code||e.cause?.code||e.name||'CHECK').replace(/[^A-Z0-9_]/g,''));process.exitCode=1;}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  if(process.argv[2]==='--isolated'){
    try{await run();process.exit(0);}catch(e){console.log('QA FAIL '+step+' '+String(e.code||e.cause?.code||e.name||'CHECK').replace(/[^A-Z0-9_]/g,''));process.exit(1);}
  }else await validateStage();
}
