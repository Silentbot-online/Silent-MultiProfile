// Device choices describe real sign-ins or the user's intended workspace.
// There is no code here to modify hardware or a browser's reported identity.
function profileEditorMarkup(profile,here,selector){
  return `<header class="mp-edit-bar"><h2>${svg('profiles')} ${profile?'Edit profile':'New profile'}</h2>
      <span>${profile?profileID(profile.id):'Browser workspace'}</span>
      <button type="button" aria-label="Close editor" id="close-profile">×</button></header>
    <form class="form" id="profile-form">
      <section class="mp-edit-card mp-edit-pair">
        <label>Profile name<input class="field" name="name" required maxlength="140" autocomplete="off" placeholder="Name this workspace" value="${esc(profile?.name)}"></label>
        <label>Homepage (optional)<input class="field" name="homepage" type="url" placeholder="https://example.com" maxlength="500" value="${esc(profile?.homepage)}"></label>
      </section>
      <section class="mp-edit-card">
        <div class="mp-title"><strong>${svg('devices')} Browser and device</strong>
          <button class="mp-secondary" type="button" id="config-toggle" aria-controls="config-pool" aria-expanded="false">${svg('search')} Browse configurations</button>
        </div>
        <div id="config-pool" hidden></div>
        <div class="presets" role="group" aria-label="Device presets">${quickDevices.map(([name],i)=>`<button type="button" data-preset="${i}">${esc(name)}</button>`).join('')}</div>
        <div class="choices">${selector('Device type','device_type',deviceTypes,here?.kind==='Phone'?'phone':here?.kind==='Tablet'?'tablet':'desktop')}${selector('Platform','os',platforms,here?.system==='macOS'?'MacOS':here?.system)}${selector('Browser','browser',browsers,here?.browser)}</div>
        <div class="profile-recommend" id="recommend" aria-live="polite"></div>
      </section>
      <section class="mp-edit-card mp-edit-pair">
        <div><label>Assign on save<select class="field" name="assignTo"><option value="">${profile?'Keep current assignments':'Save without assigning'}</option>${deviceChoices()}</select></label>
        <p class="form-help">Refresh the selected device to see its new assignment. Only the person at that device can open a browser.</p></div>
        <div><label>Notes<textarea class="field" rows="3" maxlength="2000" name="notes" aria-describedby="profile-tag-help" placeholder="Project details or reminders">${esc(profile?.notes)}</textarea></label>
        <p class="form-help" id="profile-tag-help">Add tags like #client or #design to filter profiles. Separate tags with spaces.</p></div>
      </section>
      <div class="mp-footer"><span id="modal-error" role="alert"></span>
      <div class="mp-buttons"><button type="button" id="reset-profile">Reset</button>
        <button type="button" id="cancel-modal">Cancel</button>
        <button type="submit">Save profile</button>
        <button class="mp-primary" type="submit" id="save-open">${svg('open')} Save &amp; open${desktopPortal()?' in app':''}</button></div>
      <small>${desktopPortal()?'Save &amp; open in app uses Edge WebView2. Installed browsers are managed separately in <a href="/downloads#launcher">Windows setup</a>.':'Save &amp; open uses this window and its existing browser storage. Use Back to return. For a separate local folder, use the <a href="/downloads#launcher" rel="noopener">Windows launcher</a>.'}</small></div>
    </form>`;
}
function availableConfigurations(){
  const results=quickDevices.map(([label,kind,os,browser])=>({label,kind,os,browser,source:'Preset'}));
  for(const session of devices){
    const os=session.system==='macOS'?'MacOS':session.system;
    const kind=String(session.kind||'').toLowerCase(),browser=session.browser;
    if(!deviceTypes.includes(kind)||!browserSource(browser,os))continue;
    results.unshift({label:deviceName(session),kind,os,browser,source:'Signed in'});
  }
  for(const p of profiles){
    if(!deviceTypes.includes(p.device_type)||!browserSource(p.browser,p.os))continue;
    results.push({label:profileID(p.id)+' · '+p.name,kind:p.device_type,os:p.os,browser:p.browser,source:'Saved'});
  }
  return results;
}
function configRows(items,term='',platform=''){
  const rows=items.map((row,i)=>{
    if(platform&&row.os!==platform)return '';
    if(!Object.values(row).join(' ').toLowerCase().includes(term.trim().toLowerCase()))return '';
    return `<button type="button" data-config="${i}" class="mp-config-row">
      <span>${svg(row.kind)}${esc(row.label)}</span><span>${esc(row.kind)}</span><span>${esc(prettyOS(row.os))}</span>
      <span>${esc(row.browser)}</span><span>${esc(row.source)}</span></button>`;
  }).join('');
  return rows||'<p>No matching configuration. Try a different platform or search.</p>';
}
function bindProfileEditor(bg,form,profile,syncBrowsers,update){
  const pool=bg.querySelector('#config-pool'),toggle=bg.querySelector('#config-toggle');
  const {browser,device_type,os}=form.elements;
  const items=availableConfigurations();
  const initial={brand:browser.value,type:device_type.value,platform:os.value};
  const hide=()=>{pool.hidden=true;toggle.setAttribute('aria-expanded','false');};
  const apply=(kind,system,brand)=>{
    device_type.value=kind;os.value=system;
    syncBrowsers();if(brand&&browserSource(brand,system))browser.value=brand;
    update();hide();browser.focus();
  };
  const reset=bg.querySelector('#reset-profile');
  reset.onclick=()=>{
    form.reset();
    device_type.value=initial.type;os.value=initial.platform;
    syncBrowsers(true);browser.value=initial.brand;
    if(!browser.value&&!profile)syncBrowsers();
    update();hide();
    bg.querySelector('#modal-error').textContent='';
    form.elements.name.focus();
  };
  bg.querySelector('#close-profile').onclick=()=>bg.remove();
  bg.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!reset.disabled){
      if(!pool.hidden){hide();toggle.focus();}else bg.remove();
    }
  });
  toggle.onclick=()=>{
    if(!pool.hidden){hide();return;}
    toggle.setAttribute('aria-expanded','true');
    pool.hidden=false;
    pool.innerHTML=`<div class="mp-config-tools"><input type="search" class="field" aria-label="Search configurations" placeholder="Search devices, browsers or profiles">
      <select class="field" aria-label="Configuration platform"><option value="">All platforms</option>${options(platforms)}</select></div>
      <div class="mp-config-row mp-head"><span>Configuration</span><span>Device</span><span>Platform</span><span>Browser</span><span>Source</span></div>
      <div class="mp-config-results"></div><p>Choose a row to copy the device type, platform and browser. Signed-in devices use information reported by the browser.</p>`;
    const search=pool.querySelector('input'),filter=pool.querySelector('select'),rows=pool.querySelector('.mp-config-results');
    search.onkeydown=e=>{if(e.key==='Enter')e.preventDefault();};
    const refresh=()=>{rows.innerHTML=configRows(items,search.value,filter.value);};
    rows.onclick=e=>{
      const btn=e.target.closest('[data-config]');if(!btn)return;
      const pick=items[Number(btn.dataset.config)];
      if(pick)apply(pick.kind,pick.os,pick.browser);
    };
    filter.onchange=search.oninput=refresh;refresh();search.focus();
  };
}
