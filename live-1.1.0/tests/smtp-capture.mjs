// Test-only SMTP receiver. Binds only to a private local socket, accepts only the isolated QA login,
// retains messages in this process and has no relaying or delivery capability.
import tls from 'node:tls';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setPrivateSocketProvider} from '../src/services/email.mjs';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
export async function captureMail({cert,key}){
  const messages=[];
  const user='portal@stage.invalid',password=randomBytes(24).toString('hex');
  const server=tls.createServer({cert,key,minVersion:'TLSv1.2'},socket=>{
    let input='',auth=false,data=null;
    const reply=s=>socket.write(s+'\r\n');
    socket.setTimeout(15000,()=>socket.destroy());
    socket.on('error',()=>{});
    reply('220 localhost ESMTP');
    socket.on('data',chunk=>{
      input+=chunk.toString('utf8');
      if(input.length>64000)return socket.destroy();
      let index;
      while((index=input.indexOf('\r\n'))>=0){
        const line=input.slice(0,index);input=input.slice(index+2);
        if(data!==null){
          if(line==='.'){messages.push(data);data=null;reply('250 captured');}
          else if(data.length<64000)data+=(line.startsWith('..')?line.slice(1):line)+'\n';
          continue;
        }
        if(/^EHLO /i.test(line))reply('250-localhost\r\n250-AUTH PLAIN\r\n250 SIZE 64000');
        else if(/^AUTH PLAIN /i.test(line)){
          const [,name,secret]=Buffer.from(line.slice(11),'base64').toString().split('\0');
          auth=name===user&&secret===password;reply(auth?'235 authenticated':'535 denied');
        }else if(/^QUIT/i.test(line))socket.end('221 bye\r\n');
        else if(!auth)reply('530 authentication required');
        else if(/^MAIL FROM:/i.test(line)||/^RCPT TO:<[^>]+@stage\.invalid>/i.test(line))reply('250 ok');
        else if(/^DATA$/i.test(line)){data='';reply('354 end with dot');}
        else reply('550 refused');
      }
    });
  });
  const path=join(tmpdir(),'mail-'+randomBytes(16).toString('hex')+'.sock');
  server.listen(path); await once(server,'listening');
  setPrivateSocketProvider((options,callback)=>{
    const socket=tls.connect({path,servername:'localhost',ca:cert,rejectUnauthorized:true,minVersion:'TLSv1.2'});
    const fail=e=>callback(e);
    socket.once('error',fail);
    socket.once('secureConnect',()=>{
      socket.removeListener('error',fail);
      callback(null,{connection:socket,secured:true});
    });
  });
  Object.assign(process.env,{SMTP_HOST:'127.0.0.1',SMTP_PORT:'465',SMTP_USER:user,SMTP_FROM:user,SMTP_PASS:password,SMTP_SECURE:'true'});
  return {server,messages};
}
