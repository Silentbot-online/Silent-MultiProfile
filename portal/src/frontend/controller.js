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
function profileAppGuide(){
  return ['Open this profile in the installed app',`<p>Your saved profile is available in your account. The website cannot launch an isolated local browser or monitor its live page. Open Silent MultiProfile on your device, sign in, and press Play in Profiles. On Windows, choose This app. Your dashboard remains open here.</p><a href="/downloads" class="btn">App downloads and setup</a>`];
}
function connectionGuide(){
  return ['Connection &amp; device',`<p>Compare the address reported by this portal in Devices / IP check. A saved expected IP does not change routing. A native profile may have its own connection test when supported.</p><a href="/dashboard/devices#network" class="btn">Open IP check</a>`];
}
async function workspaceDownloadsGuide(trigger){
  showPortalGuide(trigger,['Downloads & updates','<section id="workspace-downloads" aria-live="polite">Checking release files…</section>']);
  const slot=portalGuide?.panel.querySelector('#workspace-downloads');
  if(!slot)return;
  try{const release=await api('/api/releases');if(slot.isConnected)slot.innerHTML=downloadPanel(release);}
  catch{if(slot.isConnected)slot.textContent='Unable to check downloads right now. Use Back and try again.';}
}
function workspaceGuide(){
  // A guide can be opened over an edit. Never turn the guide into a way to discard it.
  const editing=!!document.querySelector('#editor form, #mp-import-form, #team-invite:not([hidden]), #team-join:not([hidden]), #team-code:not([hidden]), #preset-panel:not([hidden]), .mfa-enrollment, .mfa-form, #net-confirm:not([hidden]), .shell .confirm, #prefs-revert:enabled')
    ||Array.from(root.querySelectorAll('form[data-form] input, form[data-form] select, #net-expected, #pt-bulk-tag')).some(field=>{
      if(field.type==='password')return Boolean(field.value);
      if(field.type==='checkbox'||field.type==='radio')return field.checked!==field.defaultChecked;
      if(field.tagName==='SELECT'){
        const initial=Array.from(field.options).findIndex(option=>option.defaultSelected);
        return field.selectedIndex>=0&&field.selectedIndex!==Math.max(initial,0);
      }
      return field.value!==field.defaultValue;
    });
  const entries=[
    ['profiles','Create and organize profiles','Choose New profile. Pick a device, system and browser. You can add an expected IP for comparison. Leave the homepage blank to open Connection &amp; device.',
      'Quick applies a preset. Multiple previews up to 200 profiles from an XLSX, CSV or JSON file. To remove one of your profiles, archive it first. In Archived, restore it or review its ID before confirming permanent deletion. This does not erase browser data saved on your devices.'],
    ['devices','Assign a profile and check your connection','Find This device, choose a profile and save the assignment. Rename familiar sign-ins and sign out of any you no longer use.',
      'Choose IP check, then Check my IP. Compare the address seen by the portal with your saved reference. Select up to 200 profiles to save or clear an expected IPv4 or IPv6 address. Your connection stays the same.'],
    ['browsers','Choose how profiles open','In the Windows app choose This app for an embedded view or Selected browser for a separate window. The web portal opens the homepage in your current browser.',
      'Use the browser catalog for setup instructions. Saving a preference does not install software. Mobile setup explains how to preview a layout and test on a device.'],
    ['team','Share a project','Select profiles and create a seven-day invitation for one email address. Send the code privately. The recipient signs in to Team and chooses Join.',
      'Viewers see the selected profile summaries. Contributors can also edit a shared note. Use Revoke to end access. Archiving removes that profile from all shares.'],
    ['account','Protect your account','Use Two-factor to set up your authenticator. Store the recovery codes privately. Changing your password signs you out on every device.'],
    ['activity','Review recent changes','Filter your history by category. Export page CSV includes only the events on the current page. Use Devices to end an unfamiliar session.'],
    ['settings','Customize the workspace','Choose a startup page, Quick preset and layout density. Review the export privacy setting and optional tools. Save, then refresh on other signed-in devices.'],
    ...(me?.role==='admin'?[['admin','Review administration','Check account and profile totals and review recent audit events.']]:[])
  ];
  return ['Workspace guide',`<section class="wb-manual">
    <p>${editing?'Use Back to return to your work. Finish your changes before opening another section.':'Follow these steps or open a section to pick up where you left off.'}</p>
    ${entries.map(([key,title,...paragraphs],i)=>`<details ${(view==='overview'?i===0:key===view)?'open':''}>
      <summary><span class="db-number">${i+1}</span>${title}</summary>
      ${paragraphs.map(t=>`<p>${t}</p>`).join('')}${editing?'':linkTo(key,'Go to '+sections[key])}</details>`).join('')}
    <h2>Product roadmap</h2>
    <dl class="db-roadmap">
      <div><dt>Available now</dt><dd>Team invitations, XLSX import, 200-profile batches, IP comparisons, download checks and two-factor authentication.</dd></div>
      <div><dt>Planned</dt><dd>Windows publisher signing and testing on more physical devices.</dd></div>
      <div><dt>Under review</dt><dd>Shared project folders and single sign-on.</dd></div>
    </dl>
    ${editing?'':'<nav aria-label="More resources"><a href="/downloads">Downloads</a><a href="/start">Connection &amp; device</a><a href="/contact">Support</a></nav>'}
  </section>`];
}
function bindPortalGuides(){
  // Keep an open profile or import draft intact when a second action would replace it.
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('button');
    if(!trigger||!trigger.closest('.shell')||trigger.closest('#editor')||!root.querySelector('#editor form'))return;
    if(!trigger.matches('[data-op], #pt-import, [data-pt-bulk="apply"], [data-open-profile], [data-profile-web]'))return;
    event.preventDefault();
    event.stopPropagation();
    showPortalGuide(trigger,['Finish editing first','<p>Return to your draft and save or cancel it before starting another action.</p>']);
  },true);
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
      if(event.isTrusted&&me&&button.dataset.profileWeb&&root.contains(button)){
        showPortalGuide(button,profileAppGuide());return;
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
      if(me&&url.pathname==='/start'&&(portalGuide||link.closest('.shell'))){
        event.preventDefault();showPortalGuide(link,connectionGuide());return;
      }
      if(url.pathname==='/downloads'&&(url.hash==='#launcher'||url.hash==='#emulators'||editing)){
        event.preventDefault();
        showPortalGuide(link,url.hash==='#emulators'?
          ['Mobile setup',setupGuides().replace('id="emulators"','')]:launcherGuide());
        return;
      }
    }
    if(me&&here&&!home&&url.pathname==='/downloads'&&(portalGuide||link.closest('.shell'))){
      event.preventDefault();void workspaceDownloadsGuide(link);return;
    }
    if(editing&&(home||!here||!portalGuide)){
      event.preventDefault();
      showPortalGuide(link,['Finish editing first','<p>Save or cancel your changes before leaving the profile editor. Use Back to return to your draft.</p>']);
      return;
    }
    if((desktopPortal()||me&&(portalGuide||link.closest('.shell')))&&!here){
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
  if(op==='delete'){requestProfileDeletion(btn,Number(id));return;}
  if(op==='new'||op==='edit'){
    if(!document.getElementById('preset-panel')?.hidden&&document.getElementById('preset-panel'))document.getElementById('preset-close').click();
    showModal(profile,op==='new'?quickProfilePreset():null);return;}
  if(op==='archive-mode'){archiveMode=!archiveMode;queryText=deviceFilter='';confirmAction='';flash('');return;}
  if(op==='archive'||(op==='cancel'&&confirmAction.startsWith('archive:'))){
    const rowId=Number(op==='archive'?id:confirmAction.slice('archive:'.length));
    const draft=document.getElementById('pt-bulk-tag')?.value;
    refreshRows(op==='archive'?'archive:'+rowId:'');
    const input=document.getElementById('pt-bulk-tag');
    if(input&&draft)input.value=draft;
    const next=op==='archive'?'yes-archive':'archive';
    root.querySelector('[data-op="'+next+'"][data-id="'+rowId+'"]')?.focus();
    return;
  }
  if(['revoke','others','cancel'].includes(op)){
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
  const content={overview,team:teamPage,profiles:profileList,account,devices:deviceList,browsers:setupPage,activity:activityView,settings:settingsPage,admin:()=>'<div id="admin-region" class="loading">Loading administration…</div>'};
  root.innerHTML=`<div class="shell" data-density="${workspacePrefs.density}" data-motion="${workspacePrefs.motion}">${sidebar()}<main class="main" aria-labelledby="workspace-title"><header class="top"><div><div class="eyebrow">Silent MultiProfile / ${sections[view]}</div><h1 id="workspace-title" tabindex="-1">${title}</h1></div>
    <div class="actions"><span class="pill">Signed in</span>${button('logout',svg('logout')+' Sign out')}</div></header>
    <div id="status" aria-live="polite">${notice()}</div>${sectionLinks(view)}${content[view]()}
    <footer class="footer"><span>&copy; 2026 Silent MultiProfile</span><a href="/downloads">Downloads</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/contact">Support</a><a href="#workspace-title">Back to top</a></footer></main></div>`;
  root.querySelectorAll('[data-op]').forEach(b=>b.onclick=()=>operation(b));
  root.querySelectorAll('[data-form]').forEach(form=>form.addEventListener('submit',saveSettings));
  if(view==='profiles'||view==='overview')root.querySelector('input[type=search]')?.addEventListener('input',e=>{queryText=e.target.value;refreshRows();});
  root.querySelector('#device-filter')?.addEventListener('change',e=>{deviceFilter=e.target.value;refreshRows();});
  if(view==='admin')void adminView();
  if(view==='account')bindMfaSettings();
  if(view==='team')void bindTeam();
  if(view==='activity')bindHistory();
  if(view==='settings'){bindWorkspaceSettings();bindAddonCenter();}
  if(view==='devices'){void bindNetworkPanel();bindLayout();}
  const activeNav=root.querySelector('.nav [aria-current]');
  if(activeNav&&activeNav.parentElement.scrollWidth>activeNav.parentElement.clientWidth)activeNav.parentElement.scrollLeft=activeNav.offsetLeft-18;
  if(view==='browsers')bindCatalog();
  if(view==='profiles')bindProfileTable();
}
function refreshRows(confirmation=''){
  confirmAction=confirmation;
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
