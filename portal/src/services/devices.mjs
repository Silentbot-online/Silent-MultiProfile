import {sql,transaction} from '../database/db.mjs';

const hex64=/^[0-9a-f]{64}$/;
const deviceId='smp:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const devicePath=new RegExp('^/api/devices/('+deviceId+')$');
const selectionPath=new RegExp('^/api/devices/(current|'+deviceId+')/profile$');
const peers=[['Edg(?:e|A|iOS)?/','Edge'],['(?:OPR|Opera)/','Opera'],['SamsungBrowser/','Samsung Internet'],['(?:Firefox|FxiOS)/','Firefox'],['(?:Chrome|CriOS)/','Chrome'],['Safari/','Safari']];
export function describeAgent(value){
  const ua=String(value||'').slice(0,1024);
  // A display hint only. User agents are never used to authorize an operation.
  if(/^SilentMultiProfile\/\d+(?:\.\d+){1,3} \(Windows NT \d+\.\d+\)$/.test(ua)){
    return {browser:'Windows launcher',system:'Windows',kind:'Computer'};
  }
  const browser=peers.find(([pattern])=>new RegExp(pattern,'i').test(ua))?.[1]||'Browser';
  const system=/iPad|iPhone|iPod/i.test(ua)?'iOS':/Android/i.test(ua)?'Android':/Windows/i.test(ua)?'Windows':
    /CrOS/i.test(ua)?'ChromeOS':/Macintosh|Mac OS X/i.test(ua)?'macOS':/Linux/i.test(ua)?'Linux':'Unknown OS';
  const kind=/iPad|Tablet/i.test(ua)||system==='Android'&&!/Mobile/i.test(ua)?'Tablet':
    /Mobile|iPhone|iPod/i.test(ua)?'Phone':system==='Unknown OS'?'Browser':'Computer';
  return {browser,system,kind};
}
export function parseState(raw){
  if(typeof raw!=='string')return null;
  if(hex64.test(raw))return {csrf:raw};
  try{
    const state=JSON.parse(raw);
    return state?.v===1&&typeof state.csrf==='string'&&hex64.test(state.csrf)?state:null;
  }catch{return null;}
}
export function newState(csrf,ua){
  return JSON.stringify({v:1,csrf,agent:describeAgent(ua),label:'',profile:null,seen:Date.now()});
}
export async function readSession(row,ua){
  const state=parseState(row.payload);
  if(!state)return null;
  if(!state.agent||!state.seen||state.seen<Date.now()-120000){
    state.agent=describeAgent(ua);
    state.seen=Date.now(); state.v=1;
    // Do not roll back a rename, profile selection or logout in another request.
    await sql('UPDATE sessions SET payload=? WHERE id=? AND user_id=? AND BINARY payload=BINARY ? AND expires_at>UTC_TIMESTAMP()',
      [JSON.stringify(state),row.id,row.user_id,row.payload]);
  }
  return {...row,csrf_hash:state.csrf};
}
export function deviceLabel(value){
  if(typeof value!=='string')return null;
  const s=value.trim().normalize('NFC');
  return [...s].length<=48&&!/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(s)?s:null;
}
export function isDeviceRoute(p,method){
  return (method==='GET'&&p==='/api/devices')||(method==='DELETE'&&p==='/api/devices/others')||
    (['DELETE','PUT'].includes(method)&&devicePath.test(p))||(method==='PUT'&&selectionPath.test(p));
}
export function publicDevice(row,current,available){
  const state=parseState(row.payload)||{};
  const agent=state.agent||describeAgent('');
  return {id:row.id,current:row.id===current,label:state.label||'',kind:agent.kind,browser:agent.browser,system:agent.system,
    signedIn:row.created_at,lastActive:state.seen?new Date(state.seen):null,expires:row.expires_at,
    profileId:available.has(state.profile)?state.profile:null};
}
export async function handleDevice({p,method,req,res,user,readJson,response,clearSession}){
  const owner=user.user_id, current=user.id;
  const active="user_id=? AND id LIKE 'smp:%' AND expires_at>UTC_TIMESTAMP()";
  if(method==='GET'){
    const rows=await sql('SELECT id,payload,created_at,expires_at FROM sessions WHERE '+active+' ORDER BY created_at DESC',[owner]);
    const ids=await sql('SELECT id FROM profiles WHERE user_id=? AND COALESCE(is_archived,0)=0',[owner]);
    const available=new Set(ids.map(r=>Number(r.id)));
    const devices=rows.map(row=>publicDevice(row,current,available)).sort((a,b)=>Number(b.current)-Number(a.current)||new Date(b.lastActive||b.signedIn)-new Date(a.lastActive||a.signedIn));
    if(!devices[0]?.current)return response(res,401,{error:'Please sign in again.'});
    return response(res,200,{devices});
  }
  const group=p==='/api/devices/others',switching=method==='PUT'&&p.match(selectionPath);
  const target=switching?(switching[1]==='current'?current:switching[1]):p.match(devicePath)?.[1];
  if(!target&&!group)return response(res,400,{error:'Invalid device.'});
  const data=method==='PUT'?await readJson(req):{};
  if(switching&&data.profileId!==null&&(!Number.isSafeInteger(data.profileId)||data.profileId<1))return response(res,400,{error:'Choose a profile.'});
  const label=deviceLabel(data.label);
  if(method==='PUT'&&!switching&&label===null)return response(res,400,{error:'Use up to 48 characters for the device name.'});
  const result=await transaction(async tx=>{
    await tx.sql('SELECT id FROM users WHERE id=? FOR UPDATE',[owner]);
    const [self]=await tx.sql('SELECT payload FROM sessions WHERE '+active+' AND id=? FOR UPDATE',[owner,current]);
    if(!self)return {status:401,error:'Please sign in again.'};
    let affected=1,action;
    if(method==='DELETE'){
      const clause=group?' AND id<>?':' AND id=?';
      affected=(await tx.sql('DELETE FROM sessions WHERE '+active+clause,[owner,group?current:target])).affectedRows;
      if(!group&&!affected)return {status:404,error:'This session has already ended.'};
      action=group?'device.revoked_others':target===current?'account.logout':'device.revoked';
    }else{
      const row=target===current?self:(await tx.sql('SELECT payload FROM sessions WHERE '+active+' AND id=? FOR UPDATE',[owner,target]))[0];
      const state=parseState(row?.payload);
      if(!state)return {status:404,error:'Session unavailable.'};
      if(switching){
        if(data.profileId!==null){
          const [profile]=await tx.sql('SELECT id FROM profiles WHERE user_id=? AND id=? AND COALESCE(is_archived,0)=0 FOR UPDATE',[owner,data.profileId]);
          if(!profile)return {status:404,error:'Profile unavailable.'};
        }
        state.profile=data.profileId;
        action=data.profileId?'profile.selected':'profile.deselected';
      }else{state.label=label;action='device.renamed';}
      state.v=1;
      // A profile selection is a saved preference only. The other device still
      // requires local confirmation to open anything. Recheck elapsed time
      // after the row locks, and distinguish a no-op from an expired session.
      const saved=await tx.sql('UPDATE sessions SET payload=? WHERE '+active+' AND id=?',[JSON.stringify(state),owner,target]);
      if(!saved.affectedRows){
        const [live]=await tx.sql('SELECT id FROM sessions WHERE '+active+' AND id=? FOR UPDATE',[owner,target]);
        if(!live)return {status:404,error:'Session unavailable.'};
      }
    }
    if(affected)await tx.sql("INSERT INTO audit_logs(user_id,event,action) VALUES (?,'portal',?)",[owner,action]);
    return {ok:true,affected};
  });
  if(result.error)return response(res,result.status,{error:result.error});
  if(method==='DELETE'&&target===current)clearSession(res);
  return response(res,200,result);
}
