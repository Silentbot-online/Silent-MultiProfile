import {createHmac,randomInt,timingSafeEqual} from 'node:crypto';
export const mailCodesEnabled=()=>Buffer.byteLength(process.env.MP_EMAIL_CODE_SECRET||'')>=32;
const validPurpose=p=>p==='verify'||p==='reset';
export const newMailCode=()=>mailCodesEnabled()?String(randomInt(0,100000000)).padStart(8,'0'):null;
function digest(email,purpose,code){
 return createHmac('sha256',process.env.MP_EMAIL_CODE_SECRET).update(JSON.stringify([email,purpose,code])).digest();
}
export async function storeMailCode(tx,id,email,purpose,code){
 if(!code)return;
 if(!validPurpose(purpose))throw Error('Invalid challenge purpose');
 await tx.sql("INSERT INTO web_mail_codes(user_id,purpose,code_hash,attempts_left,expires_at) VALUES (?,?,?,5,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 15 MINUTE)) ON DUPLICATE KEY UPDATE code_hash=VALUES(code_hash),attempts_left=5,expires_at=VALUES(expires_at)",[id,purpose,digest(email,purpose,code).toString('hex')]);
}
export async function consumeMailCode(tx,email,purpose,code){
 if(!mailCodesEnabled()||!validPurpose(purpose)||typeof code!=='string'||!/^\d{8}$/.test(code))return null;
 const users=await tx.sql('SELECT id,verified_at FROM web_users WHERE email=? FOR UPDATE',[email]);
 if(!users.length||(purpose==='reset'&&!users[0].verified_at))return null;
 const id=users[0].id;
 const rows=await tx.sql('SELECT code_hash FROM web_mail_codes WHERE user_id=? AND purpose=? AND expires_at>UTC_TIMESTAMP() AND attempts_left>0 FOR UPDATE',[id,purpose]);
 if(!rows.length)return null;
 const stored=Buffer.from(rows[0].code_hash,'hex');
 if(stored.length!==32||!timingSafeEqual(stored,digest(email,purpose,code))){
  await tx.sql('UPDATE web_mail_codes SET attempts_left=attempts_left-1 WHERE user_id=? AND purpose=?',[id,purpose]);
  return null;
 }
 await tx.sql('DELETE FROM web_mail_codes WHERE user_id=? AND purpose=?',[id,purpose]);
 return id;
}
export async function discardMailCode(tx,id,purpose){
 if(mailCodesEnabled())await tx.sql('DELETE FROM web_mail_codes WHERE user_id=? AND purpose=?',[id,purpose]);
}
