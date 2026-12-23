// Shared by the overview and the profile manager. Checkboxes are a transient
// selection for actions. Select sets the session assignment. Pins are saved separately.
const profileSelectionLimit=200,profilePageSize=50,archiveSelectionLimit=20;
const profileTableState={quick:true,preset:0,os:'',browser:'',tag:'',sort:'updated_at',descending:true,page:0,checked:new Set(),confirm:false};

function clearProfileView(){
  archiveMode=false;
  onlyPinned=false;profileTools=null;profileTableState.preset=0;
  queryText=deviceFilter=confirmAction=profileTableState.os=profileTableState.browser=profileTableState.tag='';
  profileTableState.checked.clear();
  profileTableState.confirm=false;profileTableState.page=0;
}
// Read tags from notes without rewriting them. A URL fragment is not a tag.
function profileTags(notes){
  const tags=new Map();
  for(const [,label] of String(notes??'').matchAll(/(?:^|\s)#([\p{L}\p{N}][\p{L}\p{M}\p{N}_-]{0,47})(?![\p{L}\p{M}\p{N}_-])/gu)){
    const key=label.toLowerCase().normalize('NFC');
    if(!tags.has(key))tags.set(key,label);
  }
  return tags;
}
function profileTagOptions(){
  const tags=new Map();
  for(const row of archiveMode?archived:profiles){
    for(const [key,label] of profileTags(row.notes))if(!tags.has(key))tags.set(key,label);
  }
  if(!tags.has(profileTableState.tag))profileTableState.tag='';
  return [...tags].sort(([a],[b])=>a.localeCompare(b)).map(([key,label])=>
    `<option value="${esc(key)}" ${profileTableState.tag===key?'selected':''}>#${esc(label)}</option>`).join('');
}
function profileChips(notes){
  const tags=profileTags(notes);
  if(!tags.size)return '';
  return `<div class="pt-tags">${[...tags].slice(0,4).map(([key,label])=>
    `<button type="button" class="pt-tag-chip" data-pt-tag="${esc(key)}" aria-label="Filter by #${esc(label)}" aria-pressed="${profileTableState.tag===key}">#${esc(label)}</button>`).join('')}${tags.size>4?`<small>+${tags.size-4} in notes</small>`:''}</div>`;
}
function profileExportRows(list){
  const checked=profileTableState.checked;
  return checked.size?list.filter(row=>checked.has(Number(row.id))):list;
}
function profileTagTools(count){
  if(!count||archiveMode||profileTableState.confirm)return '';
  if(count>profileSelectionLimit)return '<div class="pt-tag-tools">Select up to 200 profiles to change tags.</div>';
  return `<div class="pt-tag-tools" role="group" aria-label="Tag selected profiles">
    <label for="pt-bulk-tag">Tag</label>
    <input type="text" id="pt-bulk-tag" autocomplete="off" spellcheck="false" placeholder="#client" aria-describedby="pt-tag-hint pt-tag-error">
    <button type="button" data-pt-tag-action="add">Add tag</button>
    <button type="button" data-pt-tag-action="remove">Remove tag</button>
    <small id="pt-tag-hint">Review changes to the selected profiles’ notes before saving.</small>
    <div id="pt-tag-error" role="alert"></div>
  </div>`;
}
function bulkTagLabel(input){
  const tag=input.trim().replace(/^#/,'');
  return /^[\p{L}\p{N}][\p{L}\p{M}\p{N}_-]{0,47}$/u.test(tag)?tag:'';
}
function profileReviewList(rows){
  return `<ol class="pt-review-list" tabindex="0" aria-label="Profiles in this action">${rows.map(p=>
    `<li><strong>${profileID(Number(p.id))}</strong> ${esc(p.name)}</li>`).join('')}</ol>`;
}
// The review and its approval are discarded when the rows or filters change.
function reviewProfileAction(panel,action,rows,text,apply){
  const review=panel.querySelector('#pt-review');
  const key=action==='export'?'export':'tag';
  const trigger=panel.querySelector(key==='export'?'#pt-export':'#pt-bulk-tag');
  const keys=rows.map(p=>Number(p.id)).join(',');
  review.innerHTML=`<strong id="pt-review-title">${esc(text)}</strong>
    ${profileReviewList(rows)}
    <div><button type="button" id="pt-${key}-cancel">Cancel</button>
    <button type="button" id="pt-${key}-apply">${key==='export'?'Download CSV':action==='add'?'Confirm add':'Confirm removal'}</button></div>`;
  review.hidden=false;
  const cancel=review.querySelector('#pt-'+key+'-cancel');
  const approval=review.querySelector('#pt-'+key+'-apply');
  const close=()=>{review.hidden=true;review.replaceChildren();};
  cancel.onclick=()=>{close();trigger.focus();};
  review.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();cancel.click();}};
  approval.onclick=()=>{
    if(pending||!approval.isConnected)return;
    close();
    const current=profileExportRows(matchingProfiles());
    if(current.map(p=>Number(p.id)).join(',')!==keys){
      failure(Error('Selection changed. Review your profiles and try again.'));return;
    }
    trigger.focus({preventScroll:true});apply(current);
  };
  cancel.focus();
}
function updateProfileTags(panel,action){
  const state=profileTableState;
  if(pending||archiveMode||state.confirm||!state.checked.size||state.checked.size>profileSelectionLimit||!['add','remove'].includes(action))return;
  const input=panel.querySelector('#pt-bulk-tag'),issue=panel.querySelector('#pt-tag-error');
  const tag=bulkTagLabel(input.value);
  if(!tag){
    issue.textContent='Use one tag of up to 48 characters. Start with a letter or number. Hyphens and underscores are allowed.';
    input.focus();return;
  }
  if(document.querySelector('#editor form')){
    issue.textContent='Finish or cancel the open profile editor before changing tags.';return;
  }
  const rows=profileExportRows(matchingProfiles());
  if(rows.length!==state.checked.size){
    issue.textContent='The selection changed. Select the profiles again.';return;
  }
  issue.textContent='';
  const text=(action==='add'?'Add #'+tag+' to ':'Remove #'+tag+' from ')+rows.length+' selected profile'+(rows.length===1?'':'s')+'?';
  reviewProfileAction(panel,action,rows,text,current=>{
    if(archiveMode||state.checked.size!==current.length||bulkTagLabel(input.value)!==tag||document.querySelector('#editor form')){
      issue.textContent='Check your selection and tag, then finish any edits before confirming.';return;
    }
    void saveProfileTags(panel,issue,current.map(p=>Number(p.id)),action,tag);
  });
}
async function saveProfileTags(panel,issue,ids,action,tag){
  const state=profileTableState;
  const buttons=panel.querySelectorAll('[data-pt-tag-action]');
  pending=true;panel.inert=true;issue.textContent='';
  buttons.forEach(button=>button.disabled=true);
  try{
    const result=await api('/api/profiles/tags',{method:'POST',body:{ids,action,tag}});
    state.checked.clear();state.tag='';
    const actionText=action==='add'?'added to':'removed from';
    const summary=result.changed?actionText+' '+result.changed+' profile'+(result.changed===1?'':'s')+'.':
      'already '+(action==='add'?'present on':'absent from')+' all selected profiles.';
    await loadView('Tag #'+tag+' '+summary);
  }catch(ex){
    if(!me)return failure(ex);
    issue.textContent=ex.message;
  }finally{
    pending=false;panel.inert=false;
    buttons.forEach(button=>button.disabled=false);
  }
}

