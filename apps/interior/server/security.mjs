import { randomBytes, createHash, scrypt as rawScrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt=promisify(rawScrypt);
export const token=()=>randomBytes(32).toString('hex');
export const sha=s=>createHash('sha256').update(s).digest('hex');
export async function hashPassword(password){
  const salt=randomBytes(16).toString('hex');const key=await scrypt(password,salt,64);
  return `scrypt:${salt}:${key.toString('hex')}`;
}
export async function verifyPassword(password,stored){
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
export function validateHomepage(s){if(!s)return '';if(typeof s!=='string'||s.length>500)throw Error('Invalid homepage');const u=new URL(s);if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw Error('Only HTTP/HTTPS homepages without embedded credentials are supported');return u.toString();}
export function cleanText(s,max){return typeof s==='string'?s.trim().slice(0,max):'';}
