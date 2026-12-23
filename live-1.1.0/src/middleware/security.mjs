import { randomBytes, createHash, scrypt as rawScrypt, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { promisify } from 'node:util';
const scrypt=promisify(rawScrypt);
export const token=()=>randomBytes(32).toString('hex');
export const sha=s=>createHash('sha256').update(s).digest('hex');
export async function hashPassword(password){
  if(Buffer.byteLength(password,'utf8')>72)throw Object.assign(Error('Password exceeds 72 UTF-8 bytes'),{code:400});
  return bcrypt.hash(password,12);
}
export async function verifyPassword(password,stored){
  if(/^\$2[aby]\$\d{2}\$/.test(stored||'')){
    if(Buffer.byteLength(password,'utf8')>72)return false;
    return bcrypt.compare(password,stored);
  }
  const [algo,salt,hex]=(stored||'').split(':');
  if(algo!=='scrypt'||!salt||!hex||!/^[a-f0-9]{128}$/i.test(hex))return false;
  const expected=Buffer.from(hex,'hex'),actual=await scrypt(password,salt,64);
  return timingSafeEqual(expected,actual);
}
export const safeEq=(a,b)=>{
  if(typeof a!=='string'||typeof b!=='string')return false;
  const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length && timingSafeEqual(x,y);
};
export function validateEmail(email){
  // Deliberately restrict SMTP recipients to conventional ASCII mailbox syntax.
  return typeof email==='string' && email.length<=191 && /^[A-Z0-9._%+-]{1,64}@(?:[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?\.)+[A-Z]{2,63}$/i.test(email);
}
export function validateHomepage(s){if(!s)return '';if(typeof s!=='string'||s.length>500)throw Error('Invalid homepage');const u=new URL(s);if(u.href.length>500||!['https:','http:'].includes(u.protocol)||u.username||u.password)throw Error('Only HTTP/HTTPS homepages without embedded credentials are supported');return u.toString();}
export function cleanText(s,max){return typeof s==='string'?s.trim().slice(0,max):'';}
