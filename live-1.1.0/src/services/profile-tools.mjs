import {readFile} from 'node:fs/promises';
import {getPool,sql,transaction} from '../database/db.mjs';

const exact=(value,keys)=>!!value&&typeof value==='object'&&!Array.isArray(value)&&
  Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));

const regular=['Chrome','Edge','Firefox','Brave','Opera'];
const catalog={
  Windows:[...regular,'Samsung Internet'],Android:[...regular,'Samsung Internet'],
  Linux:regular,MacOS:[...regular,'Safari'],iOS:[...regular,'Safari'],ChromeOS:['Chrome']
};
export function profileToolsData(v){
  if(!exact(v,['revision','pins','presets','addons'])||!Number.isInteger(v.revision)||v.revision<0||v.revision>=4294967295||
    !Array.isArray(v.pins)||v.pins.length>20||new Set(v.pins).size!==v.pins.length||
    !Array.from(v.pins).every(id=>Number.isSafeInteger(id)&&id>0)||!Array.isArray(v.presets)||v.presets.length>20||
    !Array.isArray(v.addons)||v.addons.length>2||new Set(v.addons).size!==v.addons.length||
    !Array.from(v.addons).every(key=>['layout','tags'].includes(key)))return null;
  const presets=[],names=new Set();
  for(const p of v.presets){
    if(!exact(p,['name','os','browser','device_type'])||typeof p.name!=='string'||typeof p.os!=='string'||
       !['desktop','laptop','phone','tablet'].includes(p.device_type)||
       ['phone','tablet'].includes(p.device_type)!==['Android','iOS'].includes(p.os)||
       !Object.hasOwn(catalog,p.os)||!catalog[p.os].includes(p.browser))return null;
    const name=p.name.trim().normalize('NFC'),key=name.toLowerCase();
    if(!name||[...name].length>48||/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(name)||names.has(key))return null;
    names.add(key);
    presets.push({name,os:p.os,browser:p.browser,device_type:p.device_type});
  }
  return {revision:v.revision,pins:v.pins,presets,addons:v.addons};
}
async function activePins(id,pins,tx){
  if(!pins.length)return [];
  const query='SELECT id FROM profiles WHERE user_id=? AND COALESCE(is_archived,0)=0 AND id IN ('+pins.map(()=>'?').join(',')+') ORDER BY id';
  const rows=await (tx?tx.sql(query+' FOR UPDATE',[id,...pins]):sql(query,[id,...pins]));
  const valid=new Set(rows.map(row=>Number(row.id)));
  return pins.filter(pin=>valid.has(pin));
}
let storageVerified=false;
async function storageAvailable(create){
  if(storageVerified)return true;
  const engine=async()=>(await sql("SELECT ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='smp_portal_profile_tools_v1'"))[0]?.engine;
  let current=await engine();
  if(!current){
    if(!create)return false;
    const source=await readFile(new URL('../../database/migrations/005-profile-tools.sql',import.meta.url),'utf8');
    await (await getPool()).query(source);
    current=await engine();
  }
  const [keys]=await (await getPool()).query("SHOW INDEX FROM smp_portal_profile_tools_v1 WHERE Key_name='PRIMARY'");
  if(current!=='InnoDB'||keys.length!==2||keys.some(k=>k.Sub_part)||
    keys.sort((a,b)=>a.Seq_in_index-b.Seq_in_index).map(k=>k.Column_name).join(',')!=='owner_id,owner_uuid'){
    throw Error('Profile tools schema mismatch');
  }
  await sql('SELECT owner_id,owner_uuid,revision,settings_json FROM smp_portal_profile_tools_v1 LIMIT 0');
  storageVerified=true;
  return true;
}

const selectRow='SELECT revision,settings_json FROM smp_portal_profile_tools_v1 WHERE owner_id=? AND owner_uuid=?';
const stale={status:409,error:'Profile tools changed in another session. Reload the latest list and try again.'};
const denied={status:401,error:'Please sign in again.'};
const missing={status:404,error:'Refresh your profiles. A pinned profile is no longer available.'};
async function save(user,owner,{revision,...settings}){
  if(!await storageAvailable(false)){
    if(revision)return stale;
    if((await activePins(owner[0],settings.pins)).length!==settings.pins.length)return missing;
    await storageAvailable(true);
  }
  return transaction(async tx=>{
    // Match the lock order of session revocation and password changes. A revoked
    // or expired session cannot complete a write after waiting for the user lock.
    const [active]=await tx.sql("SELECT id FROM users WHERE id=? AND uuid=? AND status='active' AND COALESCE(two_factor_enabled,0)=? FOR UPDATE",
      [...owner,Number(!!user.two_factor_enabled)]);
    if(!active)return denied;
    const [session]=await tx.sql('SELECT id FROM sessions WHERE id=? AND user_id=? AND expires_at>UTC_TIMESTAMP() FOR UPDATE',[user.id,user.user_id]);
    if(!session)return denied;
    const [row]=await tx.sql(selectRow+' FOR UPDATE',owner);
    if((row?.revision??0)!==revision)return stale;
    const current=await activePins(user.user_id,settings.pins,tx);
    if(settings.pins.length!==current.length)return missing;
    const next=revision+1;
    const data=JSON.stringify(settings);
    if(row){
      const changes=await tx.sql('UPDATE smp_portal_profile_tools_v1 SET revision=?,settings_json=? WHERE owner_id=? AND owner_uuid=? AND revision=?',
        [next,data,...owner,revision]);
      if(changes.affectedRows!==1)return stale;
    }else{
      await tx.sql('INSERT INTO smp_portal_profile_tools_v1(owner_id,owner_uuid,revision,settings_json) VALUES (?,?,?,?)',[...owner,next,data]);
    }
    await tx.sql("INSERT INTO audit_logs(user_id,event,action) VALUES (?,'portal','account.profile_tools_changed')",[user.user_id]);
    return {revision:next,...settings};
  });
}

export async function handleProfileTools({user,url,method,req,res,readJson,response}){
  const fail=(status,error)=>response(res,status,{error});
  if(!user?.id||!user.user_id||!user.uuid)return fail(401,denied.error);
  if(url.search)return fail(400,'Query parameters are not accepted.');
  const owner=[user.user_id,user.uuid];
  if(method==='GET'){
    const [row]=await storageAvailable(false)?await sql(selectRow,owner):[];
    if(!row)return response(res,200,{revision:0,pins:[],presets:[],addons:[]});
    const data=profileToolsData({...JSON.parse(row.settings_json),revision:row.revision});
    if(!data||!data.revision)throw Error('Invalid profile tools record');
    data.pins=await activePins(owner[0],data.pins);
    return response(res,200,data);
  }
  if(method!=='PUT')return fail(405,'Method not allowed.');
  const data=profileToolsData(await readJson(req,16384));
  if(!data)return fail(400,'Choose supported add-ons and up to 20 profiles and 20 compatible presets with unique names of 1 to 48 characters.');
  const result=await save(user,owner,data);
  return result.error?fail(result.status,result.error):response(res,200,result);
}
