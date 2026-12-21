import { enqueueProfileEvent,webhookSettings } from './webhook.mjs';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql, transaction } from './db.mjs';
import { token,sha,hashPassword,verifyPassword,safeEq,validateEmail,validateHomepage,cleanText } from './security.mjs';
import { mailConfigured,sendMail } from './email.mjs';
import {mailCodesEnabled,newMailCode,storeMailCode,consumeMailCode,discardMailCode} from './mail-code.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dist=path.join(root,'dist');
const appUrl=(process.env.APP_URL||'').replace(/\/$/,'');
const production=process.env.NODE_ENV==='production';
// In local development, permit only loopback origins unless APP_URL is explicitly set.
// Production always uses the configured HTTPS APP_URL, never a client-controlled Host header.
function requestOrigin(req){
  if(appUrl)return appUrl;
  if(production)return '';
  try{
    const parsed=new URL(`http://${req.headers.host||''}`);
    if(!['localhost','127.0.0.1','[::1]'].includes(parsed.hostname)||parsed.username||parsed.password)return '';
    return parsed.origin;
  }catch{return '';}
}
if(production){
  let parsed;try{parsed=new URL(appUrl);}catch{throw Error('Invalid production APP_URL');}
  if(parsed.protocol!=='https:'||parsed.origin!==appUrl||parsed.username||parsed.password)throw Error('Production APP_URL must be an HTTPS origin');
}
const sidCookie=production?'__Host-smp_sid':'smp_sid';
const csrfCookie=production?'__Host-smp_csrf':'smp_csrf';
const rate=new Map();
const response=(res,status,body)=>{
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(body));
};
function cookies(req){
  const out={};for(const pair of (req.headers.cookie||'').split(';')){
    const idx=pair.indexOf('=');if(idx<1)continue;
    try{out[pair.slice(0,idx).trim()]=decodeURIComponent(pair.slice(idx+1).trim());}catch{}
  }return out;
}
function cookie(name,value,maxAge){
  return `${name}=${encodeURIComponent(value)}; Path=/; SameSite=Lax; Max-Age=${maxAge}${production?'; Secure':''}${name===sidCookie?'; HttpOnly':''}`;
}
function throttle(req,res){
  const key=`${req.socket.remoteAddress||'unknown'}:${new URL(req.url,'http://localhost').pathname}`;
  const now=Date.now();const current=rate.get(key)||{start:now,count:0};
  if(now-current.start>60000){current.start=now;current.count=0;}
  current.count++;rate.set(key,current);
  if(rate.size>10000){for(const [k,v] of rate){if(now-v.start>120000)rate.delete(k);}}
  if(current.count>15){response(res,429,{error:'Too many requests; retry later'});return false;}
  return true;
}
function validateBody(value){return value && typeof value==='object' && !Array.isArray(value)?value:{};}
async function readJson(req){
  const chunks=[]; let total=0;
  for await(const chunk of req){total+=chunk.byteLength;if(total>64000)throw Object.assign(Error('Request too large'),{code:413});chunks.push(chunk);}
  const raw=Buffer.concat(chunks).toString('utf8');
  let parsed;try{parsed=raw?JSON.parse(raw):{};}catch{throw Object.assign(Error('Invalid JSON'),{code:400});}
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Object.assign(Error('Expected a JSON object'),{code:400});
  return parsed;
}
async function getAuth(req){
  const c=cookies(req);const raw=c[sidCookie];
  if(!raw||!/^[0-9a-f]{64}$/.test(raw))return null;
  const rows=await sql(`SELECT s.id,s.csrf_hash,u.id AS user_id,u.email,u.full_name,u.role,u.verified_at
    FROM web_sessions s JOIN web_users u ON u.id=s.user_id
    WHERE s.id=? AND s.expires_at>UTC_TIMESTAMP() AND u.verified_at IS NOT NULL`,[sha(raw)]);
  return rows[0]?{...rows[0],csrf:c[csrfCookie]||''}:null;
}
async function newSession(res,user){
  const sid=token(),csrf=token();
  await transaction(async tx=>{
    await tx.sql(`INSERT INTO web_sessions(id,user_id,csrf_hash,expires_at)
      VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 7 DAY))`,[sha(sid),user.id,sha(csrf)]);
    await tx.sql('INSERT INTO web_audit (user_id,action) VALUES (?,?)',[user.id,'account.login']);
  });
  res.setHeader('Set-Cookie',[cookie(sidCookie,sid,604800),cookie(csrfCookie,csrf,604800)]);
}
function clearSession(res){res.setHeader('Set-Cookie',[cookie(sidCookie,'',0),cookie(csrfCookie,'',0)]);}
const secureMutations = new Set(['POST','PATCH','PUT','DELETE']);
async function handleApi(req,res,url){
  const method=req.method;const p=url.pathname;
  if(!['GET','POST','PUT','DELETE'].includes(method))return response(res,405,{error:'Method not allowed'});
  const originBase=requestOrigin(req);
  if(secureMutations.has(method)){
    const origin=req.headers.origin;
    if(!originBase || (origin && origin!==originBase))return response(res,403,{error:'Origin rejected'});
    if(!String(req.headers['content-type']||'').startsWith('application/json'))return response(res,415,{error:'JSON required'});
  }
  if(p==='/api/live'&&method==='GET')return response(res,200,{ok:true});
  if(p==='/api/health'&&method==='GET'){
    try{
      // Connectivity alone is not readiness: required tables must also exist.
      for(const table of ['web_users','web_sessions','web_tokens','web_profiles','web_audit',...(mailCodesEnabled()?['web_mail_codes']:[])]){
        await sql(`SELECT 1 FROM ${table} LIMIT 0`);
      }
    }catch{return response(res,503,{ok:false,error:'Database or schema unavailable'});}
    if(process.env.MP_WEBHOOK_ENABLED==='true'){try{webhookSettings();await sql('SELECT 1 FROM web_hook_outbox LIMIT 0');}catch{return response(res,503,{ok:false,error:'Webhook unavailable'});}}
    if(!mailConfigured())return response(res,503,{ok:false,error:'Mail service unavailable'});
    return response(res,200,{ok:true,service:'Silent MultiProfile web portal'});
  }
  const anonymousPaths=new Set(['/api/register','/api/resend-verification','/api/login','/api/verify','/api/forgot','/api/reset','/api/verify-code','/api/reset-code']);
  if(anonymousPaths.has(p)&&!throttle(req,res))return;
  if((p==='/api/verify-code'||p==='/api/reset-code')&&method==='POST'){
    if(!mailCodesEnabled())return response(res,503,{error:'Email code service unavailable'});
    const b=await readJson(req),email=String(b.email||'').trim().toLowerCase(),purpose=p==='/api/verify-code'?'verify':'reset';
    if(!validateEmail(email)||typeof b.code!=='string'||!/^\d{8}$/.test(b.code))return response(res,400,{error:'Invalid or expired code'});
    if(purpose==='reset'&&(typeof b.password!=='string'||b.password.length<12||b.password.length>256))return response(res,400,{error:'Use a password of 12-256 characters'});
    const id=await transaction(async tx=>{
      const userId=await consumeMailCode(tx,email,purpose,b.code);
      if(!userId)return null;
      if(purpose==='verify'){
        await tx.sql('UPDATE web_users SET verified_at=UTC_TIMESTAMP() WHERE id=?',[userId]);
      }else{
        const hashed=await hashPassword(b.password);
        await tx.sql('UPDATE web_users SET password_hash=? WHERE id=?',[hashed,userId]);
        await tx.sql('DELETE FROM web_sessions WHERE user_id=?',[userId]);
      }
      await tx.sql('DELETE FROM web_tokens WHERE user_id=? AND purpose=?',[userId,purpose]);
      await tx.sql('INSERT INTO web_audit (user_id,action) VALUES (?,?)',[userId,purpose==='verify'?'account.verified':'account.password_reset']);
      return userId;
    });
    return id?response(res,200,{ok:true}):response(res,400,{error:'Invalid or expired code'});
  }
  if(p==='/api/register'&&method==='POST'){
    if(!mailConfigured())return response(res,503,{error:'Verification email is not configured'});
    const b=await readJson(req);const email=String(b.email||'').trim().toLowerCase();
    const name=cleanText(b.name,120),password=b.password;
    if(!validateEmail(email)||name.length<2||typeof password!=='string'||password.length<12||password.length>256)return response(res,400,{error:'Use a valid email, name, and password of 12–256 characters'});
    const prior=await sql('SELECT id FROM web_users WHERE email=?',[email]);
    if(prior.length)return response(res,409,{error:'An account already exists'});
    const hashed=await hashPassword(password), t=token(),code=newMailCode();
    // Account, verification token and audit record must persist together.
    // The unique-email constraint also protects concurrent registrations.
    try{
      await transaction(async tx=>{
        const created=await tx.sql('INSERT INTO web_users(email,full_name,password_hash) VALUES (?,?,?)',[email,name,hashed]);
        await tx.sql(`INSERT INTO web_tokens(token_hash,user_id,purpose,expires_at)
          VALUES (?,?,'verify',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 24 HOUR))`,[sha(t),created.insertId]);
        await storeMailCode(tx,created.insertId,email,'verify',code);
        await tx.sql('INSERT INTO web_audit (user_id,action) VALUES (?,?)',[created.insertId,'account.created']);
      });
    }catch(err){
      if(err.code==='ER_DUP_ENTRY')return response(res,409,{error:'An account already exists'});
      throw err;
    }
    try{await sendMail(email,'Verify your Silent MultiProfile account',`${originBase}/verify-email?verify=${encodeURIComponent(t)}`,code);}
    catch{return response(res,502,{error:'Account created but verification email failed; request a new verification link'});}
    return response(res,201,{ok:true,codeRequired:mailCodesEnabled(),message:'Check your email for verification'});
  }
  if(p==='/api/verify'&&method==='POST'){
    const b=await readJson(req);
    if(typeof b.token!=='string'||!/^[0-9a-f]{64}$/i.test(b.token))return response(res,400,{error:'Invalid verification token'});
    const verifiedUser = await transaction(async tx=>{
      const rows=await tx.sql(`SELECT user_id FROM web_tokens WHERE token_hash=? AND purpose='verify' AND expires_at>UTC_TIMESTAMP() FOR UPDATE`,[sha(b.token)]);
      if(!rows.length)return null;
      await tx.sql('UPDATE web_users SET verified_at=UTC_TIMESTAMP() WHERE id=?',[rows[0].user_id]);
      await tx.sql('DELETE FROM web_tokens WHERE token_hash=?',[sha(b.token)]);
      await discardMailCode(tx,rows[0].user_id,'verify');
      await tx.sql('INSERT INTO web_audit (user_id,action) VALUES (?,?)',[rows[0].user_id,'account.verified']);
      return rows[0].user_id;
    });
    if(!verifiedUser)return response(res,400,{error:'Verification link invalid or expired'});
    return response(res,200,{ok:true});
  }
  if(p==='/api/resend-verification'&&method==='POST'){
    const b=await readJson(req);const email=String(b.email||'').trim().toLowerCase();
    if(!validateEmail(email))return response(res,400,{error:'Invalid email'});
    const rows=await sql('SELECT id FROM web_users WHERE email=? AND verified_at IS NULL',[email]);
    if(rows.length && mailConfigured()){
      const t=token(),code=newMailCode();
      await transaction(async tx=>{
        await tx.sql('DELETE FROM web_tokens WHERE user_id=? AND purpose=?',[rows[0].id,'verify']);
        await tx.sql(`INSERT INTO web_tokens(token_hash,user_id,purpose,expires_at) VALUES (?,?,'verify',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 24 HOUR))`,[sha(t),rows[0].id]);
        await storeMailCode(tx,rows[0].id,email,'verify',code);
      });
      try{await sendMail(email,'Verify your Silent MultiProfile account',`${originBase}/verify-email?verify=${encodeURIComponent(t)}`,code);}catch{console.error('Resend verification email failed');}
    }
    return response(res,200,{ok:true,codeRequired:mailCodesEnabled(),message:'If the account needs verification, a message has been requested'});
  }
  if(p==='/api/login'&&method==='POST'){
    const b=await readJson(req);const email=String(b.email||'').trim().toLowerCase();
    if(!validateEmail(email)||typeof b.password!=='string'||b.password.length>256)return response(res,400,{error:'Invalid credentials'});
    const found=await sql('SELECT id,email,full_name,role,password_hash,verified_at FROM web_users WHERE email=?',[email]);
    const user=found[0];if(!user||!(await verifyPassword(b.password,user.password_hash)))return response(res,401,{error:'Invalid credentials'});
    if(!user.verified_at)return response(res,403,{error:'Verify your email before signing in'});
    await newSession(res,user);
    return response(res,200,{ok:true,user:{id:user.id,email:user.email,name:user.full_name,role:user.role}});
  }
  if(p==='/api/forgot'&&method==='POST'){
    const b=await readJson(req);const email=String(b.email||'').trim().toLowerCase();
    if(!validateEmail(email))return response(res,400,{error:'Invalid email'});
    const users=await sql('SELECT id FROM web_users WHERE email=?',[email]);
    if(users.length&&mailConfigured()){
      const t=token(),code=newMailCode();
      await transaction(async tx=>{
        await tx.sql('DELETE FROM web_tokens WHERE user_id=? AND purpose=?',[users[0].id,'reset']);
        await tx.sql(`INSERT INTO web_tokens(token_hash,user_id,purpose,expires_at)
          VALUES (?,?,'reset',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 HOUR))`,[sha(t),users[0].id]);
        await storeMailCode(tx,users[0].id,email,'reset',code);
      });
      try{await sendMail(email,'Reset your Silent MultiProfile password',`${originBase}/reset-password?reset=${encodeURIComponent(t)}`,code);}catch{console.error('Password reset email failed');}
    }
    return response(res,200,{ok:true,codeRequired:mailCodesEnabled(),message:'If an account exists, a password reset email has been requested'});
  }
  if(p==='/api/reset'&&method==='POST'){
    const b=await readJson(req);
    if(typeof b.token!=='string'||!/^[a-f0-9]{64}$/i.test(b.token)||typeof b.password!=='string'||b.password.length<12||b.password.length>256)return response(res,400,{error:'Invalid reset request'});
    const hash=await hashPassword(b.password);
    const resetUser = await transaction(async tx=>{
      const rows=await tx.sql(`SELECT user_id FROM web_tokens WHERE token_hash=? AND purpose='reset' AND expires_at>UTC_TIMESTAMP() FOR UPDATE`,[sha(b.token)]);
      if(!rows.length)return null;
      await tx.sql('UPDATE web_users SET password_hash=? WHERE id=?',[hash,rows[0].user_id]);
      await tx.sql('DELETE FROM web_sessions WHERE user_id=?',[rows[0].user_id]);
      await tx.sql('DELETE FROM web_tokens WHERE token_hash=?',[sha(b.token)]);
      await discardMailCode(tx,rows[0].user_id,'reset');
      await tx.sql('INSERT INTO web_audit (user_id,action) VALUES (?,?)',[rows[0].user_id,'account.password_reset']);
      return rows[0].user_id;
    });
    if(!resetUser)return response(res,400,{error:'Reset link invalid or expired'});
    return response(res,200,{ok:true});
  }
  const known = (method==='GET' && ['/api/me','/api/profiles','/api/admin/stats'].includes(p)) || (method==='POST' && ['/api/logout','/api/profiles'].includes(p)) || (['PUT','DELETE'].includes(method) && /^\/api\/profiles\/\d+$/.test(p));
  if(!known)return response(res,404,{error:'Unknown endpoint'});
  const user=await getAuth(req);
  if(!user)return response(res,401,{error:'Authentication required'});
  if(secureMutations.has(method)){
    const csrf=req.headers['x-csrf-token'];
    if(!safeEq(String(csrf||''),user.csrf)||!safeEq(sha(user.csrf),user.csrf_hash))return response(res,403,{error:'Invalid CSRF token'});
  }
  if(p==='/api/me'&&method==='GET')return response(res,200,{user:{id:user.user_id,email:user.email,name:user.full_name,role:user.role}});
  if(p==='/api/logout'&&method==='POST'){
    await sql('DELETE FROM web_sessions WHERE id=?',[user.id]);clearSession(res);return response(res,200,{ok:true});
  }
  if(p==='/api/profiles'&&method==='GET'){
    const rows=await sql('SELECT id,name,notes,homepage,created_at,updated_at FROM web_profiles WHERE user_id=? ORDER BY id DESC',[user.user_id]);
    return response(res,200,{profiles:rows});
  }
  if(p==='/api/profiles'&&method==='POST'){
    const b=await readJson(req),name=cleanText(b.name,140),notes=cleanText(b.notes,2000);
    if(!name)return response(res,400,{error:'Profile name required'});
    let homepage;try{homepage=validateHomepage(b.homepage);}catch{return response(res,400,{error:'Invalid homepage URL'});}
    const id=await transaction(async tx=>{
      const result=await tx.sql('INSERT INTO web_profiles(user_id,name,notes,homepage) VALUES(?,?,?,?)',[user.user_id,name,notes,homepage]);
      await tx.sql('INSERT INTO web_audit (user_id,action) VALUES (?,?)',[user.user_id,'profile.created']);
      await enqueueProfileEvent(tx,'profile.created');
      return result.insertId;
    });
    return response(res,201,{ok:true,id});
  }
  const match=p.match(/^\/api\/profiles\/(\d+)$/);
  if(match&&['PUT','DELETE'].includes(method)){
    const id=Number(match[1]);if(!Number.isSafeInteger(id))return response(res,400,{error:'Invalid ID'});
    if(method==='DELETE'){
      const found=await transaction(async tx=>{
        const result=await tx.sql('DELETE FROM web_profiles WHERE id=? AND user_id=?',[id,user.user_id]);
        if(!result.affectedRows)return false;
        await tx.sql('INSERT INTO web_audit (user_id,action) VALUES (?,?)',[user.user_id,'profile.deleted']);
      await enqueueProfileEvent(tx,'profile.deleted');
        return true;
      });
      return found?response(res,200,{ok:true}):response(res,404,{error:'Not found'});
    }
    const b=await readJson(req),name=cleanText(b.name,140),notes=cleanText(b.notes,2000);
    if(!name)return response(res,400,{error:'Name required'});
    let homepage;try{homepage=validateHomepage(b.homepage);}catch{return response(res,400,{error:'Invalid homepage'});}
    const found=await transaction(async tx=>{
      const result=await tx.sql('UPDATE web_profiles SET name=?,notes=?,homepage=? WHERE id=? AND user_id=?',[name,notes,homepage,id,user.user_id]);
      if(!result.affectedRows)return false;
      await tx.sql('INSERT INTO web_audit (user_id,action) VALUES (?,?)',[user.user_id,'profile.updated']);
      await enqueueProfileEvent(tx,'profile.updated');
      return true;
    });
    return found?response(res,200,{ok:true}):response(res,404,{error:'Not found'});
  }
  if(p==='/api/admin/stats'&&method==='GET'){
    if(user.role!=='admin')return response(res,403,{error:'Admin required'});
    const [users]=await sql('SELECT COUNT(*) AS total FROM web_users');
    const [profiles]=await sql('SELECT COUNT(*) AS total FROM web_profiles');
    const logs=await sql('SELECT id,action,created_at FROM web_audit ORDER BY id DESC LIMIT 30');
    return response(res,200,{stats:{users:Number(users.total),profiles:Number(profiles.total)},audit:logs});
  }
  return response(res,404,{error:'Unknown endpoint'});
}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.txt':'text/plain; charset=utf-8'};
const interiorPages=new Set(['/login','/register','/forgot','/forgot-password','/resend','/verify-email','/reset-password','/dashboard']);
const interiorAssets=new Set(['/portal-assets/app.js','/portal-assets/style.css','/portal-assets/favicon.svg','/portal-assets/portal.webmanifest','/portal-assets/icon-192.png','/portal-assets/icon-512.png','/portal-assets/touch-180.png']);
async function staticPage(req,res,p){
  if(req.method!=='GET'&&req.method!=='HEAD')return response(res,405,{error:'Method not allowed'});
  const page=interiorPages.has(p);
  if(!page&&!interiorAssets.has(p))return response(res,404,{error:'Not found'});
  const file=page?path.join(dist,'portal-shell.html'):path.join(dist,p.slice(1));
  let content;try{content=await readFile(file);}catch{return response(res,page?503:404,{error:'Portal asset unavailable'});}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)],'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    'Cache-Control':page?'no-store':'public, max-age=300'});
  if(req.method==='HEAD')res.end();else res.end(content);
}
const server=http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/api'||url.pathname.startsWith('/api/'))return await handleApi(req,res,url);
    return await staticPage(req,res,url.pathname);
  }catch(err){
    const status=Number(err.code)||500;
    console.error('Request failed',err.code||err.message);
    return response(res,status>=400&&status<=599?status:500,{error:status===500?'Internal server error':err.message});
  }
});
const port=Number(process.env.PORT||3000);
server.listen(port,'0.0.0.0',()=>console.log(`Silent MultiProfile web portal listening on ${port}`));
