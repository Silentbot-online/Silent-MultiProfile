import express from 'express';
import {createHash} from 'node:crypto';
import {authRouter} from './backend/routes/authRoutes';
import {authMiddleware} from './services/auth';
import {getDb} from './database';
import {smtpConfigured} from './services/email';
const app=express();
app.disable('x-powered-by');
app.use('/api',(_req,res,next)=>{res.set('Cache-Control','no-store');res.set('X-Content-Type-Options','nosniff');next()});
const hits=new Map<string,{n:number;until:number}>();
const allowed=new Set(['/login','/logout','/me','/verify-email','/resend-verification','/forgot-password','/reset-password','/sessions','/register']);
app.get('/api/live',(_req,res)=>res.json({status:'alive'}));
app.get('/api/health',async(_req,res)=>{try{const d=await getDb();await d.get('SELECT 1');res.json({status:'ok'})}catch{res.status(503).json({status:'unavailable'})}});
app.use('/api/auth',express.json({limit:'24kb'}),(req,res,next)=>{
 if(!allowed.has(req.path))return res.status(404).json({error:'Not found'});
 if(!['GET','HEAD'].includes(req.method)){
  const origin=req.get('origin'),allowedOrigin=process.env.MP_SITE_ORIGIN||'https://multiprofile.silentbot.online';
  if(origin && origin!==allowedOrigin)return res.status(403).json({error:'Origin not permitted'});
  const now=Date.now();
  for(const [key,x] of hits)if(x.until<=now)hits.delete(key);
  const k=createHash('sha256').update((req.ip||'')+':'+req.path).digest('hex');
  const v=hits.get(k)??{n:0,until:now+60000};
  if(v.n>=12 || (!hits.has(k) && hits.size>=8000)){res.set('Retry-After','60');return res.status(429).json({error:'Please wait and try again'})}
  v.n++;hits.set(k,v);
  if(req.path==='/register' && (process.env.MP_ENABLE_PUBLIC_REGISTRATION!=='true'||!smtpConfigured())){
   return res.status(503).json({error:'Public account registration is temporarily unavailable'});
  }
  if(req.path==='/login'){
   const {email,password}=req.body||{};
   if(typeof email!=='string'||email.length>254||typeof password!=='string'||!password||password.length>1024)return res.status(400).json({error:'Enter a valid email and password'});
  }
 }
 next();
},authMiddleware,authRouter);
app.use('/api',(_req,res)=>res.status(404).json({error:'Not found'}));
app.use((_err:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>res.status(400).json({error:'Request could not be processed'}));
app.listen(Number(process.env.PORT||31870),'127.0.0.1');
