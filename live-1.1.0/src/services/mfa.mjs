import {sql,transaction} from '../database/db.mjs';
import {verifyPassword, safeEq, sha, token} from '../middleware/security.mjs';
import {newSecret,verifyTotp,wrapSecret,unwrapSecret,newRecoveryCodes,recoveryDigest} from './totp.mjs';

export const mfaRoutes=new Set(['/api/account/mfa/setup','/api/account/mfa/enable','/api/account/mfa/disable']);
const recordSql='SELECT *, pending_until>UTC_TIMESTAMP() AS fresh,blocked_until>UTC_TIMESTAMP() AS blocked FROM smp_portal_mfa_v1 WHERE owner_id=? AND owner_uuid=?';
const audit=(tx,id,action)=>tx.sql("INSERT INTO audit_logs(user_id,event,action) VALUES (?,'portal',?)",[id,action]);
const readHashes=record=>{
  const values=JSON.parse(record.recovery_hashes);
  if(!Array.isArray(values)||values.length>8||!values.every(h=>typeof h==='string'&&/^[a-f0-9]{64}$/.test(h)))throw Error('Invalid recovery record');
  return values;
};
const published=row=>!!row&&row.pending_session===null&&row.pending_until===null;
const needsCode={status:200,requiresSecondFactor:true};
const denied={status:403,error:'Enter a valid new authenticator or recovery code.'};
const blocked={status:429,error:'Too many incorrect codes. Wait ten minutes and try again.'};
const unavailable={status:403,error:'Contact support to continue signing in.'};
export function sessionMatches(row,state){
  if(!row.two_factor_enabled)return !row.generation&&!state?.mfa;
  return !!row.generation&&safeEq(state?.mfa,row.generation);
}
export async function mfaInfo(user){
  if(!user.two_factor_enabled)return {mfa:false,recoveryRemaining:0};
  const [record]=await sql(recordSql,[user.user_id,user.uuid]);
  if(!published(record)||record.generation!==user.generation)throw Error('Session authorization changed');
  return {mfa:true,recoveryRemaining:readHashes(record).length};
}
export async function canReset(tx,user){
  if(!user.two_factor_enabled)return true;
  const [record]=await tx.sql(recordSql,[user.id,user.uuid]);
  return published(record)&&readHashes(record).length>0;
}
async function failure(tx,id){
  await tx.sql('UPDATE smp_portal_mfa_v1 SET failures=IF(blocked_until IS NOT NULL,1,failures+1),blocked_until=IF(failures>=5,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 10 MINUTE),NULL) WHERE owner_id=?',[id]);
  await audit(tx,id,'account.mfa_failed');
  return denied;
}
// Call only with the owning user row locked and the current password or reset
// token verified. Every replay check and single-use code change is serialized.
export async function verifyFactor(tx,user,code,password,purpose='login',nextPassword=''){
  const [row]=await tx.sql(recordSql+' FOR UPDATE',[user.id,user.uuid]);
  if(!user.two_factor_enabled)return published(row)?unavailable:{status:200};
  if(!published(row))return unavailable;
  if(!code&&['login','reset'].includes(purpose))return needsCode;
  if(row.blocked)return blocked;
  const hashes=readHashes(row);
  const digest=recoveryDigest(code);
  const backup=purpose!=='password'&&digest&&hashes.find(h=>safeEq(digest,h));
  if(purpose==='reset'){
    if(!backup)return failure(tx,user.id);
    return {status:200,recover:true};
  }
  let step=Number(row.last_step);
  let wrapped=row.wrapped_secret;
  if(backup){
    hashes.splice(hashes.indexOf(backup),1);
    await audit(tx,user.id,'account.backup_used');
  }else{
    const secret=await unwrapSecret(wrapped,password,user.uuid);
    step=verifyTotp(secret,code,step);
    if(step===null)return failure(tx,user.id);
    if(purpose==='password')wrapped=await wrapSecret(secret,nextPassword,user.uuid);
  }
  await tx.sql('UPDATE smp_portal_mfa_v1 SET wrapped_secret=?,last_step=?,recovery_hashes=?,failures=0,blocked_until=NULL WHERE owner_id=?',
    [wrapped,step,JSON.stringify(hashes),user.id]);
  return {status:200,generation:row.generation};
}
export async function endEnrollment(tx,user,viaRecovery=false){
  await tx.sql('DELETE FROM smp_portal_mfa_v1 WHERE owner_id=? AND owner_uuid=?',[user.id,user.uuid]);
  await tx.sql('UPDATE users SET two_factor_enabled=0 WHERE id=?',[user.id]);
  await audit(tx,user.id,viaRecovery?'account.mfa_recovered':'account.mfa_disabled');
}
export async function cancelPending(tx,id){
  await tx.sql('DELETE FROM smp_portal_mfa_v1 WHERE owner_id=? AND pending_session IS NOT NULL',[id]);
}

