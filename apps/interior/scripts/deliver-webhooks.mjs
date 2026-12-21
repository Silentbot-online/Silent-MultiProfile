import {dispatchOne} from '../server/webhook.mjs';
try{
  for(let i=0;i<10;i++){
    const result=await dispatchOne();
    if(['idle','disabled'].includes(result)){if(!i)console.log(result);break;}
    console.log(result);
  }
}catch{console.error('Webhook dispatch failed; check schema and private runtime configuration');process.exitCode=1;}
finally{process.exit(process.exitCode||0);}
