import {readFile} from 'node:fs/promises';
import {getPool,sql,transaction} from '../database/db.mjs';
import {token,sha,safeEq,validateEmail} from '../middleware/security.mjs';
import {parseState} from './devices.mjs';

const table='smp_portal_team_v1';
let ready=false;
async function storage(create=false,query=sql){
  if(ready)return true;
  const info=await query("SELECT ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?",[table]);
  if(!info.length){
    if(!create)return false;
    // Only an explicit invitation may initialize storage. DDL precedes all transactions.
    const ddl=await readFile(new URL('../../database/migrations/006-team.sql',import.meta.url),'utf8');
    await (await getPool()).query(ddl);
    if(!await storage(false))throw Error('Missing team storage');
    return true;
  }
  const indexes=await query("SELECT INDEX_NAME k, COLUMN_NAME c FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND NON_UNIQUE=0 AND SUB_PART IS NULL ORDER BY INDEX_NAME,SEQ_IN_INDEX",[table]);
  if(info[0].engine!=='InnoDB'||indexes.length!==2||!indexes.some(i=>i.k==='PRIMARY'&&i.c==='id')||!indexes.some(i=>i.k==='invitation'&&i.c==='code_hash'))throw Error('Team schema mismatch');
  ready=true;
  return true;
}
const error=(status,message)=>({status,error:message});
const forbidden=()=>error(404,'Sharing unavailable. Refresh Team or check the invitation and account.');
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&keys.length===Object.keys(v).length&&keys.every(k=>Object.hasOwn(v,k));
const role=value=>['viewer','contributor'].includes(value);
const textOK=(v,max)=>typeof v==='string'&&v.length<=max&&v.isWellFormed()&&!/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(v);
export function validTeamIds(ids){
  return Array.isArray(ids)&&ids.length>0&&ids.length<=200&&new Set(ids).size===ids.length&&Array.from(ids).every(i=>Number.isSafeInteger(i)&&i>0);
}
export function teamCommand(v,email){
  const fail=()=>{throw Error('Check the project, role, email and selected profiles.');};
  if(v?.action==='invite'){
    if(!exact(v,['action','project','role','email','ids'])||!textOK(v.project,80)||!v.project.trim()||!role(v.role)||
       !validateEmail(v.email)||v.email.toLowerCase()===email.toLowerCase()||!validTeamIds(v.ids))fail();
    return {...v,project:v.project.trim(),email:v.email.toLowerCase(),ids:[...v.ids].sort((a,b)=>a-b)};
  }
  if(v?.action==='accept'){
    if(!exact(v,['action','code'])||typeof v.code!=='string'||!/^[0-9a-f]{64}$/.test(v.code))throw Error('Enter the 64-character invitation code.');
    return v;
  }
  const keys=['action','id','revision'];
  if(typeof v?.id!=='string'||!/^[0-9a-f]{32}$/.test(v.id)||!Number.isSafeInteger(v.revision)||v.revision<1)fail();
  if(v.action==='role'&&exact(v,[...keys,'role'])&&role(v.role))return v;
  if(v.action==='note'&&exact(v,[...keys,'note'])&&textOK(v.note,500))return {...v,note:v.note.trim()};
  if(['leave','revoke'].includes(v.action)&&exact(v,keys))return v;
  fail();
}
function idsOf(row){
  const ids=JSON.parse(row.profile_ids);
  if(!validTeamIds(ids))throw Error('Invalid shared selection');
  return ids;
}
// Revoke a profile under the owner lock. A later restore must not restore access.
export async function detachTeamProfile(tx,user,id){
  if(!await storage(false,tx.sql))return;
  const owned=await tx.sql('SELECT id,profile_ids FROM smp_portal_team_v1 WHERE owner_id=? AND owner_uuid=? ORDER BY id FOR UPDATE',[user.user_id,user.uuid]);
  for(const row of owned){
    const ids=idsOf(row);
    if(!ids.includes(id))continue;
    if(ids.length===1)await tx.sql('DELETE FROM smp_portal_team_v1 WHERE id=?',[row.id]);
    else await tx.sql('UPDATE smp_portal_team_v1 SET profile_ids=?,revision=revision+1 WHERE id=?',[JSON.stringify(ids.filter(v=>v!==id)),row.id]);
  }
}
async function list(user){
  const self=[user.user_id,user.uuid];
  const rows=await sql(`SELECT s.id,s.project,s.permission,s.revision,s.profile_ids,s.owner_id,s.shared_note,
    s.recipient,s.member_id,u.email AS sender,s.expires_at FROM smp_portal_team_v1 s
    JOIN users u ON u.id=s.owner_id AND u.uuid=s.owner_uuid AND u.status='active'
    WHERE ((s.owner_id=? AND s.owner_uuid=?) OR (s.member_id=? AND s.member_uuid=?))
      AND (s.member_id IS NOT NULL OR s.expires_at>UTC_TIMESTAMP()) ORDER BY s.project, s.id`,[...self,...self]);
  const shares=[];
  // Fetch only explicit profile metadata. Never include launch URLs, IPs, private notes or storage.
  const byOwner=new Map();
  for(const row of rows){
    if(!byOwner.has(row.owner_id))byOwner.set(row.owner_id,new Set());
    for(const id of idsOf(row))byOwner.get(row.owner_id).add(id);
  }
  const index=new Map();
  for(const [owner,set] of byOwner){
    const ids=[...set];
    const items=await sql('SELECT id,name,device_type,os,browser FROM profiles WHERE user_id=? AND COALESCE(is_archived,0)=0 AND id IN ('+ids.map(()=>'?').join(',')+')',[owner,...ids]);
    for(const p of items)index.set(owner+'/'+p.id,p);
  }
  for(const row of rows){
    const owner=row.owner_id===user.user_id;
    const profiles=idsOf(row).map(id=>index.get(row.owner_id+'/'+id)).filter(Boolean);
    if(!owner&&!profiles.length)continue;
    shares.push({id:row.id,role:row.permission,project:row.project,note:row.shared_note,revision:row.revision,owner,
      email:owner?row.recipient:row.sender,pending:!row.member_id,expires:row.member_id?null:row.expires_at,profiles});
  }
  return {shares};
}
async function record(tx,accounts,event){
  for(const id of new Set(accounts.filter(Boolean)))await tx.sql("INSERT INTO audit_logs(user_id,event,action) VALUES (?,'portal',?)",[id,'account.team_'+event]);
}
export function teamPermission(owner,member,role,action){
  if(action==='leave')return member;
  if(action==='revoke'||action==='role')return owner;
  if(action==='note')return owner||member&&role==='contributor';
  return false;
}
async function change(tx,user,c){
  const self=[user.user_id,user.uuid];
  const [account]=await tx.sql("SELECT email FROM users WHERE id=? AND uuid=? AND status='active' AND COALESCE(two_factor_enabled,0)=? FOR UPDATE",[...self,Number(!!user.two_factor_enabled)]);
  const [session]=await tx.sql('SELECT payload FROM sessions WHERE id=? AND user_id=? AND expires_at>UTC_TIMESTAMP() FOR UPDATE',[user.id,user.user_id]);
  if(!account||!session||!safeEq(parseState(session.payload)?.csrf,user.csrf_hash))return error(401,'Sign in again.');
  if(c.action==='invite'){
    if(account.email.toLowerCase()===c.email)return forbidden();
    const rows=await tx.sql('SELECT id FROM profiles WHERE user_id=? AND COALESCE(is_archived,0)=0 AND id IN ('+c.ids.map(()=>'?').join(',')+') ORDER BY id FOR UPDATE',[self[0],...c.ids]);
    if(rows.length!==c.ids.length)return forbidden();
    await tx.sql('DELETE FROM smp_portal_team_v1 WHERE owner_id=? AND owner_uuid=? AND member_id IS NULL AND expires_at<=UTC_TIMESTAMP()',self);
    const [totals]=await tx.sql('SELECT COUNT(*) AS n FROM smp_portal_team_v1 WHERE owner_id=? AND owner_uuid=?',self);
    if(totals.n>=25)return error(409,'Revoke an invitation or share before creating more than 25.');
    const code=token(),id=token().slice(0,32);
    await tx.sql(`INSERT INTO smp_portal_team_v1(id,owner_id,owner_uuid,recipient,code_hash,expires_at,project,permission,profile_ids)
      VALUES(?,?,?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 7 DAY),?,?,?)`,[id,...self,c.email,sha(code),c.project,c.role,JSON.stringify(c.ids)]);
    await record(tx,[self[0]],'invite');
    return {ok:true,code,id};
  }
  if(c.action==='accept'){
    const [totals]=await tx.sql('SELECT COUNT(*) AS n FROM smp_portal_team_v1 WHERE member_id=? AND member_uuid=?',self);
    if(totals.n>=25)return error(409,'Leave an existing share before joining more than 25.');
    const [s]=await tx.sql(`SELECT id,owner_id,owner_uuid FROM smp_portal_team_v1 WHERE code_hash=? AND recipient=? AND member_id IS NULL AND expires_at>UTC_TIMESTAMP() FOR UPDATE`,[sha(c.code),account.email.toLowerCase()]);
    if(!s||s.owner_id===self[0])return forbidden();
    const [active]=await tx.sql("SELECT id FROM users WHERE id=? AND uuid=? AND status='active'",[s.owner_id,s.owner_uuid]);
    if(!active)return forbidden();
    await tx.sql('UPDATE smp_portal_team_v1 SET member_id=?,member_uuid=?,code_hash=NULL,revision=revision+1 WHERE id=?',[...self,s.id]);
    await record(tx,[self[0],s.owner_id],'accept');
    return {ok:true};
  }
  const [s]=await tx.sql(`SELECT * FROM smp_portal_team_v1 WHERE id=? AND ((owner_id=? AND owner_uuid=?) OR (member_id=? AND member_uuid=?)) AND (member_id IS NOT NULL OR expires_at>UTC_TIMESTAMP()) FOR UPDATE`,[c.id,...self,...self]);
  if(!s)return forbidden();
  const owner=s.owner_id===self[0]&&s.owner_uuid===self[1];
  const member=s.member_id===self[0]&&s.member_uuid===self[1];
  if(!teamPermission(owner,member,s.permission,c.action))return forbidden();
  if(c.revision!==s.revision)return error(409,'This share has changed. Refresh Team and review it again.');
  if(c.action==='note'){
    if(!s.member_id)return forbidden();
    if(member&&!(await tx.sql("SELECT id FROM users WHERE id=? AND uuid=? AND status='active'",[s.owner_id,s.owner_uuid])).length)return forbidden();
    await tx.sql('UPDATE smp_portal_team_v1 SET shared_note=?,revision=revision+1 WHERE id=?',[c.note,c.id]);
  }else if(c.action==='role'){
    await tx.sql('UPDATE smp_portal_team_v1 SET permission=?,revision=revision+1 WHERE id=?',[c.role,c.id]);
  }else await tx.sql('DELETE FROM smp_portal_team_v1 WHERE id=?',[c.id]);
  await record(tx,[s.owner_id,s.member_id],c.action);
  return {ok:true};
}
export async function handleTeam({method,req,res,user,url,readJson,response}){
  if(url.search)return response(res,400,{error:'Use the Team page.'});
  if(method==='GET')return response(res,200,await storage()?await list(user):{shares:[]});
  const body=await readJson(req,8192);
  let c;
  try{c=teamCommand(body,user.email);}catch(e){return response(res,400,{error:e.message});}
  if(!await storage(c.action==='invite'))return response(res,404,forbidden());
  const result=await transaction(tx=>change(tx,user,c));
  return response(res,result.status||200,result);
}
