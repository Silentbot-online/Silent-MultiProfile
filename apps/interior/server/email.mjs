import { validateEmail } from './security.mjs';
export function mailConfigured(){return Boolean(validateEmail(process.env.SMTP_USER)&&process.env.SMTP_PASS&&validateEmail(process.env.SMTP_FROM)&&process.env.APP_URL);}
export async function sendMail(to,subject,link,code){
  if(!mailConfigured())throw Error('SMTP is not configured');
  const nodemailer=(await import('nodemailer')).default;
  const port=Number(process.env.SMTP_PORT||465);
  if(![465,587].includes(port))throw Error('SMTP_PORT must be 465 or 587');
  const transporter=nodemailer.createTransport({
    host:process.env.SMTP_HOST||'smtp.hostinger.com',port,secure:port===465,requireTLS:port===587,
    auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS},
    tls:{rejectUnauthorized:true}
  });
  await transporter.sendMail({from:process.env.SMTP_FROM,to,subject,text:(code?'Your verification code: '+code+' (15 minutes).\n\n':'')+`Open this link to continue: ${link}\n\nIf you did not request this, ignore this message.`});
}
