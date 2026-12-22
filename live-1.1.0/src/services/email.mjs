import { validateEmail } from '../middleware/security.mjs';

export function mailConfigured(env=process.env){
  const {SMTP_HOST:host,SMTP_USER:user,SMTP_PASS:pass,SMTP_FROM:from,SMTP_PORT='465',SMTP_SECURE,APP_URL:url}=env;
  const port=Number(SMTP_PORT);
  const loopbackTLS=host==='127.0.0.1'&&port>1024&&port<=65535&&SMTP_SECURE==='true';
  return Boolean(host && url && validateEmail(user) && pass && validateEmail(from)
    && user.toLowerCase()===from.toLowerCase() && ([465,587].includes(port)||loopbackTLS)
    && (SMTP_SECURE===undefined||SMTP_SECURE===String(port!==587)));
}
let socketProvider;
// Allow an in-process transport to use a private TLS socket in isolated integration tests.
// This hook has no HTTP or environment option to supply a socket.
export function setPrivateSocketProvider(fn){
  if(process.env.SMP_STAGE!=='mpqa1222'||!/^u\d+_mpqa1222$/.test(process.env.DB_NAME)||typeof fn!=='function')throw Error('Isolated staging only');
  socketProvider=fn;
}
async function transport(){
  if(!mailConfigured())throw Error('SMTP is not configured');
  const nodemailer=(await import('nodemailer')).default;
  const port=Number(process.env.SMTP_PORT||465);
  return nodemailer.createTransport({
    getSocket:socketProvider,host:process.env.SMTP_HOST,port,secure:port!==587,requireTLS:port===587,
    auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS},
    tls:{rejectUnauthorized:true,minVersion:'TLSv1.2'},connectionTimeout:8000,
    greetingTimeout:8000,socketTimeout:12000,disableFileAccess:true,disableUrlAccess:true
  });
}
let check,until=0;
export async function verifyMail(){
  if(!check||Date.now()>=until){
    until=Date.now()+60000;
    check=transport().then(t=>t.verify()).catch(err=>{
      const code=['EAUTH','EDNS','ETIMEDOUT','ECONNECTION','ESOCKET','ETLS','ECONNRESET','ECONNREFUSED','EHOSTUNREACH','ENOTFOUND','EAI_AGAIN','EPROTOCOL'].includes(err.code)?err.code:'OTHER';
      const status=Number.isInteger(err.responseCode)?err.responseCode:0;
      console.error('SMTP readiness failed',code,status);
      return false;
    });
  }
  return check;
}
export async function sendMail(to,subject,link){
  if(!validateEmail(to))throw Error('Invalid recipient');
  const url=new URL(link);
  const params=new URLSearchParams(url.hash.slice(1));
  const reset=params.has('reset');
  const code=params.get(reset?'reset':'verify');
  if(url.origin!==new URL(process.env.APP_URL).origin||!/^[0-9a-f]{64}$/.test(code))throw Error('Invalid account link');
  const text=[subject,'',link,'','Or paste this one-time code on the '+(reset?'password reset':'email verification')+' page:',code,'',
    'The link and code expire in '+(reset?'one hour.':'24 hours.'),'If you did not request this, ignore this email. Never share this code.'].join('\n');
  const sent=await (await transport()).sendMail({from:process.env.SMTP_FROM,to,subject,text});
  if(!sent.accepted?.length)throw Error('Email was not accepted');
}
