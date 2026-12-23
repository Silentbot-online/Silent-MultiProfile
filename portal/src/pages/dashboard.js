function workspacePath(focus){
  // A saved browser preference is independent of software installed on a device.
  const choice=focus&&browserSource(focus.browser,focus.os);
  const count=devices.length+' sign-in'+(devices.length===1?'':'s');
  const steps=[
    ['profiles',profiles.length>0,profiles.length?'Manage profiles':'Create a profile',profiles.length+' saved'],
    ['devices',!!focus,focus?'Review devices':'Assign a profile',focus?'Assigned here · '+count:count],
    ['browsers',!!choice,'Browser setup',choice?focus.browser+' preferred':focus?'Check preference':'View options'],
    ['account',!!me.mfa,'Account security',me.mfa?'Two-factor on':'Two-factor off']
  ];
  const done=steps.filter(([,ready])=>ready).length;
  return `<section class="wb-path" aria-labelledby="wb-path-title">
    <div class="wb-path-heading"><h2 id="wb-path-title">Workspace setup</h2>
      <span class="wb-progress">${done} of ${steps.length}<progress aria-label="Workspace setup" value="${done}" max="${steps.length}"></progress></span>
    </div>
    <ol>${steps.map(([id,ready,label,status],i)=>{
      const create=id==='profiles'&&!ready;
      const tag='a';
      const attrs=`href="${route(id)}" data-nav="${id}"`;
      return `<li><${tag} ${attrs} data-step="${id}" class="wb-step${ready?' wb-ready':''}">
        <span class="wb-index" aria-hidden="true">${ready?'<svg width="17" height="17" viewBox="0 0 20 20" fill="none"><path d="m4 10 4 4 8-9" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>':i+1}</span>
        <span><strong>${label}</strong><small>${esc(status)}</small></span>${svg('right')}
      </${tag}></li>`;
    }).join('')}</ol></section>`;
}
function overview(){
  const focus=profileFor(sessionHere());
  const connection=route('devices')+(focus?'?profiles='+Number(focus.id):'')+'#network';
  const address=focus?.homepage&&safeHome(focus.homepage);
  const intro=focus?(focus.homepage?(address?esc(new URL(address).hostname):'Review the saved homepage'):'Default start page · Connection &amp; device'):
    profiles.length?'Assign a saved profile to this sign-in to open it from your dashboard.':'Choose a device, browser and start page for your first profile.';
  const launch=focus&&nativeLauncher()?desktopProfileButton(focus,false,preferEmbedded()):openLink(focus);
  const action=focus?launch+button('edit','Edit profile',focus.id):profiles.length?
    `<a class="btn primary" href="${route('devices')}" data-nav="devices">Assign a profile ${svg('right')}</a>`:
    `<a class="btn primary" href="/dashboard/profiles" data-nav="profiles">Create profile ${svg('right')}</a>`;
  return `<section class="hero"><div class="db-intro">
    <p class="eyebrow">${focus?'Selected on this device':'Workspace overview'}</p>
    <h2>${focus?esc(focus.name):'Welcome, '+esc(me.name)+'.'}</h2>
    ${focus?`<p class="db-pref">${profileID(focus.id)} · ${esc(focus.browser||'Browser not set')} · ${esc(prettyOS(focus.os)||'Platform not set')}</p>`:''}
    <p>${intro}</p></div>
    <div class="db-options"><div class="actions">${action}</div>
      <a class="db-network" href="${connection}">${svg('connection')}Check connection${svg('right')}</a>
    </div></section>
    <div id="editor"></div>${workspacePath(focus)}${toolsOverview()}<section class="card" aria-labelledby="running-title"><h2 id="running-title">Running browser profiles</h2><p>${desktopPortal()?'Open the native Profile manager to see the browser profiles actually running on this PC.':'Live local browser sessions and previews are shown only in the installed app. This website cannot observe them.'}</p><a class="btn ghost" href="/dashboard/profiles" data-nav="profiles">Manage saved profiles</a></section>`;
}