export async function handleMfa({p,user,req,res,readJson,response,clearSession}){
  const {password,code}=await readJson(req,4096);
  const id=user.user_id;
  const [prior]=await sql("SELECT password_hash FROM users WHERE id=? AND status='active'",[id]);
  if(!prior||typeof password!=='string'||!password||password.length>256||!password.isWellFormed()||!(await verifyPassword(password,prior.password_hash))){
    return response(res,403,{error:'Check your current password.'});
  }
  const action=p.split('/').at(-1);
  const invalid={status:401,error:'Please sign in again.'};
  const result=await transaction(async tx=>{
    const [owner]=await tx.sql("SELECT id,uuid,two_factor_enabled,password_hash FROM users WHERE id=? AND status='active' FOR UPDATE",[id]);
    if(!owner||!safeEq(owner.password_hash,prior.password_hash)||!!owner.two_factor_enabled!==!!user.two_factor_enabled)return invalid;
    const [current]=await tx.sql('SELECT id FROM sessions WHERE id=? AND user_id=? AND expires_at>UTC_TIMESTAMP() FOR UPDATE',[user.id,id]);
    if(!current)return invalid;
    if(action==='disable'){
      if(!owner.two_factor_enabled)return {status:409,error:'Two-factor authentication is already off.'};
      const proof=await verifyFactor(tx,owner,code,password,'disable');
      if(proof.status!==200)return proof;
      await endEnrollment(tx,owner);
    }else{
      if(owner.two_factor_enabled)return {status:409,error:'Two-factor authentication is already on.'};
      const [row]=await tx.sql(recordSql+' FOR UPDATE',[id,owner.uuid]);
      if(published(row))return unavailable;
      if(action==='setup'){
        const secret=newSecret(),codes=newRecoveryCodes();
        const wrapped=await wrapSecret(secret,password,owner.uuid);
        await cancelPending(tx,id);
        await tx.sql('INSERT INTO smp_portal_mfa_v1(owner_id,owner_uuid,generation,pending_session,pending_until,wrapped_secret,recovery_hashes) VALUES(?,?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 10 MINUTE),?,?)',
          [id,owner.uuid,token(),sha(user.id),wrapped,JSON.stringify(codes.map(c=>recoveryDigest(c)))]);
        await audit(tx,id,'account.mfa_setup');
        return {status:200,ok:true,secret,codes};
      }
      if(!row?.fresh||!safeEq(row.pending_session,sha(user.id)))return {status:409,error:'Setup expired or changed. Start setup again on this device.'};
      if(row.blocked)return blocked;
      const secret=await unwrapSecret(row.wrapped_secret,password,owner.uuid);
      const step=verifyTotp(secret,code);
      if(step===null)return failure(tx,id);
      await tx.sql('UPDATE smp_portal_mfa_v1 SET pending_session=NULL,pending_until=NULL,last_step=?,failures=0,blocked_until=NULL WHERE owner_id=?',[step,id]);
      await tx.sql('UPDATE users SET two_factor_enabled=1 WHERE id=?',[id]);
      await audit(tx,id,'account.mfa_enabled');
    }
    await tx.sql('DELETE FROM sessions WHERE user_id=?',[id]);
    await tx.sql('UPDATE password_resets SET is_used=1 WHERE user_id=? AND is_used=0',[id]);
    return {status:200,ok:true,reauthenticate:true};
  });
  const {status,...payload}=result;
  if(payload.reauthenticate)clearSession(res);
  return response(res,status,payload);
}
