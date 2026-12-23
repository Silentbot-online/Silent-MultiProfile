import {createHmac,randomUUID} from 'node:crypto';
import {sql,transaction} from './db.mjs';

const types=new Set(['profile.created','profile.updated','profile.deleted']);
const enabled=()=>process.env.MP_WEBHOOK_ENABLED==='true';
export async function enqueueProfileEvent(tx,type){
  if(!enabled())return;
  if(!types.has(type))throw Error('Unsupported webhook event');
  await tx.sql('INSERT INTO web_hook_outbox(id,event_type,next_attempt_at) VALUES (?,?,UTC_TIMESTAMP())',[randomUUID(),type]);
}
export function webhookSettings(env=process.env){
  if(env.MP_WEBHOOK_ENABLED!=='true')return null;
  const url=new URL(env.MP_WEBHOOK_URL||'');
  const key=env.MP_WEBHOOK_SECRET||'';
  const host=env.MP_WEBHOOK_HOST||'';
  if(url.protocol!=='https:'||url.hostname!==host||!host||url.username||url.password||url.hash||url.search||key.length<32)throw Error('Invalid webhook configuration');
  return {url,key};
}
export async function dispatchOne(options={}){
  const config=webhookSettings();
  if(!config)return 'disabled';
  const claim=randomUUID();
  const evt=await transaction(async tx=>{
    const items=await tx.sql(
      "SELECT id,event_type,attempts FROM web_hook_outbox WHERE delivered_at IS NULL AND failed_at IS NULL AND next_attempt_at<=UTC_TIMESTAMP() AND (lease_until IS NULL OR lease_until<UTC_TIMESTAMP()) ORDER BY next_attempt_at,id LIMIT 1 FOR UPDATE");
    if(!items.length)return null;
    const row=items[0];
    await tx.sql('UPDATE web_hook_outbox SET lease_id=?,lease_until=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 60 SECOND) WHERE id=?',[claim,row.id]);
    return row;
  });
  if(!evt)return 'idle';
  let status=0;
  const timestamp=String(Math.floor(Date.now()/1000));
  const body=JSON.stringify({version:1,id:evt.id,type:evt.event_type});
  const signature=createHmac('sha256',config.key).update(timestamp+'.'+body).digest('hex');
  try{
    const res=await (options.transport||fetch)(config.url,{method:'POST',body,redirect:'manual',signal:AbortSignal.timeout(8000),headers:{
      'Content-Type':'application/json','Webhook-Id':evt.id,'Webhook-Timestamp':timestamp,'Webhook-Signature':'v1='+signature}});
    status=res.status;
    if(res.body)await res.body.cancel().catch(()=>{});
  }catch{}
  if(status>=200&&status<300){
    await sql('UPDATE web_hook_outbox SET delivered_at=UTC_TIMESTAMP(),attempts=attempts+1,last_status=?,lease_id=NULL,lease_until=NULL WHERE id=? AND lease_id=?',[status,evt.id,claim]);
    return 'delivered';
  }
  const attempts=Number(evt.attempts)+1;
  const transient=!status||[408,425,429].includes(status)||status>=500;
  if(attempts>=6||!transient){
    await sql('UPDATE web_hook_outbox SET failed_at=UTC_TIMESTAMP(),attempts=?,last_status=?,lease_id=NULL,lease_until=NULL WHERE id=? AND lease_id=?',[attempts,status,evt.id,claim]);
    return 'failed';
  }
  await sql('UPDATE web_hook_outbox SET attempts=?,last_status=?,next_attempt_at=TIMESTAMPADD(SECOND,?,UTC_TIMESTAMP()),lease_id=NULL,lease_until=NULL WHERE id=? AND lease_id=?',
    [attempts,status,Math.min(3600,30*2**(attempts-1)),evt.id,claim]);
  return 'retry';
}
