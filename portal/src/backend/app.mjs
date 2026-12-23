import {companyDocument,publicText} from './company.mjs';
import {handleProfileTools} from '../services/profile-tools.mjs';
import {mfaRoutes,handleMfa,mfaInfo,sessionMatches,verifyFactor,endEnrollment,cancelPending,canReset} from '../services/mfa.mjs';
import {getRelease,sendDownload} from '../services/releases.mjs';
import {handleDevice,isDeviceRoute,newState,readSession,parseState} from '../services/devices.mjs';
import {handleAccount,accountName} from '../services/account.mjs';
import {connectionReport,handleNetworkReference} from '../services/network-reference.mjs';
import {handlePreferences} from '../services/preferences.mjs';
import {handleProfile,isProfileRoute} from '../services/profiles.mjs';
import {randomUUID} from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql, transaction } from '../database/db.mjs';
import { token,sha,hashPassword,verifyPassword,safeEq,validateEmail } from '../middleware/security.mjs';
import {initializeDatabase} from '../database/schema.mjs';
import { mailConfigured,sendMail,verifyMail } from '../services/email.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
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
function throttle(req,res,route){
  const key=`${req.socket.remoteAddress||'unknown'}:${route}`;
  const now=Date.now();const current=rate.get(key)||{start:now,count:0};
  if(now-current.start>60000){current.start=now;current.count=0;}
  current.count++;rate.set(key,current);
  if(rate.size>10000)rate.delete(rate.keys().next().value);
  if(current.count>15){response(res,429,{error:'Too many requests; retry later'});return false;}
  return true;
}
async function readJson(req,maxBytes=64000){
  const chunks=[]; let total=0;
  for await(const chunk of req){total+=chunk.byteLength;if(total>maxBytes)throw Object.assign(Error('Request too large'),{code:413});chunks.push(chunk);}
  const raw=Buffer.concat(chunks).toString('utf8');
  let parsed;try{parsed=raw?JSON.parse(raw):{};}catch{throw Object.assign(Error('Invalid JSON'),{code:400});}
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Object.assign(Error('Expected a JSON object'),{code:400});
  return parsed;
}
async function getAuth(req){
  const c=cookies(req);const raw=c[sidCookie];
  if(!raw||!/^[0-9a-f]{64}$/.test(raw))return null;
  await initializeDatabase();
  const rows=await sql(`SELECT s.id,s.payload,u.id AS user_id,u.email,u.full_name,u.two_factor_enabled,u.uuid,f.generation,
    CASE WHEN r.name IN ('admin','super_admin') THEN 'admin' ELSE 'user' END AS role
    FROM sessions s JOIN users u ON u.id=s.user_id JOIN roles r ON r.id=u.role_id
    LEFT JOIN smp_portal_mfa_v1 f ON f.owner_id=u.id AND f.owner_uuid=u.uuid AND f.pending_session IS NULL
    WHERE s.token_hash=? AND s.id LIKE 'smp:%' AND s.expires_at>UTC_TIMESTAMP()
      AND u.status='active' LIMIT 1`,[sha(raw)]);
  if(!rows[0]||!sessionMatches(rows[0],parseState(rows[0].payload)))return null;
  const session=await readSession(rows[0],req.headers['user-agent']);
  return session?{...session,csrf:c[csrfCookie]||''}:null;
}
async function newSession(res,user,req,password,code){
  const sid=token(),csrf=token();
  const valid=await transaction(async tx=>{
    const [locked]=await tx.sql('SELECT id,uuid,password_hash,status,two_factor_enabled FROM users WHERE id=? FOR UPDATE',[user.id]);
    if(locked?.status!=='active'||!safeEq(locked.password_hash,user.password_hash))return {status:401,error:'Please sign in again'};
    const factor=await verifyFactor(tx,locked,code,password);
    if(factor.status!==200||factor.requiresSecondFactor)return factor;
    const state=JSON.parse(newState(sha(csrf),req.headers['user-agent']));
    if(factor.generation)state.mfa=factor.generation;
    await tx.sql(`INSERT INTO sessions(id,user_id,token_hash,payload,expires_at)
      VALUES (?,?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 7 DAY))`,['smp:'+randomUUID(),user.id,sha(sid),JSON.stringify(state)]);
    await tx.sql('UPDATE users SET last_login_at=UTC_TIMESTAMP() WHERE id=?',[user.id]);
    await tx.sql("INSERT INTO audit_logs (user_id,event,action) VALUES (?,'portal',?)",[user.id,'account.login']);
    return true;
  });
  if(valid!==true)return valid;
  res.setHeader('Set-Cookie',[cookie(sidCookie,sid,604800),cookie(csrfCookie,csrf,604800)]);
  return true;
}
function clearSession(res){res.setHeader('Set-Cookie',[cookie(sidCookie,'',0),cookie(csrfCookie,'',0)]);}
async function issueProof(tx,user,purpose,raw){
  if(purpose==='verify'){
    await tx.sql("INSERT INTO email_verifications(user_id,email,token,type,expires_at) VALUES(?,?,?,'registration',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 24 HOUR))",[user.id,user.email,sha(raw)]);
  }else{
    await tx.sql('INSERT INTO password_resets(user_id,email,token,expires_at) VALUES(?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 HOUR))',[user.id,user.email,sha(raw)]);
  }
}
async function consumeProof(raw,kind,password,code){
  await initializeDatabase();
  const verify=kind==='verify';
  const table=verify?'email_verifications':'password_resets';
  const filter=verify?" AND type='registration'":"";
  const digest=sha(raw);
  const [proof]=await sql('SELECT id,user_id FROM '+table+' WHERE token=? AND is_used=0 AND expires_at>UTC_TIMESTAMP()'+filter+' LIMIT 1',[digest]);
  if(!proof)return false;
  const hash=verify?null:await hashPassword(password);
  return transaction(async tx=>{
    const [owner]=await tx.sql('SELECT id,uuid,email,status,two_factor_enabled FROM users WHERE id=? FOR UPDATE',[proof.user_id]);
    if(!owner||owner.status!==(verify?'pending':'active')||(verify&&owner.two_factor_enabled))return false;
    if(!verify){
      const [live]=await tx.sql('SELECT id FROM password_resets WHERE id=? AND user_id=? AND email=? AND token=? AND is_used=0 AND expires_at>UTC_TIMESTAMP() FOR UPDATE',[proof.id,proof.user_id,owner.email,digest]);
      if(!live)return false;
      const factor=await verifyFactor(tx,owner,code,'','reset');
      if(factor.requiresSecondFactor)return 'challenge';
      if(factor.status!==200)return factor.status===429?'locked':false;
    }
    const result=await tx.sql('UPDATE '+table+' SET is_used=1 WHERE id=? AND user_id=? AND email=? AND token=? AND is_used=0 AND expires_at>UTC_TIMESTAMP()'+filter,[proof.id,proof.user_id,owner.email,digest]);
    if(result.affectedRows!==1)return false;
    if(verify){
      await tx.sql("UPDATE users SET status='active' WHERE id=? AND status='pending'",[proof.user_id]);
      await tx.sql("UPDATE email_verifications SET is_used=1 WHERE user_id=? AND type='registration' AND is_used=0",[proof.user_id]);
    }
    else{
      if(owner.two_factor_enabled)await endEnrollment(tx,owner,true);
      else await cancelPending(tx,owner.id);
      await tx.sql('UPDATE users SET password_hash=? WHERE id=?',[hash,proof.user_id]);
      await tx.sql('DELETE FROM sessions WHERE user_id=?',[proof.user_id]);
      await tx.sql('UPDATE password_resets SET is_used=1 WHERE user_id=? AND is_used=0',[proof.user_id]);
    }
    await tx.sql("INSERT INTO audit_logs (user_id,event,action) VALUES (?,'portal',?)",[proof.user_id,verify?'account.verified':'account.password_reset']);
    return true;
  });
}
const secureMutations = new Set(['POST','PATCH','PUT','DELETE']);
async function handleApi(req,res,url){
  const method=req.method;
  const requested=url.pathname.replace(/\/$/,'')||'/api';
  let p=requested.replace(/^\/api\/auth\//,'/api/').replace(/^\/api\/verify-email$/,'/api/verify').replace(/^\/api\/forgot-password$/,'/api/forgot').replace(/^\/api\/reset-password$/,'/api/reset');
  if(p==='/api/sessions'||p.startsWith('/api/sessions/'))p='/api/devices'+p.slice(13);
  if(!['GET','POST','PUT','DELETE'].includes(method))return response(res,405,{error:'Method not allowed'});
  const originBase=requestOrigin(req);
  if(secureMutations.has(method)){
    const origin=req.headers.origin;
    if(!originBase || (origin && origin!==originBase))return response(res,403,{error:'Origin rejected'});
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return response(res,415,{error:'JSON required'});
  }
  if(p==='/api/connection'&&method==='GET'){
    if(url.search)return response(res,400,{error:'This check only reports your own request.'});
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    return response(res,200,connectionReport(req));
  }
  if(p==='/api/releases'&&method==='GET')return response(res,200,await getRelease());
  if(p==='/api/live'&&method==='GET')return response(res,200,{ok:true,status:'alive',release:'1.1.0'});
  if(p==='/api/health'&&method==='GET'){
    try{
      await initializeDatabase();
      await sql('SELECT 1');
    }catch{return response(res,503,{ok:false,status:'unavailable',error:'Database or schema unavailable'});}
    if(!mailConfigured()){
      console.error('SMTP configuration incomplete');
      return response(res,503,{ok:false,status:'unavailable',error:'Mail service unavailable'});
    }
    if(!await verifyMail())return response(res,503,{ok:false,status:'unavailable',error:'Mail service unavailable'});
    return response(res,200,{ok:true,status:'ok',service:'Silent MultiProfile web portal'});
  }
  const anonymousPaths=new Set(['/api/register','/api/resend-verification','/api/login','/api/verify','/api/forgot','/api/reset']);
  if(method==='POST'&&anonymousPaths.has(p)&&!throttle(req,res,p))return;
  if(['resend-verification','forgot'].includes(p.slice(5))&&method==='POST'&&(!mailConfigured()||!await verifyMail()))return response(res,503,{error:'Mail service unavailable'});
  if(p==='/api/register'&&method==='POST'){
    if(!mailConfigured())return response(res,503,{error:'Verification email is not configured'});
    const b=await readJson(req);const email=String(b.email||'').trim().toLowerCase();
    const name=accountName(b.name??b.fullName),password=b.password;
    if(b.agree!=='on'&&b.agree!==true)return response(res,400,{error:'Please agree to the terms and privacy policy.'});
    if(!validateEmail(email)||!name||typeof password!=='string'||[...password].length<12||!password.isWellFormed()||Buffer.byteLength(password)>72)return response(res,400,{error:'Use a valid email and name. Passwords need at least 12 characters and at most 72 UTF-8 bytes.'});
    await initializeDatabase();
    if(!await verifyMail())return response(res,503,{error:'Verification email is temporarily unavailable'});
    const prior=await sql('SELECT id FROM users WHERE email=?',[email]);
    if(prior.length)return response(res,409,{error:'An account already exists'});
    const hashed=await hashPassword(password), t=token();
    // Account, verification token and audit record must persist together.
    // The unique-email constraint also protects concurrent registrations.
    try{
      await transaction(async tx=>{
        const [role]=await tx.sql("SELECT id FROM roles WHERE name='user'");
        if(!role)throw Error('Standard role missing');
        const created=await tx.sql("INSERT INTO users(uuid,email,full_name,password_hash,role_id,status) VALUES (?,?,?,?,?,'pending')",[randomUUID(),email,name,hashed,role.id]);
        await tx.sql('INSERT INTO user_roles(user_id,role_id) VALUES (?,?)',[created.insertId,role.id]);
        await issueProof(tx,{id:created.insertId,email},'verify',t);
        await tx.sql("INSERT INTO audit_logs (user_id,event,action) VALUES (?,'portal',?)",[created.insertId,'account.created']);
        await tx.sql("INSERT INTO audit_logs (user_id,event,action) VALUES (?,'portal',?)",[created.insertId,'terms.accepted.2026-12-22']);
      });
    }catch(err){
      if(err.code==='ER_DUP_ENTRY')return response(res,409,{error:'An account already exists'});
      throw err;
    }
    try{await sendMail(email,'Verify your Silent MultiProfile account',`${originBase}/verify-email#verify=${encodeURIComponent(t)}`);}
    catch{return response(res,502,{error:'Account created but verification email failed; request a new verification link'});}
    return response(res,201,{ok:true,message:'Check your email for the verification link'});
  }
  if(p==='/api/verify'&&method==='POST'){
    const b=await readJson(req);
    if(typeof b.token!=='string'||!/^[0-9a-f]{64}$/i.test(b.token))return response(res,400,{error:'Invalid verification token'});
    if(!await consumeProof(b.token,'verify'))return response(res,400,{error:'Verification link invalid or expired'});
    return response(res,200,{ok:true});
  }
  if((p==='/api/resend-verification'||p==='/api/forgot')&&method==='POST'){
    const b=await readJson(req);const email=String(b.email||'').trim().toLowerCase();
    if(!validateEmail(email))return response(res,400,{error:'Invalid email'});
    const verify=p==='/api/resend-verification',raw=token();
    await initializeDatabase();
    const issued=await transaction(async tx=>{
      const [row]=await tx.sql('SELECT id,uuid,email,status,two_factor_enabled FROM users WHERE email=? FOR UPDATE',[email]);
      if(!row||row.status!==(verify?'pending':'active'))return false;
      if(verify?row.two_factor_enabled:!await canReset(tx,row))return false;
      await issueProof(tx,row,verify?'verify':'reset',raw);
      return true;
    });
    if(issued){
      const subject=verify?'Verify your Silent MultiProfile account':'Reset your Silent MultiProfile password';
      const link=originBase+(verify?'/verify-email#verify=':'/reset-password#reset=')+raw;
      try{await sendMail(email,subject,link);}catch{
        console.error('Account email delivery failed');
        const table=verify?'email_verifications':'password_resets';
        await sql('UPDATE '+table+' SET is_used=1 WHERE token=? AND email=?',[sha(raw),email]);
        return response(res,502,{error:'Email delivery unavailable. Please try again later.'});
      }
    }
    return response(res,200,{ok:true,message:verify?'If verification is pending, check your email for a link or code.':'If this account is eligible, check your email for a password reset link or code.'});
  }
  if(p==='/api/login'&&method==='POST'){
    const b=await readJson(req);const email=String(b.email||'').trim().toLowerCase();
    if(!validateEmail(email)||typeof b.password!=='string'||b.password.length>256)return response(res,400,{error:'Invalid credentials'});
    await initializeDatabase();
    const found=await sql("SELECT u.id,u.email,u.full_name,u.password_hash,u.status,u.two_factor_enabled,CASE WHEN r.name IN ('admin','super_admin') THEN 'admin' ELSE 'user' END AS role FROM users u JOIN roles r ON r.id=u.role_id WHERE u.email=?",[email]);
    const user=found[0];if(!user||!(await verifyPassword(b.password,user.password_hash)))return response(res,401,{error:'Invalid credentials'});
    if(user.status==='suspended')return response(res,403,{error:'Contact support to continue signing in.'});
    if(user.status!=='active')return response(res,403,{error:'Verify your email before signing in'});
    const granted=await newSession(res,user,req,b.password,b.code);
    if(granted!==true){
      const {status,...body}=granted;
      return response(res,status,body);
    }
    return response(res,200,{ok:true,user:{id:user.id,email:user.email,name:user.full_name,role:user.role}});
  }
  if(p==='/api/reset'&&method==='POST'){
    const b=await readJson(req),password=b.password??b.newPassword;
    if(typeof b.token!=='string'||!/^[a-f0-9]{64}$/.test(b.token)||typeof password!=='string'||[...password].length<12||!password.isWellFormed()||Buffer.byteLength(password)>72)return response(res,400,{error:'Use a valid code and a password of at least 12 characters and at most 72 UTF-8 bytes.'});
    const reset=await consumeProof(b.token,'reset',password,b.code);
    if(reset==='challenge')return response(res,200,{requiresSecondFactor:true});
    if(reset==='locked')return response(res,429,{error:'Too many incorrect codes. Wait ten minutes and try again.'});
    if(!reset)return response(res,400,{error:'Reset link or recovery code invalid or expired'});
    return response(res,200,{ok:true});
  }
  const isAccount=(method==='GET'&&p==='/api/account/activity')||(method==='PUT'&&p==='/api/account')||(method==='POST'&&p==='/api/account/password');
  const factorRequest=method==='POST'&&mfaRoutes.has(p);
  const preferences=p==='/api/account/preferences'&&['GET','PUT'].includes(method);
  const networkRefs=p==='/api/account/network-references'&&['GET','PUT'].includes(method);
  const profileTools=p==='/api/account/profile-tools'&&['GET','PUT'].includes(method);
  const team=p==='/api/team'&&['GET','POST'].includes(method);
  const known=team||profileTools||networkRefs||preferences||isAccount||factorRequest||isDeviceRoute(p,method)||isProfileRoute(p,method)||(method==='GET'&&['/api/me','/api/admin/stats'].includes(p))||(method==='POST'&&p==='/api/logout');
  if(!known)return response(res,404,{error:'Unknown endpoint'});
  const user=await getAuth(req);
  if(!user||req.headers['x-portal-account']!==undefined&&req.headers['x-portal-account']!==String(user.user_id))return response(res,401,{error:'Authentication required'});
  if(secureMutations.has(method)){
    const csrf=req.headers['x-csrf-token'];
    if(!safeEq(String(csrf||''),user.csrf)||!safeEq(sha(user.csrf),user.csrf_hash))return response(res,403,{error:'Invalid CSRF token'});
  }
  if(p==='/api/me'&&method==='GET')return response(res,200,{user:{id:user.user_id,email:user.email,name:user.full_name,role:user.role,...await mfaInfo(user)}});
  const ctx={p,method,req,res,user,url,readJson,response,clearSession};
  if(team){
    if(method==='POST'&&!throttle(req,res,p+':'+user.user_id))return;
    return handleTeam(ctx);
  }
  if(networkRefs){
    if(method==='PUT'&&!throttle(req,res,p+':'+user.user_id))return;
    return handleNetworkReference(ctx);
  }
  if(profileTools||preferences){
    if(method==='PUT'&&!throttle(req,res,p+':'+user.user_id))return;
    return profileTools?handleProfileTools(ctx):handlePreferences(ctx);
  }
  if(factorRequest){
    if(!throttle(req,res,p+':'+user.user_id))return;
    return handleMfa(ctx);
  }
  if(isAccount){
    if(p==='/api/account/password'&&!throttle(req,res,p+':'+user.user_id))return;
    return handleAccount(ctx);
  }
  if(p==='/api/logout')return handleDevice({...ctx,p:'/api/devices/'+user.id,method:'DELETE'});
  if(isDeviceRoute(p,method))return handleDevice(ctx);
  if(method==='POST'&&p.startsWith('/api/profiles/')&&p.endsWith('/delete')&&!throttle(req,res,'delete-profile:'+user.user_id))return;
  if((p==='/api/profiles/batch'||p==='/api/profiles/tags')&&!throttle(req,res,p+':'+user.user_id))return;
  if(isProfileRoute(p,method))return handleProfile(ctx);
  if(p==='/api/admin/stats'&&method==='GET'){
    if(user.role!=='admin')return response(res,403,{error:'Admin required'});
    const [users]=await sql('SELECT COUNT(*) AS total FROM users');
    const [profiles]=await sql('SELECT COUNT(*) AS total FROM profiles WHERE COALESCE(is_archived,0)=0');
    const logs=await sql('SELECT id,action,created_at FROM audit_logs ORDER BY id DESC LIMIT 30');
    return response(res,200,{stats:{users:Number(users.total),profiles:Number(profiles.total)},audit:logs});
  }
  return response(res,404,{error:'Unknown endpoint'});
}
import {handleTeam} from '../services/team.mjs';
const pages=new Set(['/dashboard/team','/', '/index.html','/start','/register','/login','/forgot','/forgot-password','/reset-password','/verify-email','/resend','/resend-verification','/dashboard','/dashboard/devices','/dashboard/account','/dashboard/profiles','/dashboard/admin','/dashboard/browsers','/downloads','/dashboard/activity','/dashboard/settings','/privacy','/contact','/about','/terms']);
const safeFiles=new Set(['/silentbot.png','/logo.svg','/manifest.json','/icon-192.png','/icon-512.png','/touch-180.png','/app.js','/style.css','/favicon.svg','/manifest.webmanifest','/robots.txt','/sitemap.xml']);
const mime={'.json':'application/manifest+json','.png':'image/png','.xml':'application/xml; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.txt':'text/plain; charset=utf-8'};
// Reuse the release's versioned JS and CSS without loading third-party fonts
// or exposing request-specific data in the HTML of a newly opened profile.
function startDocument(content){
  return content.toString('utf8')
    .replace(/<title>[^<]*<\/title>/i,'<title>Connection &amp; device | Silent MultiProfile</title>')
    .replace(/<meta name="robots"[^>]*>/i,'<meta name="robots" content="noindex, nofollow">')
    .replace(/<meta name="description"[^>]*>/i,'<meta name="description" content="Check the connection and device used by this browser.">')
    .replace(/<link\b[^>]*(?:rel="canonical"|href="https?:\/\/)[^>]*>|<meta property="og:[^>]*>|<script type="application\/ld\+json">[\s\S]*?<\/script>/gi,'')
    .replace(/<main\b[^>]*>[\s\S]*?<\/main>/i,'<main><noscript>Enable JavaScript to check this browser and connection.</noscript></main>');
}
function dashboardDocument(content){
  return content.toString('utf8')
    .replace(/<title>[^<]*<\/title>/i,'<title>Workspace | Silent MultiProfile</title>')
    .replace(/<meta name="robots"[^>]*>/i,'<meta name="robots" content="noindex, nofollow">')
    .replace(/<body\b([^>]*)>([\s\S]*?)<\/body>/i,(_,attributes,body)=>{
      const scripts=body.match(/<script\b[^>]*\bsrc=["'][^"']+["'][^>]*>\s*<\/script>/gi)||[];
      return '<body'+attributes+'><div id="root"><main class="loading" role="status">Opening your workspace…<noscript>Enable JavaScript to open your workspace.</noscript></main></div>'+scripts.join('')+'</body>';
    });
}
async function staticPage(req,res,p){
  if(req.method!=='GET'&&req.method!=='HEAD')return response(res,405,{error:'Method not allowed'});
  if(p.startsWith('/downloads/')&&p!=='/downloads/')return sendDownload(req,res,p);
  const route=p.replace(/\/+$/,'')||'/';
  const text=publicText(p);
  if(text!==null){
    res.writeHead(200,{'Content-Type':p.endsWith('.md')?'text/markdown; charset=utf-8':'text/plain; charset=utf-8',
      'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff',
      'X-Robots-Tag':'noindex, follow','Cache-Control':'public, max-age=300'});
    return res.end(req.method==='HEAD'?undefined:text);
  }
  if(!pages.has(route)&&!safeFiles.has(p))return response(res,404,{error:'Not found'});
  const actualFile=path.join(dist,pages.has(route)?'index.html':p.slice(1));
  let content;
  try{content=await readFile(actualFile);}
  catch{return response(res,503,{error:'Frontend build unavailable'});}
  const type=mime[path.extname(actualFile)]||'application/octet-stream';
  if(route==='/about'||route==='/contact'){
    content=companyDocument(route,content);
    res.setHeader('Link','<https://multiprofile.silentbot.online'+route+'.md>; rel="alternate"; type="text/markdown"');
  }
  const start=route==='/start', dashboard=route==='/dashboard'||route.startsWith('/dashboard/'); if(dashboard)content=dashboardDocument(content);
  if(start){
    content=startDocument(content);
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  }
  const styles=start?"style-src 'self'; font-src 'self'":"style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com";
  res.writeHead(200,{'Content-Type':type,
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'X-Frame-Options':'DENY',...(pages.has(route)&&!['/','/about','/contact','/privacy','/terms','/downloads'].includes(route)?{'X-Robots-Tag':'noindex, nofollow'}:{}),
    'Content-Security-Policy':"default-src 'self'; script-src 'self'; "+styles+"; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    'Cache-Control':start||dashboard?'no-store':actualFile.endsWith('index.html')?'no-cache':'public, max-age=300'});
  if(req.method==='HEAD')res.end();else res.end(content);
}
export async function handleRequest(req,res){
  try{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/api'||url.pathname.startsWith('/api/'))return await handleApi(req,res,url);
    return await staticPage(req,res,url.pathname);
  }catch(err){
    if(res.headersSent||res.destroyed)return;
    if([400,413].includes(err.code))return response(res,err.code,{error:err.message});
    console.error('Request failed',String(err.code||'INTERNAL').replace(/[^A-Z_0-9]/g,'').slice(0,40));
    return response(res,503,{error:'Service temporarily unavailable'});
  }
}