function deviceList(){
  return `<div class="section db-sessions" id="device-sessions" tabindex="-1"><h2>Signed-in browsers (${devices.length})</h2>${button('refresh',svg('refresh')+' Refresh')}</div>
    <p class="hint">Choose a profile for each sign-in and save the assignment. Refresh the portal on that device to see the change.</p>
    <div class="table">${devices.map(d=>{
      const profile=profileFor(d),title=d.browser+' on '+d.system;
      return `<article class="row device ${d.current?'selected-row':''}"><div class="identity"><span class="glyph">${svg(d.kind.toLowerCase())}</span>
        <div><div class="row-title">${esc(d.label||title)} ${d.current?'<span class="tag current">This device</span>':''}</div>
        <div class="row-sub db-device-meta"><span class="record-id">${esc(deviceID(d))}</span> ${esc(d.label?title+' · ':'')}${esc(d.kind)} · ${esc(profile?.name||'No profile selected')}</div>
        <dl class="db-times"><div><dt>Signed in</dt><dd>${localTime(d.signedIn)}</dd></div>
          <div><dt>Last active</dt><dd>${localTime(d.lastActive)}</dd></div>
          <div><dt>Expires</dt><dd>${localTime(d.expires)}</dd></div></dl>
        ${pinForm(d)}<details><summary>Rename device</summary><form class="actions" data-form="rename" data-id="${esc(d.id)}"><input class="field" aria-label="Device name" value="${esc(d.label)}" placeholder="Device name" name="label" maxlength="48"><button class="btn">Save name</button></form></details></div></div>
        <div class="actions">${d.current?button('logout','Sign out here'):confirmButton('revoke',d.id,'Sign out','End this session?')}</div></article>`;
    }).join('')}</div>
    <p class="hint db-device-note">Each sign-in gets its own ID. Browser and platform names are estimates. Last active updates about every two minutes while you use the portal.</p>
    ${devices.length>1?`<div class="section">${confirmButton('others','all','Sign out other devices','Keep only this browser signed in?')}</div>`:''}
    ${typeof layoutCheck==='function'?layoutCheck():''}
    ${typeof networkPanel==='function'?networkPanel():''}
    <section class="card install" id="add-device" tabindex="-1"><h2>${svg('phone')} Add to home screen</h2>
    <div class="db-platforms"><p><strong>iPhone and iPad</strong>Open the portal in Safari. Choose Share, then Add to Home Screen.</p>
      <p><strong>Android</strong>Open the Chrome menu. Choose Add to Home screen or Install app if available.</p></div>
    <p>Use your verified account on each device. Profiles sync through your account. Cookies and browser history stay in each browser.</p></section>`;
}
function account(){
  return `<div class="account-grid"><section class="card" id="account-details" tabindex="-1"><h2>Account details</h2><p class="hint">Account A-${Number(me.id)} · ${me.role==='admin'?'Administrator':'Member'}<br>${esc(me.email)}</p>
    <form class="form" data-form="account"><label>Display name<input class="field" name="name" autocomplete="name" required minlength="2" maxlength="120" value="${esc(me.name)}"></label><button class="btn">Save changes</button></form>
    <hr class="divider"><h2>Account access</h2><div class="links">${linkTo('devices','Manage devices') }${linkTo('browsers','Browser setup and downloads')}${linkTo('activity','Recent activity')}</div>${button('logout','Sign out of this session')}</section>
    <section class="card" id="password-settings" tabindex="-1"><h2>Change password</h2><p class="hint">Use 12 or more characters, up to 72 UTF-8 bytes. Changing your password signs you out everywhere.</p>
    <form class="form" data-form="password"><input type="hidden" autocomplete="username" value="${esc(me.email)}">
    <label>Current password<input class="field" name="currentPassword" type="password" maxlength="256" autocomplete="current-password" required></label>
    <label>New password<input class="field" name="password" type="password" minlength="12" maxlength="72" autocomplete="new-password" required></label>
    <label>Confirm new password<input class="field" name="confirmation" type="password" minlength="12" maxlength="72" autocomplete="new-password" required></label>
    ${mfaPasswordField()}<button class="btn">Change password</button></form><p class="hint"><a href="/forgot-password">Forgot password?</a></p></section>${mfaSettings()}</div>`;
}
const eventLabels={'account.team_invite':'Team invitation created','account.team_accept':'Team invitation accepted','account.team_revoke':'Team access revoked','account.team_leave':'Member left a share','account.team_role':'Team permission changed','account.team_note':'Shared project note updated','terms.accepted.2026-12-22':'Accepted Terms of Service and acknowledged Privacy Policy (22 Dec 2026)','account.login':'Signed in','account.logout':'Signed out','account.created':'Account created','account.verified':'Email verified','account.name_changed':'Display name changed','account.password_changed':'Password changed','account.password_reset':'Password reset','device.revoked':'Signed out a device','device.revoked_others':'Signed out other devices','device.renamed':'Device renamed','profile.created':'Profile created','profile.updated':'Profile updated','profile.deleted':'Profile permanently deleted','profile.archived':'Profile archived','profile.restored':'Profile restored','profile.selected':'Profile selected','profile.deselected':'Profile deselected'};
const quickDevices=[
  ['Windows PC','desktop','Windows','Chrome'],['Windows laptop','laptop','Windows','Edge'],
  ['MacBook','laptop','MacOS','Safari'],['Linux desktop','desktop','Linux','Firefox'],
  ['Android phone','phone','Android','Chrome'],['Android tablet','tablet','Android','Samsung Internet'],
  ['iPhone','phone','iOS','Safari'],['iPad','tablet','iOS','Safari'],
  ['Chromebook','laptop','ChromeOS','Chrome']
];
function profilePresets(){
  if(typeof profileTools==='undefined'||!profileTools)return quickDevices;
  return quickDevices.concat(profileTools.presets.map(p=>[p.name,p.device_type,p.os,p.browser]));
}
function showModal(profile=null,initialPreset=null){
  const bg=document.createElement('div');
  bg.className='card profile-editor mp-edit';
  const here=sessionHere();
  const selector=(title,key,items,initial)=>{
    const value=profile?.[key]||initial;
    return `<label>${title}<select class="field" name="${key}">${profile&&!items.includes(value)?'<option value="">Keep existing</option>':''}${options(items,value)}</select></label>`;
  };
  bg.innerHTML=profileEditorMarkup(profile,here,selector);
  const slot=document.getElementById('editor');
  if(slot)slot.replaceChildren(bg);else document.body.appendChild(bg);
  bg.querySelector('#cancel-modal').onclick=()=>bg.remove();
  const form=bg.querySelector('#profile-form');
  if(slot){
    form.elements.name.focus();
    const {browser,os,device_type}=form.elements;
    const markPreset=()=>{
      for(const button of bg.querySelectorAll('[data-preset]')){
        const [,kind,system,brand]=profilePresets()[Number(button.dataset.preset)];
        const chosen=kind===device_type.value&&system===os.value&&brand===browser.value;
        button.setAttribute('aria-pressed',String(chosen));
      }
    };
    const update=()=>{
      markPreset();
      const source=browserSource(browser.value,os.value);
      const tip=bg.querySelector('#recommend');
      if(nativeLauncher()){
        const target=preferEmbedded()?'app':selectedBrowser({browser:browser.value||profile?.browser})||'app';
        bg.querySelector('#save-open').innerHTML=svg('open')+' Save &amp; open in '+target;
      }
      tip.innerHTML=source?publisherGuideButton(browser.value,os.value)+'<span>Install on the target device.</span>':'<span>Check availability before saving this browser and platform combination.</span>';
      if(device_type.value==='phone'||device_type.value==='tablet')tip.innerHTML+=' <a class="setup-link" rel="noopener" href="/downloads#emulators">Mobile setup</a>';
    };
    const syncBrowsers=(preserve=false)=>{
      const valid=browsers.filter(item=>browserSource(item,os.value));
      const keep=preserve&&profile&&(!profile.browser||!valid.includes(profile.browser));
      const chosen=keep?'':valid.includes(browser.value)?browser.value:os.value==='iOS'||os.value==='MacOS'?'Safari':'Chrome';
      browser.innerHTML=(keep?'<option selected value="">Keep existing preference</option>':'')+options(valid,chosen);update();
    };
    device_type.onchange=()=>{
      const mobile=['tablet','phone'].includes(device_type.value);
      if(mobile&&!['Android','iOS'].includes(os.value))os.value='Android';
      else if(!mobile&&['Android','iOS'].includes(os.value))os.value='Windows';
      syncBrowsers();
    };
    os.onchange=()=>{
      if(['iOS','Android'].includes(os.value)&&!['phone','tablet'].includes(device_type.value))device_type.value='phone';
      else if(!['iOS','Android'].includes(os.value)&&['phone','tablet'].includes(device_type.value))device_type.value='desktop';
      syncBrowsers();
    };
    bg.querySelectorAll('[data-preset]').forEach(btn=>btn.onclick=()=>{
      const [,kind,system,brand]=profilePresets()[Number(btn.dataset.preset)];
      device_type.value=kind;os.value=system;
      syncBrowsers();browser.value=brand;update();
    });
    browser.onchange=update;
    if(!profile)os.onchange();else syncBrowsers(true);
    if(!profile&&Number.isInteger(initialPreset)&&profilePresets()[initialPreset]){
      bg.querySelector('[data-preset="'+initialPreset+'"]').click();
    }
    bindProfileEditor(bg,form,profile,syncBrowsers,update);
    bg.scrollIntoView({block:'nearest'});
  }
  form.addEventListener('submit',async e=>{
    e.preventDefault();const save=e.target.querySelector('[type=submit]');
    if(save.disabled)return;
    const openAfter=e.submitter?.id==='save-open';
    if(openAfter&&!profileHome(form.elements.homepage.value.trim())){
      bg.querySelector('#modal-error').textContent='Enter an HTTP or HTTPS homepage to open after saving.';
      form.elements.homepage.focus();return;
    }
    save.disabled=true;
    if(slot)for(const item of bg.querySelectorAll('button'))item.disabled=true;
    const f=new FormData(e.target),body={};
    for(const key of ['name','homepage','notes','os','browser','device_type'])if(f.get(key)||key==='name')body[key]=f.get(key);
    if(!profile&&f.get('expectedIp')?.trim())body.expectedIp=f.get('expectedIp').trim();
    try{
      const result=await api(profile?'/api/profiles/'+profile.id:'/api/profiles',{method:profile?'PUT':'POST',body});
      bg.remove();queryText=deviceFilter='';archiveMode=false;
      onlyPinned=false;profileTableState.os=profileTableState.browser=profileTableState.tag='';
      profileTableState.checked.clear();profileTableState.confirm=false;
      const id=Number(result.id),target=f.get('assignTo');
      if(target){
        try{await assignProfile(target,id);}
        catch(e){
          if(!me)return flash(e.message,true);
          const warning='Profile '+profileID(id)+' is saved. Assignment failed. '+e.message;
          await loadView();if(me)failure(Error(warning));return;
        }
      }

      await loadView('Profile '+profileID(id)+(target?' saved and assigned.':' saved.')+(body.expectedIp?' Expected IP saved.':''));
      if(openAfter&&e.isTrusted&&me&&!error){
        if(desktopPortal())await openDesktopProfile(id,preferEmbedded());
        else {
          const trigger=root.querySelector('[data-profile-web="'+id+'"]')||root.querySelector('#workspace-title');
          if(trigger)showPortalGuide(trigger,profileAppGuide());
        }
      }
    }catch(ex){
      if(!me){bg.remove();return flash(ex.message,true);}
      if(slot)for(const item of bg.querySelectorAll('button'))item.disabled=false;
      save.disabled=false;bg.querySelector('#modal-error').textContent=ex.message;
    }
  });
}

