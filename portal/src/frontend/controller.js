async function loadView(message=''){
  const stamp=++revision;
  try{
    const [saved,old,sessions,events]=await Promise.all([
      api('/api/profiles'),api('/api/profiles?archived=1'),api('/api/devices'),
      view==='activity'?api('/api/account/activity'):Promise.resolve({activity:[]})
    ]);
    if(stamp!==revision||!me)return;
    profiles=saved.profiles; archived=old.profiles;devices=sessions.devices;resetHistory(events);
    confirmAction='';flash(message);
  }catch(ex){
    if(stamp===revision||!me)flash(ex.message,true);
  }
}
function failure(e){
  if(!me)return flash(e.message,true);
  error=true;msg=e.message;
  const area=document.getElementById('status');
  if(area){area.innerHTML=notice();area.scrollIntoView({block:'nearest'});}
}
async function operation(btn){
  const op=btn.dataset.op,id=btn.dataset.id;
  if(pending)return;
  const profile=profiles.find(p=>String(p.id)===id);
  if(op==='new'||op==='edit'){showModal(profile,op==='new'?quickProfilePreset():null);return;}
  if(op==='archive-mode'){archiveMode=!archiveMode;queryText=deviceFilter='';confirmAction='';flash('');return;}
  if(['archive','revoke','others','cancel'].includes(op)){
    confirmAction=op==='cancel'?'':op+':'+id;flash('');
    root.querySelector('[data-op^="yes-"]')?.focus();return;
  }
  pending=true;btn.disabled=true;
  try{
    let message='';
    if(op==='logout'){await api('/api/logout',{method:'POST',body:{}});location.replace('/login');return;}
    if(op==='select'){
      const profileId=sessionHere()?.profileId===Number(id)?null:Number(id);
      await api('/api/devices/current/profile',{method:'PUT',body:{profileId}});
      message=profileId?'Profile selected on this device.':'Profile deselected.';
    }else if(op==='yes-archive'||op==='restore'){
      const restore=op==='restore';
      await api('/api/profiles/'+id+(restore?'/restore':''),{method:restore?'POST':'DELETE',body:{}});
      message=restore?'Profile restored.':'Profile archived.';
      if(restore){archiveMode=false;queryText=deviceFilter='';}
    }else if(op==='yes-revoke'||op==='yes-others'){
      const other=op==='yes-others';
      const result=await api('/api/devices/'+(other?'others':id),{method:'DELETE',body:{}});
      message=other?'Other sessions signed out ('+result.affected+').':'Device signed out.';
    }else if(op!=='refresh')return;
    await loadView(message);
  }catch(ex){failure(ex);}finally{pending=false;btn.disabled=false;}
}
async function saveSettings(event){
  event.preventDefault();
  if(pending)return;
  const form=event.currentTarget,kind=form.dataset.form,btn=form.querySelector('button');
  const body=Object.fromEntries(new FormData(form));
  pending=true;btn.disabled=true;
  try{
    if(kind==='pin'||kind==='assign'){
      const target=kind==='pin'?form.dataset.id:body.sessionId;
      const assigned=body.profileId?Number(body.profileId):null;
      await assignProfile(target,assigned);
      const label=deviceID({id:target});
      await loadView(assigned?profileID(assigned)+' assigned to '+label+'. Refresh that session to see the change.':'Assignment removed from '+label+'.');
      return;
    }
    if(kind==='password'){
      if(body.password!==body.confirmation)throw Error('The new passwords do not match.');
      delete body.confirmation;
      await api('/api/account/password',{method:'POST',body});
      form.reset();location.replace('/login?changed=1');return;
    }
    if(kind==='rename'){
      await api('/api/devices/'+form.dataset.id,{method:'PUT',body});
      await loadView('Device name saved.');
    }else if(kind==='account'){
      const result=await api('/api/account',{method:'PUT',body});
      me={...me,...result.user};flash('Account updated.');
    }
  }catch(e){failure(e);}finally{pending=false;btn.disabled=false;}
}
function render(){
  if(!me)return authScreen('login');
  const title=({overview:'Dashboard',profiles:'Profile management',browsers:'Browser setup',account:'Account & security'})[view]||sections[view];
  document.title=title+' | Silent MultiProfile';
  const content={overview,profiles:profileList,account,devices:deviceList,browsers:setupPage,activity:activityView,admin:()=>'<div id="admin-region" class="loading">Loading administration…</div>'};
  root.innerHTML=`<div class="shell">${sidebar()}<main class="main"><header class="top"><div><div class="eyebrow">SILENT MULTIPROFILE / ${view.toUpperCase()}</div><h1 tabindex="-1">${title}</h1></div>
    <div class="actions"><span class="pill">● Signed in</span>${button('logout',svg('logout')+' Sign out')}</div></header>
    <div id="status" aria-live="polite">${notice()}</div>${content[view]()}
    <footer class="footer"><span>© 2026 Silent MultiProfile</span><a href="/downloads">Downloads</a><a href="/privacy">Privacy</a><a href="/contact">Support</a></footer></main></div>`;
  root.querySelectorAll('[data-op]').forEach(b=>b.onclick=()=>operation(b));
  root.querySelectorAll('[data-form]').forEach(form=>form.addEventListener('submit',saveSettings));
  root.querySelector('input[type=search]')?.addEventListener('input',e=>{queryText=e.target.value;refreshRows();});
  root.querySelector('#device-filter')?.addEventListener('change',e=>{deviceFilter=e.target.value;refreshRows();});
  if(view==='admin')void adminView();
  if(view==='account')bindMfaSettings();
  if(view==='activity')bindHistory();
  if(view==='browsers')bindCatalog();
  if(view==='profiles'||view==='overview')bindProfileTable();
}
function refreshRows(){
  confirmAction='';
  const list=document.getElementById('profile-list');list.innerHTML=profileRows();
  list.querySelectorAll('[data-op]').forEach(b=>b.onclick=()=>operation(b));
}
async function initialize(){
  view=Object.keys(sections).find(k=>route(k)===current)||'overview';
  root.innerHTML='<main class="loading" role="status">Opening your workspace…</main>';
  try{
    const result=await api('/api/me');me=result.user;
    if(view==='admin'&&me.role!=='admin'){view='overview';history.replaceState({},'','/dashboard');}
    await loadView();
  }catch(ex){
    me=null;error=true;msg=ex.status===401?'Please sign in to open your dashboard.':ex.message;
    history.replaceState({},'','/login?next='+encodeURIComponent(current));authScreen('login');
  }
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  document.addEventListener('visibilitychange',async()=>{
    if(document.hidden||!me)return;
    try{
      const result=await api('/api/me');
      if(me&&me.id!==result.user.id)location.reload();
    }catch(e){if(e.status===401)flash(e.message,true);}
  });
}
async function adminView(){try{
  const {stats,audit}=await api('/api/admin/stats');
  const region=document.getElementById('admin-region');if(!region)return;
  region.innerHTML=`<div class="grid"><div class="card"><div class="label">Total accounts</div><div class="metric">${Number(stats.users)}</div></div><div class="card"><div class="label">Saved profiles</div><div class="metric">${Number(stats.profiles)}</div></div><div class="card"><div class="label">Security</div><div class="metric sec-metric">Audit enabled</div></div></div><div class="section"><h3>Recent activity</h3></div><div class="table">${audit.map(a=>`<div class="row"><div><div class="row-title">${esc(a.action)}</div><div class="row-sub">${esc(a.created_at)}</div></div><span class="tag">#${Number(a.id)}</span></div>`).join('')||'<div class="empty">No activity yet.</div>'}</div>`;
}catch(ex){if(!me)return flash(ex.message,true);const region=document.getElementById('admin-region');if(region)region.textContent=ex.message;}}
