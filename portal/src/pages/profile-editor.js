// Device choices describe real sign-ins or the user's intended workspace.
// There is no code here to modify hardware or a browser's reported identity.
function profileEditorMarkup(profile,here,selector){
  return `<header class="mp-edit-bar"><h2>${svg('profiles')} ${profile?'Edit profile':'New profile'}</h2>
      <span>${profile?profileID(profile.id):'Browser workspace'}</span>
      <button type="button" aria-label="Close editor" id="close-profile">×</button></header>
    <form class="form" id="profile-form">
      <section class="mp-edit-card mp-edit-pair" aria-labelledby="profile-general">
        <h3 class="mp-title" id="profile-general">${svg('profiles')} General</h3>
        <label>Profile name<input class="field" name="name" required maxlength="140" autocomplete="off" placeholder="Name this workspace" value="${esc(profile?.name)}"></label>
        <label>Homepage (optional)<input class="field" name="homepage" type="url" placeholder="Default · Connection &amp; device" maxlength="500" value="${esc(profile?.homepage)}"><small>Leave empty to show this browser’s IP and device details at launch.</small></label>
      </section>
      <section class="mp-edit-card" aria-labelledby="profile-environment">
        <div class="mp-title"><h3 id="profile-environment">${svg('devices')} Browser and device</h3>
          <button class="mp-secondary" type="button" id="config-toggle" aria-controls="config-pool" aria-expanded="false">${svg('search')} Browse configurations</button>
        </div>
        <div id="config-pool" hidden></div>
        <div class="presets" role="group" aria-label="Device presets">${profilePresets().map(([name],i)=>`<button type="button" data-preset="${i}">${esc(name)}</button>`).join('')}</div>
        <div class="choices">${selector('Device type','device_type',deviceTypes,here?.kind==='Phone'?'phone':here?.kind==='Tablet'?'tablet':'desktop')}${selector('Platform','os',platforms,here?.system==='macOS'?'MacOS':here?.system)}${selector('Browser','browser',browsers,here?.browser)}</div>
        <div class="profile-recommend" id="recommend" aria-live="polite"></div>
      </section>
      ${profile?'':`<section class="mp-edit-card mp-edit-pair mp-network" aria-labelledby="profile-network-title">
        <h3 class="mp-title" id="profile-network-title">${svg('browsers')} Connection check</h3>
        <div><label for="create-ip">Expected IP (optional)</label>
        <input type="text" class="field" id="create-ip" name="expectedIp" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="45" aria-describedby="create-help" placeholder="IPv4 or IPv6 address">
        <p class="form-help" id="create-help">Save an approved address for comparison in Devices. Your connection stays the same.</p></div>
        <div class="create-report"><div><button type="button" id="create-check">Check my IP</button>
          <button type="button" id="create-use" hidden>Use checked IP</button></div>
          <p id="create-result" role="status">Check what the portal sees on this device. Only the address you choose is saved.</p></div>
      </section>`}
      <section class="mp-edit-card mp-edit-pair" aria-labelledby="profile-organization">
        <h3 class="mp-title" id="profile-organization">${svg('settings')} Assignment and tags</h3>
        <div><label>Assign on save<select class="field" name="assignTo"><option value="">${profile?'Keep current assignments':'Save without assigning'}</option>${deviceChoices()}</select></label>
        <p class="form-help">Refresh the selected device to see its new assignment. Only the person at that device can open a browser.</p></div>
        <div><label>Notes<textarea class="field" rows="3" maxlength="2000" name="notes" aria-describedby="profile-tag-help" placeholder="Project details or reminders">${esc(profile?.notes)}</textarea></label>
        <div class="edit-tags"><label for="new-tag">Tags</label><div><input type="text" class="field" id="new-tag" placeholder="#project" aria-describedby="profile-tag-help" autocomplete="off">
        <button type="button" id="add-tag">Add tag</button></div><div id="note-tags"></div></div>
        <p class="form-help" id="profile-tag-help" role="status">Tags are stored in notes. Select a tag to remove it.</p></div>
      </section>
      <div class="mp-footer"><span id="modal-error" role="alert"></span>
      <div class="mp-buttons"><button type="button" id="reset-profile">Reset</button>
        <button type="button" id="cancel-modal">Cancel</button>
        <button type="submit">Save profile</button>
        <button class="mp-primary" type="submit" id="save-open">${svg('open')} Save &amp; open${desktopPortal()&&!nativeLauncher()?' in app':''}</button></div>
      <small>${nativeLauncher()?'The opening mode above the profile list applies when you save. Installed browsers open separately. This app uses WebView2. <a href="/downloads#launcher">Windows setup</a>':desktopPortal()?'Save &amp; open in app uses Edge WebView2. Installed browsers are managed separately in <a href="/downloads#launcher">Windows setup</a>.':'Save &amp; open uses this window and its existing browser storage. Use Back to return. For a separate local folder, use the <a href="/downloads#launcher" rel="noopener">Windows launcher</a>.'}</small></div>
    </form>`;
}
function availableConfigurations(){
  const results=profilePresets().map(([label,kind,os,browser])=>({label,kind,os,browser,source:'Preset'}));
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
function configRows(items,term='',platform='',source='',brand=''){
  const query=term.trim().toLowerCase();
  const rows=items.map((row,i)=>{
    if(platform&&row.os!==platform)return '';
    if(source&&row.source!==source)return '';
    if(brand&&row.browser!==brand)return '';
    if(!Object.values(row).join(' ').toLowerCase().includes(query))return '';
    return `<button type="button" data-config="${i}" class="mp-config-row">
      <span>${svg(row.kind)}${esc(row.label)}</span><span>${esc(row.kind)}</span><span>${esc(prettyOS(row.os))}</span>
      <span>${esc(row.browser)}</span><span>${esc(row.source)}</span></button>`;
  }).join('');
  return rows||'<p>No matching configuration. Clear the filters to see all options.</p>';
}
function bindCreateConnection(form){
  const field=form.elements.expectedIp;
  if(!field)return;
  const check=form.querySelector('#create-check'),use=form.querySelector('#create-use');
  const result=form.querySelector('#create-result'),initial=result.textContent;
  let observed='',generation=0;
  form.addEventListener('reset',()=>{
    generation++;observed='';result.textContent=initial;use.hidden=true;check.disabled=false;
  });
  check.onclick=async()=>{
    const current=++generation;
    observed='';check.disabled=true;use.hidden=true;result.textContent='Checking this device…';
    try{
      const data=await api('/api/connection');
      if(!form.isConnected||current!==generation)return;
      if(!['peer','relay'].includes(data.source)||!data.address){
        result.textContent='A public IP is unavailable here. You can still enter an approved address.';return;
      }
      observed=data.address;use.hidden=false;
      result.textContent=observed+(data.source==='relay'?' · A relay may report the gateway address.':' · Observed by the portal.');
    }catch(e){
      if(!me)return flash(e.message,true);
      if(current===generation)result.textContent=e.message;
    }finally{
      if(current===generation&&!form.querySelector('[type=submit]').disabled)check.disabled=false;
    }
  };
  use.onclick=()=>{if(observed){field.value=observed;field.focus();}};
}
function bindProfileEditor(bg,form,profile,syncBrowsers,update){
  bindCreateConnection(form);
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
  const tagInput=bg.querySelector('#new-tag'),note=form.elements.notes;
  const chips=bg.querySelector('#note-tags'),hint=bg.querySelector('#profile-tag-help');
  function listTags(){
    chips.innerHTML=[...profileTags(note.value)].map(([key,label])=>`<button type="button" data-note-tag="${esc(key)}" aria-label="Remove #${esc(label)}">#${esc(label)} ×</button>`).join('');
    hint.textContent='Tags are stored in notes. Select a tag to remove it.';
  }
  function appendTag(){
    const label=bulkTagLabel(tagInput.value);
    if(!label){hint.textContent='Use a tag of 1–48 letters, numbers, underscores or hyphens. Start with a letter or number.';tagInput.focus();return false;}
    if(!profileTags(note.value).has(label.toLowerCase().normalize('NFC'))){
      const value=note.value+(note.value&&!/\s$/u.test(note.value)?' ':'')+'#'+label;
      if(value.length>note.maxLength){hint.textContent='There is no space for this tag. Shorten the notes first.';return false;}
      note.value=value;
    }
    tagInput.value='';listTags();return true;
  }
  note.oninput=listTags;listTags();
  bg.querySelector('#add-tag').onclick=appendTag;
  tagInput.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();appendTag();}};
  chips.onclick=e=>{
    const btn=e.target.closest('[data-note-tag]');if(!btn)return;
    note.value=note.value.replace(/(^|\s)#([\p{L}\p{N}][\p{L}\p{M}\p{N}_-]{0,47})(?![\p{L}\p{M}\p{N}_-])/gu,
      (all,gap,tag)=>tag.toLowerCase().normalize('NFC')===btn.dataset.noteTag?(gap===' '?'':gap):all);
    listTags();tagInput.focus();
  };
  form.addEventListener('submit',e=>{
    if(tagInput.value.trim()&&!appendTag()){e.preventDefault();e.stopImmediatePropagation();}
  },true);
  const reset=bg.querySelector('#reset-profile');
  reset.onclick=()=>{
    form.reset();listTags();
    device_type.value=initial.type;os.value=initial.platform;
    syncBrowsers(true);browser.value=initial.brand;
    if(!browser.value&&!profile)syncBrowsers();
    update();hide();
    bg.querySelector('#modal-error').textContent='';
    form.elements.name.focus();
  };
  const closeEditor=()=>{
    const back=document.querySelector(profile?'.pt-action[data-op="edit"][data-id="'+Number(profile.id)+'"]':'.pt-new');
    bg.remove();back?.focus();
  };
  bg.querySelector('#close-profile').onclick=bg.querySelector('#cancel-modal').onclick=closeEditor;
  bg.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!reset.disabled){
      if(!pool.hidden){hide();toggle.focus();}else closeEditor();
    }
  });
  toggle.onclick=()=>{
    if(!pool.hidden){hide();return;}
    toggle.setAttribute('aria-expanded','true');
    pool.hidden=false;
    const choices=key=>options([...new Set(items.map(item=>item[key]))].sort());
    pool.innerHTML=`<div class="mp-config-tools">
      <input type="search" class="field" aria-label="Search configurations" placeholder="Search devices, browsers or profiles">
      <select class="field" id="config-platform" aria-label="Configuration platform"><option value="">All platforms</option>${choices('os')}</select>
      <select class="field" id="config-browser" aria-label="Configuration browser"><option value="">All browsers</option>${choices('browser')}</select>
      <select class="field" id="config-source" aria-label="Configuration source"><option value="">All sources</option>${choices('source')}</select>
      <button type="button" id="config-clear">Clear filters</button></div>
      <div id="config-count" role="status"></div>
      <div class="mp-config-row mp-head"><span>Configuration</span><span>Device</span><span>Platform</span><span>Browser</span><span>Source</span></div>
      <div class="mp-config-results"></div><p>Choose a row to copy the device type, platform and browser. Signed-in devices use information reported by the browser.</p>`;
    const search=pool.querySelector('input'),rows=pool.querySelector('.mp-config-results');
    const platform=pool.querySelector('#config-platform'),source=pool.querySelector('#config-source'),brand=pool.querySelector('#config-browser');
    search.onkeydown=e=>{if(e.key==='Enter')e.preventDefault();};
    const refresh=()=>{
      rows.innerHTML=configRows(items,search.value,platform.value,source.value,brand.value);
      rows.scrollTop=0;
      pool.querySelector('#config-count').textContent=rows.querySelectorAll('[data-config]').length+' of '+items.length+' configurations';
    };
    pool.querySelector('#config-clear').onclick=()=>{
      search.value=platform.value=source.value=brand.value='';
      refresh();search.focus();
    };
    rows.onclick=e=>{
      const btn=e.target.closest('[data-config]');if(!btn)return;
      const pick=items[Number(btn.dataset.config)];
      if(pick)apply(pick.kind,pick.os,pick.browser);
    };
    platform.onchange=source.onchange=brand.onchange=search.oninput=refresh;refresh();search.focus();
  };
}
