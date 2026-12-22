// Preferences are scoped to the authenticated account. Portal credentials, URLs,
// and browser state never enter the preferences API.
const workspaceDefaults=Object.freeze({
  start:'overview',preset:0,quick:true,order:'updated_at:down',
  density:'comfortable',motion:'system',showTools:true,protectExports:false,profileReview:true,fileCheck:true
});
const startChoices=['overview','profiles','devices','browsers','team','account','activity','settings'];
let workspacePrefs={...workspaceDefaults},preferencesRevision=0,preferencesOffline=false;
const profileOrders=[['updated_at:down','Last modified'],['updated_at:up','Least recently modified'],['created_at:down','Newest first'],['created_at:up','Oldest first'],['name:up','Name A–Z'],['name:down','Name Z–A']];
function applyWorkspacePreferences(record){
  const settings=record?.settings;
  if(!settings||!Number.isInteger(record.revision)||!startChoices.includes(settings.start)||
     !profileOrders.some(([key])=>key===settings.order)||!Number.isInteger(settings.preset)||!quickDevices[settings.preset]||
     !['comfortable','compact'].includes(settings.density)||!['system','reduced'].includes(settings.motion)||
     Object.keys(workspaceDefaults).some(k=>typeof settings[k]!==typeof workspaceDefaults[k]))throw Error('Unable to read workspace settings.');
  preferencesRevision=record.revision;
  preferencesOffline=false;
  workspacePrefs={...settings};
  const [sort,direction]=settings.order.split(':');
  Object.assign(profileTableState,{sort,descending:direction==='down',quick:settings.quick,preset:settings.preset});
}
async function readWorkspacePreferences(){
  try{applyWorkspacePreferences(await api('/api/account/preferences'));}
  catch(e){
    if(e.status===401)throw e;
    // Never downgrade export privacy when settings are temporarily unavailable.
    preferencesOffline=true;
    workspacePrefs={...workspaceDefaults,protectExports:true,profileReview:false,fileCheck:false};
  }
}
async function signInTarget(next){
  if(dashboardRoutes.includes(next))return next;
  try{
    const {settings}=await api('/api/account/preferences');
    if(startChoices.includes(settings?.start))return route(settings.start);
  }catch{/* Sign-in must remain available while the preferences service is down. */}
  return route('overview');
}
function csvRowsForSettings(rows){
  return workspacePrefs.protectExports?rows.map(p=>({...p,homepage:'',notes:''})):rows;
}
function settingSelect(name,label,choices){
  const items=choices.map(([value,text])=>`<option value="${esc(value)}" ${String(value)===String(workspacePrefs[name])?'selected':''}>${esc(text)}</option>`).join('');
  return `<label class="ws-choice">${esc(label)}<select class="field" name="${name}">${items}</select></label>`;
}
function settingToggle(name,label,detail){
  return `<label class="ws-toggle"><span><strong>${esc(label)}</strong><small>${esc(detail)}</small></span>
    <input type="checkbox" name="${name}" ${workspacePrefs[name]?'checked':''}></label>`;
}
function toolsOverview(){
  if(!workspacePrefs.showTools)return '';
  return `<section class="ws-tools" aria-label="Workspace shortcuts"><span>Quick tools</span>
    ${typeof profileTools!=='undefined'&&profileTools?'<a href="/dashboard/profiles#presets">'+svg('profiles')+'My presets</a>':''}
    <a href="/dashboard/settings#ws-addons">${svg('settings')}Add-ons</a>
    ${workspacePrefs.fileCheck?'<a href="/dashboard/settings#ws-verify">'+svg('download')+'Check download</a>':''}
    <a href="/dashboard/activity">${svg('activity')}Recent activity</a></section>`;
}
function reviewProfiles(rows){
  const names=new Map();
  for(const p of rows){
    const key=p.name.trim().normalize('NFC').toLowerCase();
    names.set(key,(names.get(key)||0)+1);
  }
  const results=[];
  for(const p of rows){
    const reasons=[];
    if(names.get(p.name.trim().normalize('NFC').toLowerCase())>1)reasons.push('Repeated name');
    if(!browserSource(p.browser,p.os))reasons.push('Review platform and browser');
    if(!p.homepage)reasons.push('Uses default start page');
    else if(!safeHome(p.homepage))reasons.push('Review web address');
    if(reasons.length)results.push({id:p.id,name:p.name,reasons});
  }
  return results;
}
function reviewPanel(){
  if(!workspacePrefs.profileReview||!profiles.length||archiveMode)return '';
  const items=reviewProfiles(profiles);
  return `<details class="ws-review"><summary>${svg('profiles')} Profile review <span>${items.length?items.length+' to review':'No suggestions'}</span></summary>
    <p>Checks saved names, browser choices and homepages. No website is contacted. Leave the homepage empty to use the connection and device page.</p>
    ${items.map(p=>`<div><span><strong>${esc(p.name)}</strong><small>${esc(p.reasons.join(' · '))}</small></span>
       <button type="button" class="btn ghost" data-op="edit" data-id="${Number(p.id)}" aria-label="Review ${esc(p.name)}">Edit</button></div>`).join('')}
    </details>`;
}
function settingsPage(){
  if(preferencesOffline)return `<div class="card ws-offline"><h2>Settings unavailable</h2><p>Your saved choices could not be loaded. Notes and homepages are hidden from profile exports until settings are available.</p><a class="btn" href="/dashboard/settings">Try again</a></div>`;
  const version=preferencesRevision?'Revision '+preferencesRevision:'Defaults';
  const hasCatalog=typeof addonCenter==='function'&&typeof profileTools!=='undefined'&&profileTools;
  return `<nav class="ws-jump" aria-label="Settings sections">
    <a href="#ws-start">${svg('profiles')}Startup</a>
    <a href="#ws-display">${svg('overview')}Workspace</a>
    <a href="#ws-addons">${svg('settings')}Built-in tools</a>
    ${hasCatalog?'<a href="#tool-catalog">'+svg('plus')+'Optional tools</a>':''}
    <a href="#ws-verify" ${workspacePrefs.fileCheck?'':'hidden'}>${svg('download')}Check download</a>
    <a href="#ws-guide">${svg('devices')}Finish setup</a>
  </nav>
  <div class="ws-intro"><span>Save your choices here, then refresh the workspace on your other devices.</span><span id="prefs-version">${version}</span></div>
  <form id="workspace-preferences" autocomplete="off">
    <div class="ws-grid">
      <section class="card ws-card" aria-labelledby="ws-start"><h2 id="ws-start" tabindex="-1">${svg('profiles')} Profiles &amp; startup</h2>
        ${settingSelect('start','After sign-in',startChoices.map(id=>[id,sections[id]]))}
        ${settingSelect('preset','Quick device preset',quickDevices.map(([label,,,browser],i)=>[i,label+' · '+browser]))}
        ${settingSelect('order','Profile order',profileOrders)}
        ${settingToggle('quick','Use Quick by default','Start new profiles with your selected preset. Existing profiles stay unchanged.')}
      </section>
      <section class="card ws-card" aria-labelledby="ws-display"><h2 id="ws-display" tabindex="-1">${svg('overview')} Workspace</h2>
        ${settingSelect('density','Layout density',[['comfortable','Comfortable'],['compact','Compact']])}
        ${settingSelect('motion','Motion',[['system','Follow device settings'],['reduced','Reduce motion']])}
        ${settingToggle('showTools','Overview shortcuts','Show quick links to tools and recent activity on your dashboard.')}
        ${settingToggle('protectExports','Private profile exports','Leave notes and homepage fields blank in new profile CSV files. Names and device choices remain visible.')}
      </section>
    </div>
    <section id="ws-addons" class="card ws-card"><h2>${svg('plus')} Built-in add-ons</h2>
      <p>Choose which tools appear in your workspace. Changes take effect when you save.</p>
      <div class="ws-grid">
        ${settingToggle('profileReview','Profile review','Find repeated names, default start pages and incompatible browser choices above your saved profiles.')}
        ${settingToggle('fileCheck','Download checker','Compare an installer to the release checksum here. The file stays on this device.')}
      </div>
    </section>
    <div class="ws-save"><div id="prefs-feedback" role="status" aria-live="polite"></div><div class="ws-actions">
      <button class="btn ghost" type="button" id="prefs-defaults">Restore defaults</button>
      <button class="btn ghost" type="button" id="prefs-revert" disabled>Revert</button>
      <button class="btn" type="submit" id="prefs-save" disabled>Save settings</button></div></div>
  </form>
  ${typeof addonCenter==='function'?addonCenter():''}
  <section id="ws-verify" class="card ws-card" ${workspacePrefs.fileCheck?'':'hidden'}>
    <h2>${svg('download')} Check a download</h2>
    <p>Select the Windows EXE or Android APK. A match confirms the file is identical to this release. The Windows preview is unsigned.</p>
    <div class="ws-actions"><label class="ws-file">Select a download<input id="ws-input" type="file" accept=".apk,.exe"></label><a href="/downloads" class="btn ghost">Downloads</a></div>
    <output id="ws-digest" aria-live="polite"></output>
  </section>
  <section id="ws-guide" class="card ws-card ws-guide"><h2>${svg('devices')} Finish setup</h2>
    <p>${desktopPortal()?'Use Settings in the Windows sidebar for reading size, private browsing and profile closure on this PC.':'In the Windows app, use the Settings sidebar for reading size and private browsing on that PC.'}</p>
    <div class="ws-tools"><a href="/dashboard/profiles">${svg('profiles')}Manage profiles</a><a href="/dashboard/devices">${svg('devices')}Review devices</a><a href="/dashboard/browsers">${svg('browsers')}Set up browsers</a><a href="/dashboard/account">${svg('account')}Manage sign-in</a></div>
  </section>`;
}

