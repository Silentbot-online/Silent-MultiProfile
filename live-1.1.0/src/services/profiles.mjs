import {sql,transaction} from '../database/db.mjs';
import {validateHomepage} from '../middleware/security.mjs';
import {parseState} from './devices.mjs';

const profileRoute=/^\/api\/profiles\/([1-9]\d*)(\/restore)?$/;
const batchRoute='/api/profiles/batch';
const tagRoute='/api/profiles/tags';
const batchFields=new Set(['name','notes','homepage','browser','os','device_type']);
export function isProfileRoute(p,method){
  if(p===batchRoute||p===tagRoute)return method==='POST';
  if(p==='/api/profiles')return method==='GET'||method==='POST';
  const match=profileRoute.exec(p);
  return !!match&&(match[2]?method==='POST':['PUT','DELETE'].includes(method));
}
const platforms=['Windows','MacOS','Linux','Android','iOS','ChromeOS'];
const browsers=['Chrome','Firefox','Edge','Safari','Brave','Opera','Samsung Internet'];
const types=['desktop','laptop','tablet','phone'];
export function profileData(data){
  const name=typeof data.name==='string'?data.name.trim():'';
  const notes=typeof data.notes==='string'?data.notes.trim():'';
  if(!name||name.length>140||notes.length>2000)throw Error('Enter a profile name up to 140 characters and notes up to 2,000.');
  const homepage=validateHomepage(data.homepage);
  const result={name,notes,homepage};
  for(const [field,list] of [['browser',browsers],['os',platforms],['device_type',types]]){
    if(data[field]===undefined)continue;
    if(!list.includes(data[field]))throw Error('Choose a supported browser, platform and device type.');
    result[field]=data[field];
  }
  return result;
}
// The batch format is intentionally narrow. Browser data, account identifiers
// and executable options cannot be supplied by an import.
export function profileBatchData(body){
  if(!body||typeof body!=='object'||Array.isArray(body)||!Object.hasOwn(body,'profiles')||
    Object.keys(body).length!==1||!Array.isArray(body.profiles)||body.profiles.length<1||body.profiles.length>20){
    throw Error('Send a list of 1 to 20 profiles.');
  }
  return Array.from(body.profiles,(row,index)=>{
    try{
      if(!row||typeof row!=='object'||Array.isArray(row)||!Object.hasOwn(row,'name')||
        Object.entries(row).some(([key,value])=>!batchFields.has(key)||typeof value!=='string'||!value.isWellFormed())){
        throw Error('Use only name, homepage, notes, browser, os and device_type as text fields.');
      }
      const profile=profileData(row);
      if(profile.homepage){
        const url=new URL(profile.homepage);
        const fragment=new URLSearchParams(url.hash.slice(1).split('?').pop());
        for(const key of [...url.searchParams.keys(),...fragment.keys()]){
          if(/^(?:password|passwd|pass|pwd|secret|token|access_token|refresh_token|id_token|api[_-]?key|auth|session(?:_?id)?|cookies?|verify|reset)$/i.test(key)){
            throw Error('Use a homepage without credentials or private codes.');
          }
        }
      }
      if(/\b(?:password|passwd|access_token|api[_-]?key|cookies?|authorization|set-cookie)\s*[:=]\s*\S/i.test(profile.name+'\n'+profile.notes)){
        throw Error('Leave credentials and cookie data out of profile names and notes.');
      }
      return profile;
    }catch(error){throw Error('Profile '+(index+1)+': '+error.message);}
  });
}
export function profileTagData(body){
  if(!body||typeof body!=='object'||Array.isArray(body)||
     Object.keys(body).length!==3||!['ids','action','tag'].every(key=>Object.hasOwn(body,key))){
    throw Error('Send only ids, action and tag.');
  }
  const {ids,action,tag}=body;
  if(!Array.isArray(ids)||ids.length<1||ids.length>20||new Set(ids).size!==ids.length||
     !Array.from(ids).every(id=>Number.isSafeInteger(id)&&id>0)){
    throw Error('Select 1 to 20 different profiles.');
  }
  if(action!=='add'&&action!=='remove')throw Error('Choose add or remove.');
  if(typeof tag!=='string'||!/^[\p{L}\p{N}][\p{L}\p{M}\p{N}_-]{0,47}$/u.test(tag)){
    throw Error('Use a tag of 1 to 48 characters starting with a letter or number.');
  }
  return {ids:[...ids].sort((a,b)=>a-b),action,tag};
}

// Match the profile table's standalone tags. Never treat a URL fragment as a tag.
export function withProfileTag(notes,{action,tag}){
  const key=label=>label.toLowerCase().normalize('NFC');
  const wanted=key(tag);
  let found=false;
  const result=notes.replace(/(^|\s)#([\p{L}\p{N}][\p{L}\p{M}\p{N}_-]{0,47})(?![\p{L}\p{M}\p{N}_-])/gu,
    (token,space,label)=>{
      if(key(label)!==wanted)return token;
      found=true;
      // Remove just the separator used when appending. Keep line breaks and tabs.
      return action==='remove'?(space===' '?'':space):token;
    });
  if(action==='add'&&!found)return notes+(notes?' ':'')+'#'+tag;
  return result;
}

