import {isIP} from 'node:net';
import {readFile} from 'node:fs/promises';
import {getPool,sql,transaction} from '../database/db.mjs';

export function canonicalAddress(input){
  if(typeof input!=='string'||input.length>45||input.includes('%'))return '';
  const kind=isIP(input);
  if(kind===4)return input;
  if(kind!==6)return '';
  const ipv6=new URL('http://['+input+']/').hostname.slice(1,-1);
  const mapped=/^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(ipv6);
  if(!mapped)return ipv6;
  return mapped.slice(1).flatMap(part=>[parseInt(part,16)>>8,parseInt(part,16)&255]).join('.');
}
function isLocal(ip){
  if(!ip)return false;
  return /^(?:10\.|127\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.|0\.)/.test(ip)||
    /^(?:::1$|::$|f[cd][\da-f]{2}:|fe[89ab][\da-f]:)/i.test(ip);
}
// Display only. No input address is contacted or used for authorization.
// A reverse proxy's report is a hint. Never infer user identity or prove network routing from it.
export function connectionReport(req){
  const peer=canonicalAddress(req.socket?.remoteAddress);
  const local=isLocal(peer);
  if(peer&&!local)return {address:peer,source:'peer'};
  const forwarded=String(req.headers?.['x-forwarded-for']||'').split(',').at(-1).trim();
  for(const field of [forwarded,req.headers?.['x-real-ip']]){
    const address=canonicalAddress(field);
    if(address&&!isLocal(address))return {address,source:'relay'};
  }
  return {address:peer||null,source:local?'local':'unavailable'};
}
export function validReference(body){
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==2||
     !Object.hasOwn(body,'ids')||!Object.hasOwn(body,'address'))return false;
  const {ids,address}=body;
  return Array.isArray(ids)&&ids.length>0&&ids.length<=200&&new Set(ids).size===ids.length&&
    Array.from(ids).every(id=>Number.isSafeInteger(id)&&id>0)&&(address===null||!!canonicalAddress(address));
}
let verified=false;
export async function referenceStorage(query=sql){
  if(verified)return true;
  const [table]=await query("SELECT ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='smp_portal_network_refs_v1'");
  if(!table)return false;
  const keys=await query("SELECT COLUMN_NAME AS col,SUB_PART AS partial_key FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='smp_portal_network_refs_v1' AND INDEX_NAME='PRIMARY' ORDER BY SEQ_IN_INDEX");
  if(table.engine!=='InnoDB'||keys.some(k=>k.partial_key)||keys.map(k=>k.col).join(',')!=='owner_id,owner_uuid,profile_id')throw Error('Network reference schema mismatch');
  verified=true;
  return true;
}
// Migration 004 is lazy. Never run its DDL inside a profile transaction.
export async function prepareReferenceStorage(){
  if(await referenceStorage())return;
  const ddl=await readFile(new URL('../../database/migrations/004-network-reference.sql',import.meta.url),'utf8');
  await (await getPool()).query(ddl);
  if(!await referenceStorage())throw Error('Reference storage unavailable');
}
export async function insertReferences(tx,owner,ids,address){
  await tx.sql('INSERT INTO smp_portal_network_refs_v1(owner_id,owner_uuid,profile_id,address) VALUES '+ids.map(()=>'(?,?,?,?)').join(','),ids.flatMap(id=>[...owner,id,address]));
}
export async function handleNetworkReference({user,method,req,res,url,readJson,response}){
  const send=(code,error)=>response(res,code,{error});
  if(!user?.user_id||!user.uuid||!user.id)return send(401,'Sign in again.');
  if(url.search)return send(400,'Query parameters are not accepted.');
  const owner=[user.user_id,user.uuid];
  if(method==='GET'){
    const references=await referenceStorage()?await sql(
      'SELECT p.id,r.address FROM smp_portal_network_refs_v1 r JOIN profiles p ON p.id=r.profile_id AND p.user_id=r.owner_id WHERE r.owner_id=? AND r.owner_uuid=? AND COALESCE(p.is_archived,0)=0 ORDER BY p.id',owner):[];
    return response(res,200,{references});
  }
  if(method!=='PUT')return send(405,'Method not allowed.');
  const body=await readJson(req,8192);
  if(!validReference(body))return send(400,'Select 1 to 200 different profiles and enter one IPv4 or IPv6 address, or clear it.');
  const ids=body.ids.sort((a,b)=>a-b);
  const address=body.address===null?null:canonicalAddress(body.address);
  const marks=ids.map(()=>'?').join(',');
  const selected='SELECT id FROM profiles WHERE user_id=? AND COALESCE(is_archived,0)=0 AND id IN ('+marks+') ORDER BY id';
  const unavailable='One or more profiles are unavailable.';
  // DDL commits implicitly. Confirm ownership before creation and again under lock.
  if(address!==null&&!await referenceStorage()){
    if((await sql(selected,[owner[0],...ids])).length!==ids.length)return send(404,unavailable);
    await prepareReferenceStorage();
  }
  const status=await transaction(async tx=>{
    const [active]=await tx.sql("SELECT id FROM users WHERE id=? AND uuid=? AND status='active' AND COALESCE(two_factor_enabled,0)=? FOR UPDATE",[...owner,Number(!!user.two_factor_enabled)]);
    if(!active)return 401;
    const [session]=await tx.sql('SELECT id FROM sessions WHERE id=? AND user_id=? AND expires_at>UTC_TIMESTAMP() FOR UPDATE',[user.id,user.user_id]);
    if(!session)return 401;
    if((await tx.sql(selected+' FOR UPDATE',[owner[0],...ids])).length!==ids.length)return 404;
    if(address===null&&!await referenceStorage(tx.sql))return 200;
    const removed=await tx.sql('DELETE FROM smp_portal_network_refs_v1 WHERE owner_id=? AND owner_uuid=? AND profile_id IN ('+marks+')',[...owner,...ids]);
    if(address===null&&!removed.affectedRows)return 200;
    if(address!==null)await insertReferences(tx,owner,ids,address);
    await tx.sql("INSERT INTO audit_logs(user_id,event,action) VALUES (?,'portal','account.network_reference_changed')",[user.user_id]);
    return 200;
  });
  if(status!==200)return send(status,status===401?'Sign in again.':unavailable);
  return response(res,200,{updated:ids.length,address});
}