async function checkReleaseFile(file,release){
  if(!release?.files?.length)throw Error('The current release list is unavailable. Try again later.');
  const candidates=release.files.filter(item=>item.bytes===file.size&&file.size>0&&file.size<=5*1024*1024);
  if(!candidates.length)return null;
  if(!globalThis.crypto?.subtle)throw Error('Checksum verification requires a secure browser connection.');
  const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
  const hex=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
  return candidates.find(item=>item.sha256===hex)||null;
}
function bindDownloadCheck(){
  const input=document.getElementById('ws-input'),output=document.getElementById('ws-digest');
  let request=0;
  input.onchange=async()=>{
    const file=input.files?.[0],id=++request;
    output.removeAttribute('data-result');
    output.textContent=file?'Comparing this file to the release…':'';
    if(!file||!workspacePrefs.fileCheck)return;
    try{
      const match=await checkReleaseFile(file,await api('/api/releases'));
      if(id!==request||!input.isConnected)return;
      output.dataset.result=match?'success':'warning';
      output.textContent=match?'Match confirmed · '+match.file:'No match for the current release. Do not run this copy. Check the latest download.';
    }catch(e){
      if(id!==request||!input.isConnected)return;
      output.dataset.result='warning';output.textContent=e.status?e.message:'Verification unavailable. Check your connection and select the file again.';
    }
  };
}
function bindWorkspaceSettings(){
  const form=document.getElementById('workspace-preferences');
  if(!form)return;
  const save=form.querySelector('#prefs-save'),back=form.querySelector('#prefs-revert'),defaults=form.querySelector('#prefs-defaults');
  const feedback=document.getElementById('prefs-feedback');
  const fields=Object.keys(workspaceDefaults);
  const extract=()=>Object.fromEntries(fields.map(key=>{
    const el=form.elements.namedItem(key);
    return [key,el.type==='checkbox'?el.checked:key==='preset'?Number(el.value):el.value];
  }));
  const fill=data=>{
    for(const key of fields){
      const el=form.elements.namedItem(key);
      if(el.type==='checkbox')el.checked=data[key];else el.value=String(data[key]);
    }
  };
  let locked=false,conflict=false;
  const changed=()=>{
    const candidate=extract();
    return fields.some(key=>candidate[key]!==workspacePrefs[key]);
  };
  const refresh=(message,issue=false)=>{
    const dirty=changed();
    save.disabled=locked||conflict||!dirty;
    back.disabled=locked||!dirty;defaults.disabled=locked;
    feedback.textContent=message??(dirty?'Unsaved changes':'');
    feedback.dataset.result=issue?'warning':'success';
    if(conflict){
      const link=document.createElement('a');
      link.href='/dashboard/settings';link.textContent='Reload latest settings';
      feedback.append(' ',link);
    }
  };
  form.onchange=()=>refresh();
  defaults.onclick=()=>{fill(workspaceDefaults);refresh(changed()?'Defaults previewed. Save to apply.':'Already using defaults.');};
  back.onclick=()=>{fill(workspacePrefs);refresh('Changes discarded.');};
  form.onsubmit=async event=>{
    event.preventDefault();
    if(pending||locked||conflict||!changed())return;
    const settings=extract();
    locked=pending=true;
    for(const key of fields)form.elements.namedItem(key).disabled=true;
    refresh('Saving…');
    try{
      const result=await api('/api/account/preferences',{method:'PUT',body:{revision:preferencesRevision,settings}});
      if(!me||!form.isConnected)return;
      applyWorkspacePreferences(result);
      fill(workspacePrefs);
      const shell=root.querySelector('.shell');
      shell.dataset.density=workspacePrefs.density;shell.dataset.motion=workspacePrefs.motion;
      document.getElementById('prefs-version').textContent='Revision '+preferencesRevision;
      document.getElementById('ws-verify').hidden=!workspacePrefs.fileCheck;
      root.querySelector('.ws-jump a[href="#ws-verify"]').hidden=!workspacePrefs.fileCheck;
      if(!workspacePrefs.fileCheck){
        const input=document.getElementById('ws-input');
        input.value='';input.onchange();
      }
      refresh('Settings saved.');
    }catch(e){
      if(!me){flash(e.message,true);return;}
      conflict=e.status===409;refresh(e.message,true);
    }finally{
      locked=pending=false;
      for(const key of fields)form.elements.namedItem(key).disabled=false;
      back.disabled=!changed();save.disabled=conflict||!changed();defaults.disabled=false;
    }
  };
  bindDownloadCheck();
  const destination=Array.from(root.querySelectorAll('.ws-jump a')).find(a=>a.hash===location.hash);
  if(destination)document.getElementById(destination.hidden?'ws-addons':destination.hash.slice(1))?.scrollIntoView();
}
