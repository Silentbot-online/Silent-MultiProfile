async function loadView(message=''){
  const stamp=++revision;
  try{
    const [saved,old,sessions,events,tools]=await Promise.all([
      api('/api/profiles'),api('/api/profiles?archived=1'),api('/api/devices'),
      view==='activity'?api('/api/account/activity'):Promise.resolve({activity:[]}),
      ['overview','profiles','settings','devices'].includes(view)?api(toolsEndpoint).catch(e=>{if(!me)throw e;return null;}):null
    ]);
    if(stamp!==revision||!me)return;
    profiles=saved.profiles; archived=old.profiles;devices=sessions.devices;resetHistory(events);acceptProfileTools(tools);
    confirmAction='';flash(message);
  }catch(ex){
    if(stamp===revision||!me)flash(ex.message,true);
  }
}
// The original form stays in the DOM. No form fields are copied to URLs, storage or history.
let portalGuide=null;
function closePortalGuide(){
  if(!portalGuide)return;
  const {panel,title,trigger,y}=portalGuide;
  portalGuide=null;
  panel.remove();root.hidden=false;root.inert=false;
  document.title=title;
  window.scrollTo(0,y);
  if(trigger.isConnected)trigger.focus({preventScroll:true});
}
function showPortalGuide(trigger,content){
  if(!content)return;
  if(!portalGuide){
    const panel=document.createElement('main');
    panel.id='smp-guide';panel.setAttribute('aria-labelledby','smp-heading');
    portalGuide={panel,trigger,title:document.title,y:window.scrollY};
    history.pushState({smpGuide:true},'');
    root.inert=true;root.hidden=true;
    document.body.appendChild(panel);
  }
  const [title,body]=content;
  const panel=portalGuide.panel;
  document.title=title+' | Silent MultiProfile';
  panel.innerHTML=`<div class="smp-guide-wrap">
    <button type="button" class="btn ghost" id="smp-return">&larr; Back</button>
    <article><h1 id="smp-heading" tabindex="-1">${esc(title)}</h1>${body}</article>
  </div>`;
  window.scrollTo(0,0);
  panel.querySelector('h1').focus({preventScroll:true});
}
function returnFromGuide(){
  if(history.state?.smpGuide)history.back();
  else closePortalGuide();
}
function launcherGuide(){
  return ['Windows browser setup',`
    <h2>Open a saved profile</h2>
    <p>${nativeLauncher()?'In Profiles, choose This app or Selected browser before pressing Play. Installed browsers use their own windows. Choose Setup on any profile to see both options.':'To open the selected Windows browser, close the old app and use Repair or update in the latest 1.1.0 installer.'}</p>
    <p>Open in app uses the embedded Edge WebView2 browser. Your selected profile keeps its local data separately. Choose Workspace to return to the portal.</p>
    <h2>Set up an installed browser</h2>
    <p>Choose a browser below for installation and update instructions. Installing a browser does not change the embedded engine.</p>
    <div class="smp-setup-buttons">${nativeBrowsers.map(name=>publisherGuideButton(name,'Windows')).join('')}</div>
    ${desktopPortal()?'':'<p>Save your edits first. On the Downloads page, review the unsigned Windows preview before installing. Keep Windows protections enabled.</p>'}`];
}
function workspaceGuide(){
  // Show guidance without navigating away from draft edits or verification forms.
  const editing=!!document.querySelector('#editor form, #mp-import-form, .mfa-enrollment, [data-form="preferences"]');
  const entries=[
    ['profiles','Create and organize profiles','Choose New profile, name it and select a device type, system and browser. Leave Homepage empty for Connection & device. Use Quick for a preset, or Multiple to preview a batch before saving.'],
    ['devices','Assign a sign-in','In Devices, find This device and select a saved profile. Rename sessions you recognize and sign out of sessions you no longer use.'],
    ['browsers','Choose how profiles open','In the Windows app choose This app for the embedded view or Selected browser for its own window. In the web portal a profile opens its homepage in your current browser. A saved preference does not install a browser.'],
    ['account','Protect your account','Set up your authenticator in Account and keep your recovery codes somewhere private. Review recent sign-ins in Activity.'],
    ['activity','Review activity','Filter your account history to find profile changes and recent sign-ins. Return to Devices to end a session.'],
    ['settings','Customize the workspace','Choose a startup page, Quick preset, layout density and optional tools. Save the settings to use them on your other signed-in devices.'],
    ...(me?.role==='admin'?[['admin','Review administration','Inspect account totals and recent audit events.']]:[])
  ];
  return ['Workspace guide',`<section class="wb-manual">
    <p>${editing?'Use Back to return to your work.':'Open a section below or use Back to return to the workspace.'}</p>
    ${entries.map(([key,title,explanation],i)=>`<details ${i===0?'open':''}><summary>${i+1}. ${title}</summary><p>${explanation}</p>${editing?'':linkTo(key,'Go to '+sections[key])}</details>`).join('')}
    <h2>Product roadmap</h2><p>Available now · Saved browser preferences, device assignment, download checks and two-step verification.</p>
    <p>Planned · Windows publisher signing and wider device testing. Shared workspaces are under consideration.</p>
    ${editing?'':'<nav aria-label="More resources"><a href="/downloads">Downloads</a><a href="/start">Connection &amp; device</a><a href="/contact">Support</a></nav>'}
  </section>`];
}
function bindPortalGuides(){
  window.addEventListener('popstate',closePortalGuide);
  document.addEventListener('keydown',event=>{
    if(portalGuide&&event.key==='Escape'&&!event.defaultPrevented){event.preventDefault();returnFromGuide();}
  });
  document.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const button=event.target.closest('button');
    if(button){
      if(button.id==='wb-help'&&me&&button.closest('.shell')){showPortalGuide(button,workspaceGuide());return;}
      if(button.id==='smp-return'){returnFromGuide();return;}
      if(button.dataset.installGuide){
        showPortalGuide(button,publisherGuide(button.dataset.installGuide,button.dataset.platform));
        return;
      }
      if(!event.isTrusted||!desktopPortal())return;
      if(button.dataset.openProfile&&root.contains(button)){
        void openDesktopProfile(Number(button.dataset.openProfile),button.dataset.embedded==='true');
        return;
      }
      const name=button.dataset.nativeSetup;
      if(!portalGuide?.panel.contains(button)||!nativeBrowsers.includes(name))return;
      const status=portalGuide.panel.querySelector('#smp-setup-status');
      try{
        window.chrome.webview.postMessage('setup:'+name);
        status.textContent='Requested Windows setup. Review the publisher and confirm installation only if you wish to proceed.';
      }catch{status.textContent='The Windows connection is unavailable. Reopen Silent MultiProfile and try again.';}
      return;
    }
    const link=event.target.closest('a[href]');
    if(!link||link.hasAttribute('download'))return;
    const url=new URL(link.href);
    const here=url.origin===location.origin;
    const editing=!!document.querySelector('#editor form');
    const home=link.hasAttribute('data-profile-home');
    if(here&&!home){
      if((portalGuide||link.closest('.auth-panel,.shell'))&&['/privacy','/terms','/contact','/about'].includes(url.pathname)){
        event.preventDefault();showPortalGuide(link,publicInfo(url.pathname));return;
      }
      if(url.pathname==='/downloads'&&(url.hash==='#launcher'||url.hash==='#emulators'||editing)){
        event.preventDefault();
        showPortalGuide(link,url.hash==='#emulators'?
          ['Mobile setup',setupGuides().replace('id="emulators"','')]:launcherGuide());
        return;
      }
    }
    if(editing&&(home||!here||!portalGuide)){
      event.preventDefault();
      showPortalGuide(link,['Finish editing first','<p>Save or cancel your changes before leaving the profile editor. Use Back to return to your draft.</p>']);
      return;
    }
    if(desktopPortal()&&!here){
      event.preventDefault();
      showPortalGuide(link,['External destination','<p>This link is outside the workspace. Use the following address on the intended device.</p><p><code>'+esc(url.href)+'</code></p>']);
    }
  });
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
  if(op==='new'||op==='edit'){
    if(!document.getElementById('preset-panel')?.hidden&&document.getElementById('preset-panel'))document.getElementById('preset-close').click();
    showModal(profile,op==='new'?quickProfilePreset():null);return;}
  if(op==='archive-mode'){archiveMode=!archiveMode;queryText=deviceFilter='';confirmAction='';flash('');return;}
  if(['archive','revoke','others','cancel'].includes(op)){
    confirmAction=op==='cancel'?'':op+':'+id;flash('');
    root.querySelector('[data-op^="yes-"]')?.focus();return;
  }
  pending=true;btn.disabled=true;
  try{
    let message='';
    if(op==='logout'){await api('/api/logout',{method:'POST',body:{}});notifyDesktopSignout();location.replace('/login');return;}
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
      form.reset();notifyDesktopSignout();location.replace('/login?changed=1');return;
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
  const content={overview,profiles:profileList,account,devices:deviceList,browsers:setupPage,activity:activityView,settings:settingsPage,admin:()=>'<div id="admin-region" class="loading">Loading administration…</div>'};
  root.innerHTML=`<div class="shell" data-density="${workspacePrefs.density}" data-motion="${workspacePrefs.motion}">${sidebar()}<main class="main"><header class="top"><div><div class="eyebrow">SILENT MULTIPROFILE / ${view.toUpperCase()}</div><h1 tabindex="-1">${title}</h1></div>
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
  if(view==='settings'){bindWorkspaceSettings();bindAddonCenter();}
  if(view==='devices'){void bindNetworkPanel();bindLayout();}
  const activeNav=root.querySelector('.nav [aria-current]');
  if(activeNav&&activeNav.parentElement.scrollWidth>activeNav.parentElement.clientWidth)activeNav.parentElement.scrollLeft=activeNav.offsetLeft-18;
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
    await readWorkspacePreferences();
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
