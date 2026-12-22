import {
  createCipheriv, createDecipheriv, createHash, createHmac, randomBytes,
  scrypt as scryptCallback, timingSafeEqual
} from 'node:crypto';
import {promisify} from 'node:util';

const scrypt=promisify(scryptCallback);
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const interval=30_000;

function compact(value){
  if(typeof value!=='string'||value.length>128)return '';
  return value.replace(/[\s-]/gu,'');
}

// A 160-bit key always occupies exactly 32 unpadded RFC 4648 symbols.
function encodeSecret(bytes){
  let out='',bits=0,acc=0;
  for(const byte of bytes){
    acc=(acc<<8)|byte;
    bits+=8;
    while(bits>=5){
      bits-=5;
      out+=alphabet[(acc>>>bits)&31];
    }
  }
  return out;
}

function decodeSecret(secret){
  const text=compact(secret);
  if(!/^[a-zA-Z2-7]{32}$/.test(text))throw Error('Invalid authenticator key');
  const bytes=Buffer.alloc(20);
  let bits=0,acc=0,index=0;
  for(const char of text.toUpperCase()){
    acc=(acc<<5)|alphabet.indexOf(char);
    bits+=5;
    if(bits>=8){
      bits-=8;
      bytes[index++]=(acc>>>bits)&255;
    }
  }
  return bytes;
}

export function newSecret(){
  return encodeSecret(randomBytes(20));
}

// RFC 6238 with the RFC 4226 HMAC-SHA1 truncation used by authenticator apps.
function codeAt(key,step,digits){
  const counter=Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest=createHmac('sha1',key).update(counter).digest();
  const offset=digest[digest.length-1]&0x0f;
  const value=digest.readUInt32BE(offset)&0x7fffffff;
  return String(value%10**digits).padStart(digits,'0');
}

export function totpCode(secret,step,digits=6){
  if(!Number.isSafeInteger(step)||step<0||![6,8].includes(digits))throw Error('Invalid authenticator parameters');
  const key=decodeSecret(secret);
  try{return codeAt(key,step,digits);}
  finally{key.fill(0);}
}

// Callers must compare and update lastStep inside the same locked transaction.
export function verifyTotp(secret,code,lastStep=-1,now=Date.now()){
  const input=compact(code);
  if(!/^\d{6}$/.test(input)||!Number.isSafeInteger(lastStep)||lastStep< -1||
      !Number.isSafeInteger(now)||now<0)return null;
  let key;
  try{key=decodeSecret(secret);}catch{return null;}
  const provided=Buffer.from(input);
  const current=Math.floor(now/interval);
  let matched=null;
  try{
    for(let step=Math.max(current-1,0);step<=current+1;step++){
      const expected=Buffer.from(codeAt(key,step,6));
      if(timingSafeEqual(expected,provided)&&step>lastStep)matched=step;
    }
    return matched;
  }finally{key.fill(0);}
}

// v1 contains salt (16), GCM nonce (12), encrypted key (20), and tag (16).
// The format version pins the scrypt parameters so stored records stay readable.
async function derive(password,salt){
  if(typeof password!=='string'||!password||password.length>256||!password.isWellFormed())throw Error('Password required');
  return scrypt(password,salt,32,{N:2**14,r:8,p:5,maxmem:32*1024*1024});
}

function context(uuid){
  if(typeof uuid!=='string'||!uuid.trim()||uuid.length>128||!uuid.isWellFormed())throw Error('Account identity required');
  return Buffer.from('SilentMultiProfile:totp:v1:'+uuid,'utf8');
}

export async function wrapSecret(secret,password,uuid){
  const aad=context(uuid);
  const plain=decodeSecret(secret);
  const salt=randomBytes(16),nonce=randomBytes(12);
  let key;
  try{
    key=await derive(password,salt);
    const cipher=createCipheriv('aes-256-gcm',key,nonce,{authTagLength:16});
    cipher.setAAD(aad);
    const encrypted=Buffer.concat([cipher.update(plain),cipher.final()]);
    return 'v1.'+Buffer.concat([salt,nonce,encrypted,cipher.getAuthTag()]).toString('base64url');
  }finally{
    plain.fill(0);
    key?.fill(0);
  }
}

export async function unwrapSecret(wrapped,password,uuid){
  if(typeof wrapped!=='string'||!/^v1\.[A-Za-z0-9_-]{86}$/.test(wrapped))throw Error('Invalid authenticator record');
  const payload=Buffer.from(wrapped.slice(3),'base64url');
  if(payload.length!==64||payload.toString('base64url')!==wrapped.slice(3))throw Error('Invalid authenticator record');
  const aad=context(uuid);
  const key=await derive(password,payload.subarray(0,16));
  let plain;
  try{
    const decipher=createDecipheriv('aes-256-gcm',key,payload.subarray(16,28),{authTagLength:16});
    decipher.setAAD(aad);
    decipher.setAuthTag(payload.subarray(48));
    plain=decipher.update(payload.subarray(28,48));
    decipher.final();
    return encodeSecret(plain);
  }catch{
    throw Error('Authenticator key unavailable');
  }finally{
    key.fill(0);
    plain?.fill(0);
  }
}

export function newRecoveryCodes(){
  const codes=new Set();
  while(codes.size<8)codes.add(randomBytes(16).toString('hex').toUpperCase().match(/.{4}/g).join('-'));
  return [...codes];
}

export function recoveryDigest(code){
  const input=compact(code);
  if(!/^[0-9a-fA-F]{32}$/.test(input))return '';
  return createHash('sha256').update(input.toUpperCase(),'ascii').digest('hex');
}
