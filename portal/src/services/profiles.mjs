import {detachTeamProfile} from './team.mjs';
import {createHmac} from 'node:crypto';
import {sql,transaction} from '../database/db.mjs';
import {safeEq,validateHomepage} from '../middleware/security.mjs';
import {parseState} from './devices.mjs';
import {canonicalAddress,insertReferences,prepareReferenceStorage,referenceStorage} from './network-reference.mjs';
import {profileToolsData} from './profile-tools.mjs';

const profileRoute=/^\/api\/profiles\/([1-9]\d*)(\/restore|\/delete)?$/;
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
    Object.keys(body).length!==1||!Array.isArray(body.profiles)||body.profiles.length<1||body.profiles.length>200){
    throw Error('Send a list of 1 to 200 profiles.');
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
  if(!Array.isArray(ids)||ids.length<1||ids.length>200||new Set(ids).size!==ids.length||
     !Array.from(ids).every(id=>Number.isSafeInteger(id)&&id>0)){
    throw Error('Select 1 to 200 different profiles.');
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
const profileColumns='id,name,notes,startup_url AS homepage,device_type,os,browser,created_at,updated_at';
// Timestamps can have one-second precision. Include the last archive transition
// for this owner so even an immediate restore + rearchive invalidates old forms.
const archiveQuery='SELECT '+profileColumns+", (SELECT CAST(COALESCE(MAX(id),0) AS CHAR) FROM audit_logs WHERE user_id=? AND event='portal' AND action IN ('profile.archived','profile.restored')) AS archiveVersion FROM profiles WHERE user_id=? AND is_archived=1";
export function archiveToken(user,profile){
  const {id,name,notes,homepage,device_type,os,browser,created_at,updated_at,archiveVersion}=profile;
  return createHmac('sha256',user.csrf_hash).update(JSON.stringify([
    'delete-profile-v1',user.uuid,user.id,id,name,notes,homepage,device_type,os,browser,created_at,updated_at,archiveVersion
  ])).digest('hex');
}
async function clearSelections(tx,owner,id){
  const sessions=await tx.sql("SELECT id,payload FROM sessions WHERE user_id=? AND id LIKE 'smp:%' FOR UPDATE",[owner]);
  for(const row of sessions){
    const state=parseState(row.payload);
    if(state?.profile===id){
      state.profile=null;
      await tx.sql('UPDATE sessions SET payload=? WHERE user_id=? AND id=?',[JSON.stringify(state),owner,row.id]);
    }
  }
}
async function removePin(tx,owner,id){
  const [table]=await tx.sql("SELECT ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='smp_portal_profile_tools_v1'");
  if(!table)return;
  if(table.engine!=='InnoDB')throw Error('Profile tools require transactional storage');
  const rows=await tx.sql('SELECT revision,settings_json FROM smp_portal_profile_tools_v1 WHERE owner_id=? AND owner_uuid=? FOR UPDATE',owner);
  if(!rows.length)return;
  const [{revision,settings_json}]=rows;
  const settings=JSON.parse(settings_json);
  if(rows.length!==1||!profileToolsData({...settings,revision}))throw Error('Invalid profile tools record');
  if(!settings.pins.includes(id))return;
  settings.pins=settings.pins.filter(pin=>pin!==id);
  const result=await tx.sql('UPDATE smp_portal_profile_tools_v1 SET settings_json=?,revision=revision+1 WHERE owner_id=? AND owner_uuid=? AND revision=?',
    [JSON.stringify(settings),...owner,revision]);
  if(result.affectedRows!==1)throw Error('Could not update pinned profiles');
}
async function deleteArchived(tx,user,id,token){
  const owner=[user.user_id,user.uuid];
  const [row]=await tx.sql(archiveQuery+' AND id=? FOR UPDATE',[user.user_id,user.user_id,id]);
  if(!row)return {status:404,error:'Archived profile unavailable.'};
  if(!safeEq(token,archiveToken(user,row)))return {status:409,error:'The archive changed. Refresh and confirm this profile again.'};
  await detachTeamProfile(tx,user,id);
  await removePin(tx,owner,id);
  await clearSelections(tx,user.user_id,id);
  if(await referenceStorage(tx.sql)){
    await tx.sql('DELETE FROM smp_portal_network_refs_v1 WHERE owner_id=? AND owner_uuid=? AND profile_id=?',[...owner,id]);
  }
  const result=await tx.sql('DELETE FROM profiles WHERE id=? AND user_id=? AND is_archived=1',[id,user.user_id]);
  if(result.affectedRows!==1)throw Error('Profile removal failed');
  await tx.sql("INSERT INTO audit_logs(user_id,event,action) VALUES (?,'portal','profile.deleted')",[user.user_id]);
  return {ok:true,id};
}
export function creationAddress(value){
  if(value===undefined||typeof value==='string'&&!value.trim())return null;
  const address=typeof value==='string'&&canonicalAddress(value.trim());
  if(!address)throw Error('Enter a valid IPv4 or IPv6 address or leave the field blank.');
  return address;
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
    const order=' ORDER BY updated_at DESC,id DESC';
    if(url.searchParams.get('archived')==='1'){
      const rows=await sql(archiveQuery+order,[owner,owner]);
      const profiles=rows.map(row=>{
        const {archiveVersion,...profile}=row;
        return {...profile,deleteToken:archiveToken(user,row)};
      });
      return response(res,200,{profiles});
    }
    const profiles=await sql('SELECT '+profileColumns+' FROM profiles WHERE user_id=? AND COALESCE(is_archived,0)=0'+order,[owner]);
    return response(res,200,{profiles});
  }
  const match=profileRoute.exec(p),archive=method==='DELETE',restore=match?.[2]==='/restore',deleting=match?.[2]==='/delete';
  const id=match?Number(match[1]):null;
  if(match&&!Number.isSafeInteger(id))return response(res,400,{error:'Invalid ID'});
  const batch=p===batchRoute,tags=p===tagRoute;
  let data,address=null;
  if(deleting){
    if(method!=='POST'||url?.search)return response(res,400,{error:'Use the archive confirmation form.'});
    data=await readJson(req,512);
    if(!data||Object.keys(data).length!==2||data.confirmId!==id||typeof data.deleteToken!=='string'||!/^[0-9a-f]{64}$/.test(data.deleteToken)){
      return response(res,400,{error:'Confirm the archived profile ID.'});
    }
  }else if(!archive&&!restore){
    // Bound the decoded request even for escaped, multi-byte notes in 200 rows.
    const body=await readJson(req,batch?2000000:tags?8192:64000);
    try{
      data=batch?profileBatchData(body):tags?profileTagData(body):profileData(body);
      if(p==='/api/profiles')address=creationAddress(body.expectedIp);
      else if(Object.hasOwn(body,'expectedIp'))throw Error('Change an existing profile address in Devices.');
    }catch(err){return response(res,400,{error:err.message});}
    if(address)await prepareReferenceStorage();
  }
  const result=await transaction(async tx=>{
    const [account]=await tx.sql("SELECT id FROM users WHERE id=? AND uuid=? AND status='active' AND COALESCE(two_factor_enabled,0)=? FOR UPDATE",[owner,user.uuid,Number(!!user.two_factor_enabled)]);
    if(!account)return {status:401,error:'Please sign in again.'};
    const [current]=await tx.sql('SELECT payload FROM sessions WHERE id=? AND user_id=? AND expires_at>UTC_TIMESTAMP() FOR UPDATE',[user.id,owner]);
    if(!current||!safeEq(parseState(current.payload)?.csrf,user.csrf_hash))return {status:401,error:'Please sign in again.'};
    if(deleting)return deleteArchived(tx,user,id,data.deleteToken);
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
      if(archive){await detachTeamProfile(tx,user,id);await clearSelections(tx,owner,id);}
      action=archive?'profile.archived':'profile.restored';
    }else if(id!==null){
      await tx.sql('UPDATE profiles SET name=?,notes=?,startup_url=?,device_type=COALESCE(?,device_type),os=COALESCE(?,os),browser=COALESCE(?,browser),browser_brand=COALESCE(?,browser_brand) WHERE id=? AND user_id=?',
        [data.name,data.notes,data.homepage,data.device_type??null,data.os??null,data.browser??null,data.browser??null,id,owner]);
      action='profile.updated';
    }else{
      const created=await insertProfile(tx,owner,data);
      if(address){
        await insertReferences(tx,[owner,user.uuid],[created],address);
        await tx.sql("INSERT INTO audit_logs(user_id,event,action) VALUES (?,'portal','account.network_reference_changed')",[owner]);
      }
      return {ok:true,id:created};
    }
    await tx.sql("INSERT INTO audit_logs(user_id,event,action) VALUES (?,'portal',?)",[owner,action]);
    return {ok:true,id};
  });
  return result.error?response(res,result.status,{error:result.error}):response(res,id===null&&!tags?201:200,result);
}
