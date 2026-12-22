import {readFile} from 'node:fs/promises';
import {getPool,sql,transaction} from '../database/db.mjs';

export const defaultPreferences=Object.freeze({
  start:'overview',preset:0,quick:true,order:'updated_at:down',
  density:'comfortable',motion:'system',showTools:true,protectExports:false,profileReview:true,fileCheck:true
});
const fields=Object.keys(defaultPreferences);
const starts=['overview','profiles','devices','browsers','team','account','activity','settings'];
const orders=['updated_at:down','updated_at:up','created_at:down','created_at:up','name:up','name:down'];
const exact=(value,keys)=>!!value&&typeof value==='object'&&!Array.isArray(value)&&
  Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));

function validSettings(s){
  return exact(s,fields)&&starts.includes(s.start)&&Number.isInteger(s.preset)&&s.preset>=0&&s.preset<=8&&
    orders.includes(s.order)&&['comfortable','compact'].includes(s.density)&&['system','reduced'].includes(s.motion)&&
    ['quick','showTools','protectExports','profileReview','fileCheck'].every(key=>typeof s[key]==='boolean');
}
export function validPreferences(value){
  return exact(value,['revision','settings'])&&Number.isInteger(value.revision)&&
    value.revision>=0&&value.revision<4294967295&&validSettings(value.settings);
}

// Optional account settings must never provision tables during reads or sign-in.
// MySQL DDL commits implicitly, so provision outside the transaction on first save.
let storageVerified=false;
async function storageAvailable(create){
  if(storageVerified)return true;
  const engine=async()=>(await sql("SELECT ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='smp_portal_preferences_v1'"))[0]?.engine;
  let current=await engine();
  if(!current){
    if(!create)return false;
    const source=await readFile(new URL('../../database/migrations/003-portal-preferences.sql',import.meta.url),'utf8');
    await (await getPool()).query(source);
    current=await engine();
  }
  const [keys]=await (await getPool()).query("SHOW INDEX FROM smp_portal_preferences_v1 WHERE Key_name='PRIMARY'");
  if(current!=='InnoDB'||keys.length!==2||keys.some(k=>k.Sub_part)||
    keys.sort((a,b)=>a.Seq_in_index-b.Seq_in_index).map(k=>k.Column_name).join(',')!=='owner_id,owner_uuid'){
    throw Error('Workspace preferences schema mismatch');
  }
  await sql('SELECT owner_id,owner_uuid,revision,settings_json FROM smp_portal_preferences_v1 LIMIT 0');
  storageVerified=true;
  return true;
}

const selectRow='SELECT revision,settings_json FROM smp_portal_preferences_v1 WHERE owner_id=? AND owner_uuid=?';
const stale={status:409,error:'Settings changed in another session. Reload the latest settings and try again.'};
const denied={status:401,error:'Please sign in again.'};
async function load(owner){
  const [row]=await storageAvailable(false)?await sql(selectRow,owner):[];
  if(!row)return {revision:0,settings:defaultPreferences};
  const settings=JSON.parse(row.settings_json);
  if(!validSettings(settings)||!Number.isInteger(row.revision)||row.revision<1)throw Error('Invalid workspace preferences');
  return {revision:row.revision,settings};
}

async function save(user,owner,{revision,settings}){
  if(!await storageAvailable(revision===0))return stale;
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
    const next=revision+1;
    const data=JSON.stringify(settings);
    if(row){
      const changes=await tx.sql('UPDATE smp_portal_preferences_v1 SET revision=?,settings_json=? WHERE owner_id=? AND owner_uuid=? AND revision=?',
        [next,data,...owner,revision]);
      if(changes.affectedRows!==1)return stale;
    }else{
      await tx.sql('INSERT INTO smp_portal_preferences_v1(owner_id,owner_uuid,revision,settings_json) VALUES (?,?,?,?)',[...owner,next,data]);
    }
    await tx.sql("INSERT INTO audit_logs(user_id,event,action) VALUES (?,'portal','account.preferences_changed')",[user.user_id]);
    return {revision:next,settings};
  });
}

export async function handlePreferences({method,req,res,user,url,readJson,response}){
  if(!user?.user_id||!user.uuid||!user.id)return response(res,401,{error:denied.error});
  if(url.search)return response(res,400,{error:'Settings do not accept query parameters.'});
  const owner=[user.user_id,user.uuid];
  if(method==='GET')return response(res,200,await load(owner));
  if(method!=='PUT')return response(res,405,{error:'Method not allowed'});
  const body=await readJson(req,4096);
  if(!validPreferences(body))return response(res,400,{error:'Choose valid workspace settings and a current revision.'});
  const result=await save(user,owner,body);
  if(result.error)return response(res,result.status,{error:result.error});
  return response(res,200,result);
}
