import { readFile } from 'node:fs/promises';
import { getPool } from './db.mjs';
// Names are constants. No user input is used as a SQL identifier.
export const spec={
  users:'id,uuid,email,full_name,password_hash,role_id,status,two_factor_enabled,last_login_at,created_at',
  roles:'id,name',
  user_roles:'user_id,role_id',
  sessions:'id,user_id,token_hash,payload,expires_at,created_at',
  email_verifications:'id,user_id,email,token,type,is_used,expires_at',
  password_resets:'id,user_id,email,token,is_used,expires_at',
  profiles:'id,user_id,name,notes,startup_url,device_type,browser,browser_brand,os,is_archived,created_at,updated_at',
  audit_logs:'id,user_id,event,action,created_at'
};
export async function checkTables(pool){
  for(const [table,cols] of Object.entries(spec))await pool.query('SELECT '+cols+' FROM '+table+' LIMIT 0');
  const [engines]=await pool.query("SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND ENGINE='InnoDB'");
  const tables=new Set(engines.map(row=>row.t));
  if(!Object.keys(spec).every(t=>tables.has(t)))throw Error('Transactional tables required');
  const [indexes]=await pool.query('SHOW INDEX FROM users');
  if(!indexes.some(row=>row.Column_name==='email'&&Number(row.Non_unique)===0&&!row.Sub_part&&indexes.filter(i=>i.Key_name===row.Key_name).length===1))throw Error('Missing unique email constraint');
  const [roles]=await pool.query("SELECT id FROM roles WHERE name='user'");
  if(roles.length!==1)throw Error('Standard role unavailable');
}
// Keep the original tables unchanged. Use one namespaced table for this portal.
async function prepareAccountSecurity(pool){
  await checkTables(pool);
  const [present]=await pool.query("SELECT ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='smp_portal_mfa_v1'");
  if(!present.length){
    const ddl=await readFile(new URL('../../database/migrations/002-portal-mfa.sql',import.meta.url),'utf8');
    await pool.query(ddl);
  }else if(present[0].engine!=='InnoDB')throw Error('Account security needs a transactional table');
  await pool.query('SELECT owner_id,owner_uuid,generation,pending_session,pending_until,wrapped_secret,recovery_hashes,last_step,failures,blocked_until FROM smp_portal_mfa_v1 LIMIT 0');
  const [keys]=await pool.query("SHOW INDEX FROM smp_portal_mfa_v1 WHERE Key_name='PRIMARY'");
  if(keys.length!==1||keys[0].Column_name!=='owner_id')throw Error('Account security schema mismatch');
}
let ready;
export function initializeDatabase(){
  return ready??=getPool().then(prepareAccountSecurity).catch(err=>{ready=undefined;throw err;});
}