async function updateProfileTags(tx,owner,data){
  const {ids}=data;
  const placeholders=ids.map(()=>'?').join(',');
  const records=await tx.sql('SELECT id,notes FROM profiles WHERE user_id=? AND COALESCE(is_archived,0)=0 AND id IN ('+
    placeholders+') ORDER BY id FOR UPDATE',[owner,...ids]);
  if(records.length!==ids.length)return {status:404,error:'One or more profiles are unavailable. Refresh and try again.'};
  // Validate the whole selection under lock before changing the first row.
  const edits=[];
  for(const record of records){
    const original=record.notes??'';
    const notes=withProfileTag(original,data);
    if(original===notes)continue;
    if(notes.length>2000)return {status:409,error:'A profile would exceed 2,000 characters in notes. No profiles changed.'};
    edits.push({id:record.id,notes});
  }
  for(const {id,notes} of edits){
    const updated=await tx.sql('UPDATE profiles SET notes=? WHERE id=? AND user_id=? AND COALESCE(is_archived,0)=0',[notes,id,owner]);
    if(updated.affectedRows!==1)throw Error('Profile update failed');
    await tx.sql("INSERT INTO audit_logs(user_id,event,action) VALUES (?,'portal',?)",[owner,'profile.updated']);
  }
  return {ok:true,count:ids.length,changed:edits.length};
}
async function insertProfile(tx,owner,data){
  const browser=data.browser||'Chrome';
  const created=await tx.sql('INSERT INTO profiles(user_id,name,notes,startup_url,device_type,os,browser,browser_brand) VALUES(?,?,?,?,?,?,?,?)',
    [owner,data.name,data.notes,data.homepage,data.device_type||'desktop',data.os||'Windows',browser,browser]);
  await tx.sql("INSERT INTO audit_logs(user_id,event,action) VALUES (?,'portal',?)",[owner,'profile.created']);
  return created.insertId;
}
export async function handleProfile({method,p,req,res,user,url,readJson,response}){
  const owner=user.user_id;
  if(method==='GET'){
    const archived=url.searchParams.get('archived')==='1'?1:0;
    const profiles=await sql('SELECT id,name,notes,startup_url AS homepage,device_type,os,browser,created_at,updated_at FROM profiles WHERE user_id=? AND COALESCE(is_archived,0)=? ORDER BY updated_at DESC,id DESC',[owner,archived]);
    return response(res,200,{profiles});
  }
  const match=profileRoute.exec(p),archive=method==='DELETE',restore=!!match?.[2];
  const id=match?Number(match[1]):null;
  if(match&&!Number.isSafeInteger(id))return response(res,400,{error:'Invalid ID'});
  const batch=p===batchRoute,tags=p===tagRoute;
  let data;
  if(!archive&&!restore){
    // Bound the decoded request even for escaped, multi-byte notes in 20 rows.
    const body=await readJson(req,batch?384000:tags?4096:64000);
    try{data=batch?profileBatchData(body):tags?profileTagData(body):profileData(body);}catch(err){return response(res,400,{error:err.message});}
  }
  const result=await transaction(async tx=>{
    const [account]=await tx.sql("SELECT id FROM users WHERE id=? AND status='active' AND COALESCE(two_factor_enabled,0)=? FOR UPDATE",[owner,Number(!!user.two_factor_enabled)]);
    if(!account)return {status:401,error:'Please sign in again.'};
    const [current]=await tx.sql('SELECT id FROM sessions WHERE id=? AND user_id=? AND expires_at>UTC_TIMESTAMP() FOR UPDATE',[user.id,owner]);
    if(!current)return {status:401,error:'Please sign in again.'};
    if(tags)return updateProfileTags(tx,owner,data);
    if(batch){
      const ids=[];
      for(const profile of data)ids.push(await insertProfile(tx,owner,profile));
      return {ok:true,count:ids.length,ids};
    }
    let action;
    if(id!==null){
      const [record]=await tx.sql('SELECT id FROM profiles WHERE id=? AND user_id=? AND COALESCE(is_archived,0)=? FOR UPDATE',[id,owner,restore?1:0]);
      if(!record)return {status:404,error:'Profile unavailable.'};
    }
    if(archive||restore){
      await tx.sql('UPDATE profiles SET is_archived=? WHERE id=? AND user_id=?',[archive?1:0,id,owner]);
      if(archive){
        const sessions=await tx.sql("SELECT id,payload FROM sessions WHERE user_id=? AND id LIKE 'smp:%' AND expires_at>UTC_TIMESTAMP() FOR UPDATE",[owner]);
        for(const row of sessions){
          const state=parseState(row.payload);
          if(state?.profile===id){
            state.profile=null;
            await tx.sql('UPDATE sessions SET payload=? WHERE user_id=? AND id=?',[JSON.stringify(state),owner,row.id]);
          }
        }
      }
      action=archive?'profile.archived':'profile.restored';
    }else if(id!==null){
      await tx.sql('UPDATE profiles SET name=?,notes=?,startup_url=?,device_type=COALESCE(?,device_type),os=COALESCE(?,os),browser=COALESCE(?,browser),browser_brand=COALESCE(?,browser_brand) WHERE id=? AND user_id=?',
        [data.name,data.notes,data.homepage,data.device_type??null,data.os??null,data.browser??null,data.browser??null,id,owner]);
      action='profile.updated';
    }else{
      return {ok:true,id:await insertProfile(tx,owner,data)};
    }
    await tx.sql("INSERT INTO audit_logs(user_id,event,action) VALUES (?,'portal',?)",[owner,action]);
    return {ok:true,id};
  });
  return result.error?response(res,result.status,{error:result.error}):response(res,id===null&&!tags?201:200,result);
}