function quickProfilePreset(){
  return profileTableState.quick?profileTableState.preset:null;
}
function matchingProfiles(){
  const state=profileTableState;
  const query=queryText.trim().toLowerCase();
  const matches=(archiveMode?archived:profiles).filter(p=>
    (archiveMode||!onlyPinned||pinned(p.id))&&(!state.os||p.os===state.os)&&(!deviceFilter||p.device_type===deviceFilter)&&
    (!state.browser||p.browser===state.browser)&&(!state.tag||profileTags(p.notes).has(state.tag))&&
    (!query||[profileID(p.id),p.name,p.homepage,p.notes,p.os,p.browser,p.device_type]
      .some(t=>String(t||'').toLowerCase().includes(query))));
  const field=state.sort;
  const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
  const value=p=>field==='name'?String(p.name||''):Date.parse(p[field])||0;
  return matches.sort((a,b)=>{
    if(!archiveMode&&pinned(a.id)!==pinned(b.id))return pinned(a.id)?-1:1;
    const diff=field==='name'?collator.compare(value(a),value(b)):value(a)-value(b);
    return (diff||Number(a.id)-Number(b.id))*(state.descending?-1:1);
  });
}
function profileDate(value){
  const date=new Date(value);
  if(!value||!Number.isFinite(date.valueOf()))return '—';
  return `<time datetime="${date.toISOString()}" title="${esc(localTime(value))}">${esc(date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}))}</time>`;
}
function profileActionIcon(name){
  const shapes={
    edit:'M4 16 16 4l4 4L8 20H4Zm10-10 4 4',
    trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
    archive:'M3 4h18v4H3z M5 8v12h14V8 M10 12h4',
    setup:'M6 4v16 M18 4v16 M3 8h6 M15 16h6 M12 4v16 M9 13h6',
    select:'M4 4h16v13H4zM8 21h8M12 17v4M8 10l3 3 5-6',
    pin:'M9 4h8l-1 7 3 3v1H7v-1l3-3-1-7ZM13 15v6',
    import:'M5 3h10l4 4v14H5zM12 9v8M9 14l3 3 3-3',
    undo:'M4 4v6h6 M4 10a8 8 0 1 1 1 7'
  };
  return `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="${shapes[name]}"/></svg>`;
}
const archiveNotice='Archiving clears device assignments and removes profiles from shared projects. Empty projects and their notes are deleted. Restoring a profile does not restore sharing.';
function profileRowActions(p,selected){
  const id=Number(p.id);
  if(archiveMode)return button('restore',profileActionIcon('undo')+' Restore',id,'pt-restore')+
    (p.deleteToken?`<button type="button" class="btn pt-delete" data-op="delete" data-id="${id}" aria-label="Delete ${esc(p.name)} permanently">${profileActionIcon('trash')} Delete</button>`:'');
  if(confirmAction==='archive:'+id)return confirmButton('archive',id,'Archive','Move to archive? '+archiveNotice);
  const pin=selected?'Deselect':'Select';
  const action=(op,label,shape)=>`<button type="button" class="pt-action" data-op="${op}" data-id="${id}" title="${label}" aria-label="${label} ${esc(p.name)}" ${op==='select'?`aria-pressed="${selected}"`:''}>${profileActionIcon(shape)}<span>${label}</span></button>`;
  return pinAction(p)+action('select',pin,'select')+action('edit','Edit','edit')+
    `<a class="pt-action" href="/dashboard/browsers?profile=${id}" aria-label="Browser setup for ${esc(p.name)}" title="Browser and device setup">${profileActionIcon('setup')}<span>Setup</span></a>`+
    action('archive','Archive','archive');
}
function deleteProfileNotice(p){
  const label=profileID(Number(p.id));
  return `<td class="pt-delete-cell" colspan="5"><form class="pt-delete-form" aria-labelledby="delete-title">
    <div><h3 id="delete-title">Permanently delete ${esc(p.name)}?</h3>
    <p id="delete-warning">This removes ${label}, its notes, assignments and saved IP from your account. You can’t undo this. Activity records and local browser files remain.</p></div>
    <div><label for="delete-id">Type <strong>${label}</strong> to confirm</label>
    <input id="delete-id" aria-describedby="delete-warning delete-error" required maxlength="24" autocomplete="off" spellcheck="false" autocapitalize="characters" placeholder="Profile ID">
    <div id="delete-error" role="alert"></div>
    <div class="pt-delete-actions"><button type="button" class="btn" data-keep>Cancel</button>
      <button type="submit" class="btn danger" disabled>Delete permanently</button></div></div>
  </form></td>`;
}
function requestProfileDeletion(btn,id){
  const item=archived.find(p=>Number(p.id)===id);
  if(!archiveMode||!item?.deleteToken||pending||!btn.closest('.pt-table'))return;
  // Rebuilding the rows also dismisses any earlier confirmation without submitting it.
  profileTableState.checked.clear();profileTableState.confirm=false;
  refreshRows();
  const panel=document.getElementById('profile-table-panel');
  const action=()=>panel.querySelector('[data-op="delete"][data-id="'+id+'"]');
  const row=action()?.closest('tr');
  if(!row)return;
  row.innerHTML=deleteProfileNotice(item);
  const form=row.querySelector('form'),input=form.querySelector('#delete-id');
  const submit=form.querySelector('[type=submit]'),cancel=form.querySelector('[data-keep]');
  const feedback=form.querySelector('#delete-error');
  const matches=()=>input.value.trim().toUpperCase()===profileID(id);
  cancel.onclick=()=>{if(!pending){refreshRows();action()?.focus();}};
  input.oninput=()=>{submit.disabled=!matches();feedback.textContent='';};
  form.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();cancel.click();}};
  form.onsubmit=async event=>{
    event.preventDefault();
    if(pending||!archiveMode||!matches()||!form.isConnected||!archived.includes(item))return;
    pending=true;panel.inert=true;submit.disabled=true;
    try{
      await api('/api/profiles/'+id+'/delete',{method:'POST',body:{confirmId:id,deleteToken:item.deleteToken}});
      archived=archived.filter(p=>Number(p.id)!==id);
      await loadView('Profile '+profileID(id)+' permanently deleted.');
      root.querySelector('[data-op="archive-mode"]')?.focus({preventScroll:true});
    }catch(e){
      if(!me)return flash(e.message,true);
      feedback.textContent=e.message+' Refresh Archived to check the current profile before trying again.';
      input.value='';
    }finally{pending=false;panel.inert=false;}
  };
  input.focus();
}
// Saved preferences do not imply that a runtime is installed.
function profileLaunchTarget(p){
  if(archiveMode)return 'Archived';
  if(!profileHome(p.homepage))return 'Edit homepage';
  if(!desktopPortal())return 'Current browser';
  const selected=preferEmbedded()?'':selectedBrowser(p);
  return selected?selected+' in separate window':'Edge WebView2 in app';
}
function profileLaunchPanel(){
  if(archiveMode)return '';
  const desktop=desktopPortal(),native=nativeLauncher();
  const title=desktop?'Browser workspace':'Choose your browser workspace';
  const hint=native?'Choose a launch mode, then press Play on a saved profile.':desktop?
    'Play opens a separate local profile in the built-in Edge WebView2 runtime.':
    'Manage profiles here, then start an isolated browser in the installed application. Web Play opens the saved homepage in this browser.';
  return '<section class="pt-launch-panel" aria-labelledby="pt-launch-title"><div><p class="pt-launch-kicker">Profile launcher</p><h3 id="pt-launch-title">'+title+'</h3><p>'+hint+'</p></div>'+
    '<div class="pt-launch-links"><a href="/dashboard/browsers">Browser setup</a>'+
    (desktop?'':'<a href="/downloads">Windows &amp; Android downloads</a>')+'</div></section>';
}
function profileRecord(p){
  const id=Number(p.id);
  const selected=!archiveMode&&sessionHere()?.profileId===id;
  const href=profileHome(p.homepage),openLabel=p.homepage?'Open homepage':'Open start page';
  const launch=!archiveMode&&desktopPortal()?desktopProfileButton(p,true,preferEmbedded()):!archiveMode&&href?
    `<a class="pt-play" href="${esc(href)}" rel="noopener noreferrer" data-profile-home aria-label="${openLabel} for ${esc(p.name)}" title="${openLabel} in this window"><svg viewBox="0 0 20 20" width="19" height="19" fill="currentColor" aria-hidden="true"><path d="M5 3.5a1 1 0 0 1 1.5-.86l10.5 6.5a1 1 0 0 1 0 1.72l-10.5 6.5a1 1 0 0 1-1.5-.86Z"/></svg></a>`:
    `<span class="pt-device" title="${archiveMode?'Archived profile':'Edit this invalid homepage to launch'}">${svg(deviceTypes.includes(p.device_type)?p.device_type:'computer')}</span>`;
  return `<tr class="${selected?'pt-pinned':''}">
    <td class="pt-mark"><input type="checkbox" value="${id}" data-pt-pick aria-label="Include ${esc(p.name)} in bulk actions" ${profileTableState.checked.has(id)?'checked':profileTableState.checked.size>=profileSelectionLimit?'disabled':''}></td>
    <td class="pt-name"><div>${launch}<div><strong>${esc(p.name)}</strong>${selected?'<span class="pt-current">Selected here</span>':''}
      <div class="pt-meta"><span>${profileID(id)}</span>${href==='/start'?' · Connection &amp; device':href?' · '+esc(new URL(href).host):''}</div>
      ${!archiveMode?`<a class="pt-check-link" aria-label="Check connection for ${esc(p.name)}" href="/dashboard/devices?profiles=${id}#network">Check IP</a>`:''}
      ${!archiveMode?'<div class="pt-launch-target"><span>Play:</span> '+esc(profileLaunchTarget(p))+'</div>':''}
      ${profileChips(p.notes)} 
      ${p.notes?`<details class="pt-notes"><summary>Notes</summary><p>${esc(p.notes)}</p></details>`:''}</div></div></td>
    <td class="pt-config"><div>${svg(deviceTypes.includes(p.device_type)?p.device_type:'computer')}<div><strong>${esc(p.browser||'Unspecified browser')}</strong><div class="pt-meta">${esc([prettyOS(p.os),p.device_type].filter(Boolean).join(' · '))}</div></div></div></td>
    <td class="pt-dates"><div><span>Created</span>${profileDate(p.created_at)}</div><div><span>Modified</span>${profileDate(p.updated_at)}</div></td>
    <td class="pt-action-cell"><div class="pt-actions">${profileRowActions(p,selected)}</div></td>
  </tr>`;
}
function emptyProfileList(state){
  const filtered=queryText.trim()||deviceFilter||state.os||state.browser||state.tag||(!archiveMode&&onlyPinned);
  const title=filtered?'No matching profiles':archiveMode?'No archived profiles':'No profiles yet';
  const help=filtered?'Clear the filters or try a different search.':archiveMode?
    'Archive a profile to restore or permanently delete it here.':'Choose New profile or create several with Multiple.';
  return `<div class="pt-blank">
    <svg class="pt-blank-art" viewBox="0 0 212 116" fill="none" aria-hidden="true">
      <ellipse cx="106" cy="106" rx="93" ry="7" fill="#edf0fd"/>
      <path fill="#dee5ff" d="M88 87h36v14H88zM67 100h78v5H67z"/>
      <rect x="32" y="8" width="147" height="85" rx="8" fill="#34438c"/>
      <rect x="37" y="13" width="137" height="74" rx="4" fill="#e8eeff"/>
      <path d="M110 23 134 32v19q0 16-24 26-24-10-24-26V32Z" fill="#6261db"/>
      <path d="m99 49 8 8 15-17" stroke="white" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/>
      <g fill="white" stroke="#cfdbfb"><rect x="9" y="26" width="62" height="20" rx="5"/><rect x="9" y="51" width="62" height="20" rx="5"/></g>
      <g fill="#4c58c9"><circle cx="20" cy="36" r="5"/><circle cx="20" cy="61" r="5"/></g>
      <path d="M32 36h29M32 61h23" stroke="#b8c4ef" stroke-width="4" stroke-linecap="round"/>
      <rect x="153" y="41" width="37" height="66" rx="7" fill="#25346d"/>
      <rect x="156" y="45" width="31" height="58" rx="5" fill="#45bfad"/>
      <path d="M167 49h9m-10 49h11" stroke="#25346d" stroke-width="2" stroke-linecap="round"/>
      <circle cx="171.5" cy="73" r="11" fill="white"/><path d="m169 68 8 5-8 5Z" fill="#138573"/>
    </svg>
    <strong>${title}</strong><span>${help}</span></div>`;
}
function pageOfProfiles(list){
  const state=profileTableState;
  const pages=Math.max(1,Math.ceil(list.length/profilePageSize));
  state.page=Math.min(Math.max(0,state.page),pages-1);
  const start=state.page*profilePageSize;
  return {rows:list.slice(start,start+profilePageSize),pages,start};
}
function chooseFilteredProfiles(list){
  const state=profileTableState;
  state.confirm=false;state.checked.clear();
  for(const p of list.slice(0,profileSelectionLimit))state.checked.add(Number(p.id));
}
function profileBulkPanel(list){
  const state=profileTableState;
  const count=state.checked.size,chosen=count||list.length;
  const {rows,pages,start}=pageOfProfiles(list);
  const pageSelected=rows.every(p=>state.checked.has(Number(p.id)));
  const pageOverflow=count+rows.filter(p=>!state.checked.has(Number(p.id))).length>profileSelectionLimit;
  const verb=archiveMode?'Restore':'Archive';
  const scope=count?count+' selected':list.length+' shown';
  const csvHint=chosen>profileSelectionLimit?'Select or filter to 200 profiles or fewer to export.':
    typeof workspacePrefs!=='undefined'&&workspacePrefs.protectExports?'Notes and homepages will be blank.':'CSV includes notes and homepages.';
  const selection=`<div class="pt-select-bar">
    <span>${count} / ${profileSelectionLimit} selected · ${list.length} matching</span>
    <button type="button" id="pt-select-filtered" data-pt-bulk="filtered">${list.length>profileSelectionLimit?'Select first 200':'Select filtered'}</button>
    ${pages>1?`<button type="button" data-pt-bulk="page" ${pageOverflow?'disabled':''}>${pageSelected?'Clear page':'Select page'}</button>`:''}
    ${count?'<button type="button" data-pt-bulk="clear">Clear selection</button>':''}
    ${count>archiveSelectionLimit?`<small>${verb} up to 20 at a time.</small>`:''}
  </div>`;
  const pagination=pages>1?`<nav class="pt-pages" aria-label="Profile pages">
    <button type="button" id="pt-prev" data-pt-bulk="prev" ${state.page?'':'disabled'}>Previous</button>
    <span role="status">${start+1}–${start+rows.length} of ${list.length} · Page ${state.page+1} of ${pages}</span>
    <button type="button" id="pt-next" data-pt-bulk="next" ${state.page+1<pages?'':'disabled'}>Next</button>
  </nav>`:'';
  return (list.length&&!state.confirm?selection:'')+`<div class="pt-batch" role="group" aria-label="Bulk actions">
    <span id="pt-export-scope" role="status" aria-atomic="true">${state.confirm?verb+' '+count+' selected profile'+(count===1?'':'s')+'?':scope}</span>
    ${state.confirm?'':`<small id="pt-export-hint">${csvHint}</small>
    <button type="button" id="pt-export" data-pt-bulk="export" aria-describedby="pt-export-scope pt-export-hint" ${chosen&&chosen<=profileSelectionLimit?'':'disabled'}>Export CSV</button>`}
    ${!archiveMode&&!state.confirm&&count>0&&count<=profileSelectionLimit?`<a class="pt-network" href="/dashboard/devices?profiles=${[...state.checked].join(',')}#network">IP check</a>`:''}
    ${count&&count<=archiveSelectionLimit?`<button type="button" data-pt-bulk="${state.confirm?'apply':'ask'}">${state.confirm?'Confirm':verb+' selected'}</button>`:''}
    ${state.confirm?'<button type="button" data-pt-bulk="clear">Cancel</button>':''}</div>`+
    (state.confirm&&!archiveMode?'<p class="pt-archive-note" role="alert">'+archiveNotice+'</p>':'')+
    (state.confirm?profileReviewList(profileExportRows(list)):profileTagTools(count))+
    '<section id="pt-review" aria-labelledby="pt-review-title" hidden></section>'+pagination;
}
function profileRows(){
  const list=matchingProfiles();
  const state=profileTableState;
  const ids=new Set(list.map(p=>Number(p.id)));
  for(const id of state.checked)if(!ids.has(id))state.checked.delete(id);
  const count=state.checked.size;
  const batch='<div id="pt-bulk-panel">'+profileBulkPanel(list)+'</div>';
  if(!list.length)return batch+emptyProfileList(state);
  return batch+(archiveMode?'<p class="pt-archive-note">Restore profiles to use them again. Permanent deletion requires the profile ID and applies to one profile at a time.</p>':'')+`<table class="pt-table" aria-label="${archiveMode?'Archived':'Saved'} profiles">
    <thead><tr><th class="pt-mark" scope="col"><input type="checkbox" aria-label="${list.length>profileSelectionLimit?'Select first 200 filtered profiles':'Select all filtered profiles'}" data-pt-all ${count===Math.min(list.length,profileSelectionLimit)?'checked':''}></th>
    <th scope="col">Name <span class="pt-count">${list.length}</span></th><th scope="col">Browser &amp; device</th><th scope="col">Dates</th><th scope="col">Actions</th></tr></thead>
    <tbody>${pageOfProfiles(list).rows.map(profileRecord).join('')}</tbody></table>`+
    (list.length>profilePageSize?'<div class="pt-pages pt-pages-bottom"><button type="button" data-pt-bulk="tools">Selection and page controls</button></div>':'');
}
function profileList(){
  const state=profileTableState;
  if(!confirmAction){state.os=state.browser=state.tag='';state.page=0;}
  state.checked.clear();state.confirm=false;
  const sortChoices=[['updated_at:down','Last modified'],['updated_at:up','Least recently modified'],['created_at:down','Newest first'],['created_at:up','Oldest first'],['name:up','Name A–Z'],['name:down','Name Z–A']];
  const sort=state.sort+':'+(state.descending?'down':'up');
  return `<div class="section pt-title"><h2>${archiveMode?'Archived':'Saved'} profiles</h2></div>${typeof reviewPanel==='function'?reviewPanel():''}<div id="editor"></div>
    <div class="pt-panel" id="profile-table-panel">
    ${profileLaunchPanel()}
    ${nativeLauncher()&&!archiveMode?`<div class="smp-destination"><label for="open-mode">Open profiles in</label>
      <select class="field" id="open-mode"><option value="embedded" ${preferEmbedded()?'selected':''}>This app · WebView2</option><option value="installed" ${preferEmbedded()?'':'selected'}>Selected browser · separate window</option></select></div>`:''}
    <div class="pt-tools" role="group" aria-label="Profile creation and search">
      ${button('new',svg('plus')+' New profile','','pt-new')}
      <label class="pt-toggle" title="Start new profiles with this preset"><input id="pt-quick" type="checkbox" role="switch" ${state.quick?'checked':''}>Quick</label>
      <select id="pt-preset" aria-label="Quick device preset">${presetOptions()}</select>
      ${profileTools?'<button type="button" id="preset-manage" aria-controls="preset-panel" aria-expanded="false">My presets</button>':''}
      <label class="pt-search">${svg('search')}<input type="search" aria-label="Search profiles" placeholder="Search profiles, IDs and notes" value="${esc(queryText)}"></label>
      <button type="button" id="pt-import">${profileActionIcon('import')}Multiple</button>
      ${button('archive-mode',archiveMode?'Saved profiles':profileActionIcon('archive')+' Archived ('+archived.length+')','','pt-toggle-archive')}
    </div>
    ${presetManager()}
    <div class="pt-filters" role="group" aria-label="Sort and filter profiles">
      <label>Sort <select id="pt-sort">${sortChoices.map(([key,label])=>`<option value="${key}" ${sort===key?'selected':''}>${label}</option>`).join('')}</select></label>
      <label>OS <select aria-label="Filter profiles by platform" id="pt-system"><option value="">All</option>${platforms.map(os=>`<option value="${os}" ${state.os===os?'selected':''}>${prettyOS(os)}</option>`).join('')}</select></label>
      <label>Device <select aria-label="Filter profiles by device" id="device-filter"><option value="">All devices</option>${options(deviceTypes,deviceFilter)}</select></label>
      <label>Browser <select aria-label="Filter profiles by browser" id="pt-browser"><option value="">All</option>${options(browsers,state.browser)}</select></label>
      <label class="pt-tag-label">Tag <select id="pt-tag" aria-label="Filter profiles by tag"><option value="">All tags</option>${profileTagOptions()}</select></label>
      ${profileTools&&!archiveMode?`<label class="only-pins"><input type="checkbox" id="only-pins" ${onlyPinned?'checked':''}>Pinned only</label>`:''}
      <button type="button" data-pt-bulk="reset">Clear filters</button>
    </div>${tagShelf()}<div id="profile-list">${profileRows()}</div>
    <div class="pt-help">Without a homepage, Play opens <a href="/start">Connection &amp; device</a>. Pin keeps favorites first across devices. Select assigns this session. ${nativeLauncher()?'Play uses the opening mode above. Choose Setup for both options. Private mode and screen previews use the app view.':desktopPortal()?'Open in app uses Edge WebView2. To use the selected browser, run Repair or update with the latest 1.1.0 setup.':'Play opens its homepage in this window. Use Back to return. For a separate local browser folder, use the <a href="/downloads">Windows launcher</a>.'}</div></div>`;
}
async function applyProfileSelection(panel){
  if(pending||!profileTableState.confirm)return;
  const ids=matchingProfiles().map(p=>Number(p.id)).filter(id=>profileTableState.checked.has(id));
  if(!ids.length||ids.length>archiveSelectionLimit||ids.length!==profileTableState.checked.size)return;
  const restoring=archiveMode;
  pending=true;
  panel.inert=true;
  let completed=0;
  const info=panel.querySelector('.pt-batch span');
  try{
    for(const id of ids){
      info.textContent=(restoring?'Restoring ':'Archiving ')+(completed+1)+' of '+ids.length;
      await api('/api/profiles/'+id+(restoring?'/restore':''),{method:restoring?'POST':'DELETE',body:{}});
      completed++;
    }
    await loadView((restoring?'Restored ':'Archived ')+completed+' profile'+(completed===1?'':'s')+'.');
  }catch(ex){
    const issue=Error(completed+' of '+ids.length+' changes confirmed. '+ex.message);
    if(me)await loadView();
    failure(issue);
  }finally{
    pending=false;panel.inert=false;
  }
}
function bindProfileTable(){
  const panel=document.getElementById('profile-table-panel');
  if(!panel)return;
  const state=profileTableState;
  const quick=panel.querySelector('#pt-quick');
  quick.onchange=()=>{state.quick=quick.checked;};
  const destination=panel.querySelector('#open-mode');
  if(destination)destination.onchange=()=>{
    chooseLaunchMode(destination.value);
    redraw();
    const heroLaunch=document.querySelector('.hero [data-open-profile]');
    const focus=profileFor(sessionHere());
    if(heroLaunch&&focus)heroLaunch.outerHTML=desktopProfileButton(focus,false,preferEmbedded());
    const action=document.querySelector('#profile-form #save-open');
    const browser=document.querySelector('#profile-form [name=browser]');
    if(action&&browser)action.innerHTML=svg('open')+' Save &amp; open in '+(preferEmbedded()?'app':selectedBrowser({browser:browser.value})||'app');
  };
  panel.querySelector('#pt-preset').onchange=e=>{
    state.preset=Number(e.target.value);state.quick=quick.checked=true;
  };
  panel.querySelector('#pt-import').onclick=()=>{if(!pending)showProfileImport();};
  function resetSelection(){
    state.page=0;state.confirm=false;state.checked.clear();
  }
  function redraw(focus=''){
    refreshRows();
    panel.querySelectorAll('.pt-shelf button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.ptTag===state.tag)));
    const all=panel.querySelector('[data-pt-all]');
    if(all)all.indeterminate=state.checked.size>0&&!all.checked;
    if(focus)panel.querySelector(focus)?.focus({preventScroll:true});
  }
  // Keep row focus, expanded notes and scroll position while changing checkboxes.
  function updateChecks(list,focus=''){
    state.confirm=false;
    if(panel.querySelector('.pt-delete-form')){redraw(focus);return;}
    const tagValue=panel.querySelector('#pt-bulk-tag')?.value;
    panel.querySelector('#pt-bulk-panel').innerHTML=profileBulkPanel(list);
    const draft=panel.querySelector('#pt-bulk-tag');
    if(draft&&tagValue)draft.value=tagValue;
    for(const box of panel.querySelectorAll('[data-pt-pick]')){
      box.checked=state.checked.has(Number(box.value));
      box.disabled=!box.checked&&state.checked.size>=profileSelectionLimit;
    }
    const all=panel.querySelector('[data-pt-all]');
    if(all){
      all.checked=state.checked.size===Math.min(list.length,profileSelectionLimit);
      all.indeterminate=state.checked.size>0&&!all.checked;
    }
    if(focus)panel.querySelector(focus)?.focus({preventScroll:true});
  }
  bindProfileTools(panel,redraw,resetSelection);
  // Existing workspace listeners refresh the search and device filters.
  panel.querySelector('input[type=search]').addEventListener('input',resetSelection,true);
  panel.querySelector('#device-filter').addEventListener('change',resetSelection,true);
  panel.querySelector('#pt-system').onchange=e=>{state.os=e.target.value;resetSelection();redraw();};
  panel.querySelector('#pt-browser').onchange=e=>{state.browser=e.target.value;resetSelection();redraw();};
  const tag=panel.querySelector('#pt-tag');
  tag.onchange=()=>{state.tag=tag.value;resetSelection();redraw();};
  panel.querySelector('#pt-sort').onchange=e=>{
    const [column,direction]=e.target.value.split(':');
    state.sort=column;state.descending=direction==='down';state.page=0;state.confirm=false;redraw();
  };
  panel.addEventListener('input',e=>{
    if(e.target.id==='pt-bulk-tag'){
      panel.querySelector('#pt-tag-error').textContent='';
      const review=panel.querySelector('#pt-review');
      review.hidden=true;review.replaceChildren();
    }
  });
  panel.addEventListener('change',event=>{
    const el=event.target;
    if(pending)return;
    if(el.hasAttribute('data-pt-all')){
      const list=matchingProfiles();
      if(el.checked)chooseFilteredProfiles(list);else state.checked.clear();
      updateChecks(list,'[data-pt-all]');
    }else if(el.hasAttribute('data-pt-pick')){
      const id=Number(el.value);
      if(el.checked&&state.checked.size<profileSelectionLimit)state.checked.add(id);
      if(!el.checked)state.checked.delete(id);
      updateChecks(matchingProfiles(),'[data-pt-pick][value="'+id+'"]');
    }
  });
  panel.addEventListener('click',event=>{
    const tagAction=event.target.closest('[data-pt-tag-action]')?.dataset.ptTagAction;
    if(tagAction){void updateProfileTags(panel,tagAction);return;}
    const chip=event.target.closest('[data-pt-tag]');
    if(chip&&!pending){
      const key=chip.dataset.ptTag;
      tag.value=state.tag===key?'':key;
      tag.onchange();tag.focus({preventScroll:true});return;
    }
    const action=event.target.closest('[data-pt-bulk]')?.dataset.ptBulk;
    if(!action||pending)return;
    if(action==='next'||action==='prev'){
      const draft=panel.querySelector('#pt-bulk-tag')?.value;
      state.page+=action==='next'?1:-1;state.confirm=false;
      redraw();
      if(draft&&panel.querySelector('#pt-bulk-tag'))panel.querySelector('#pt-bulk-tag').value=draft;
      panel.querySelector('[data-pt-pick]:enabled, [data-pt-all]')?.focus();
      panel.querySelector('#pt-bulk-panel').scrollIntoView({block:'start'});
      return;
    }
    if(action==='tools'){
      panel.querySelector('#pt-select-filtered, [data-pt-bulk="clear"]')?.focus();
      return;
    }
    if(action==='page'||action==='filtered'){
      const list=matchingProfiles();
      if(action==='filtered')chooseFilteredProfiles(list);
      else {
        const ids=pageOfProfiles(list).rows.map(p=>Number(p.id));
        const remove=ids.every(id=>state.checked.has(id));
        if(!remove&&new Set([...state.checked,...ids]).size>profileSelectionLimit)return;
        for(const id of ids)if(remove)state.checked.delete(id);else state.checked.add(id);
      }
      updateChecks(list,'[data-pt-bulk="'+action+'"]');
      return;
    }
    if(action==='export'){
      const rows=profileExportRows(matchingProfiles());
      if(!rows.length||rows.length>profileSelectionLimit)return;
      const exportRows=current=>downloadProfilesCsv(csvRowsForSettings(current));
      if(rows.length>20){
        const hint=panel.querySelector('#pt-export-hint').textContent;
        reviewProfileAction(panel,action,rows,'Export '+rows.length+' profiles? '+hint,exportRows);
      }else exportRows(rows);
      return;
    }
    if(action==='apply'){void applyProfileSelection(panel);return;}
    if(action==='reset'){
      resetSelection();queryText=deviceFilter=state.os=state.browser=state.tag='';onlyPinned=false;
      const pins=panel.querySelector('#only-pins');if(pins)pins.checked=false;
      panel.querySelectorAll('input[type=search],#pt-system,#pt-browser,#device-filter,#pt-tag').forEach(el=>el.value='');
      redraw('input[type=search]');return;
    }
    if(action==='ask'){
      if(!state.checked.size||state.checked.size>archiveSelectionLimit)return;
      state.confirm=true;redraw('[data-pt-bulk="apply"]');return;
    }
    if(action==='clear'){
      if(state.confirm)state.confirm=false;else state.checked.clear();
      updateChecks(matchingProfiles(),state.checked.size?'[data-pt-bulk="ask"]':'#pt-select-filtered');
    }
  });
}
