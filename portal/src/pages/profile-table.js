// Shared by the overview and the profile manager. Checkboxes are a transient
// selection for actions. Pinning with Select still belongs to the server session.
const profileTableState={quick:true,preset:0,os:'',sort:'updated_at',descending:true,checked:new Set(),confirm:false};

function quickProfilePreset(){
  return profileTableState.quick?profileTableState.preset:null;
}
function matchingProfiles(){
  const state=profileTableState;
  const query=queryText.trim().toLowerCase();
  const matches=(archiveMode?archived:profiles).filter(p=>
    (!state.os||p.os===state.os)&&(!deviceFilter||p.device_type===deviceFilter)&&
    (!query||[profileID(p.id),p.name,p.homepage,p.notes,p.os,p.browser,p.device_type]
      .some(t=>String(t||'').toLowerCase().includes(query))));
  const field=state.sort;
  const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
  const value=p=>field==='name'?String(p.name||''):Date.parse(p[field])||0;
  return matches.sort((a,b)=>{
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
    archive:'M3 4h18v4H3z M5 8v12h14V8 M10 12h4',
    setup:'M6 4v16 M18 4v16 M3 8h6 M15 16h6 M12 4v16 M9 13h6',
    pin:'M9 4h8l-1 7 3 3v1H7v-1l3-3-1-7ZM13 15v6',
    import:'M5 3h10l4 4v14H5zM12 9v8M9 14l3 3 3-3',
    undo:'M4 4v6h6 M4 10a8 8 0 1 1 1 7'
  };
  return `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="${shapes[name]}"/></svg>`;
}
function profileRowActions(p,selected){
  const id=Number(p.id);
  if(archiveMode)return button('restore',profileActionIcon('undo')+' Restore',id,'pt-restore');
  if(confirmAction==='archive:'+id)return confirmButton('archive',id,'Archive','Move to archive?');
  const pin=selected?'Deselect':'Select';
  const action=(op,label,shape)=>`<button type="button" class="pt-action" data-op="${op}" data-id="${id}" title="${label}" aria-label="${label} ${esc(p.name)}" ${op==='select'?`aria-pressed="${selected}"`:''}>${profileActionIcon(shape)}<span>${label}</span></button>`;
  return action('select',pin,'pin')+action('edit','Edit','edit')+
    `<a class="pt-action" href="/dashboard/browsers?profile=${id}" aria-label="Browser setup for ${esc(p.name)}" title="Browser and device setup">${profileActionIcon('setup')}<span>Setup</span></a>`+
    action('archive','Archive','archive');
}
function profileRecord(p){
  const id=Number(p.id);
  const selected=!archiveMode&&sessionHere()?.profileId===id;
  const href=safeHome(p.homepage);
  const launch=!archiveMode&&href?
    `<a class="pt-play" href="${esc(href)}" target="_blank" rel="noopener noreferrer" aria-label="Open homepage for ${esc(p.name)}" title="Open homepage in this browser"><svg viewBox="0 0 20 20" width="19" height="19" fill="currentColor" aria-hidden="true"><path d="M5 3.5a1 1 0 0 1 1.5-.86l10.5 6.5a1 1 0 0 1 0 1.72l-10.5 6.5a1 1 0 0 1-1.5-.86Z"/></svg></a>`:
    `<span class="pt-device" title="${archiveMode?'Archived profile':'Add a homepage in Edit to open a tab'}">${svg(deviceTypes.includes(p.device_type)?p.device_type:'computer')}</span>`;
  return `<tr class="${selected?'pt-pinned':''}">
    <td class="pt-mark"><input type="checkbox" value="${id}" data-pt-pick aria-label="Include ${esc(p.name)} in bulk actions" ${profileTableState.checked.has(id)?'checked':''}></td>
    <td class="pt-name"><div>${launch}<div><strong>${esc(p.name)}</strong>${selected?'<span class="pt-current">Selected here</span>':''}
      <div class="pt-meta"><span>${profileID(id)}</span>${href?' · '+esc(new URL(href).host):''}</div>
      ${p.notes?`<details class="pt-notes"><summary>Notes</summary><p>${esc(p.notes)}</p></details>`:''}</div></div></td>
    <td class="pt-config"><div>${svg(deviceTypes.includes(p.device_type)?p.device_type:'computer')}<div><strong>${esc(p.browser||'Unspecified browser')}</strong><div class="pt-meta">${esc([prettyOS(p.os),p.device_type].filter(Boolean).join(' · '))}</div></div></div></td>
    <td class="pt-dates"><div><span>Created</span>${profileDate(p.created_at)}</div><div><span>Modified</span>${profileDate(p.updated_at)}</div></td>
    <td class="pt-action-cell"><div class="pt-actions">${profileRowActions(p,selected)}</div></td>
  </tr>`;
}
function profileRows(){
  const list=matchingProfiles();
  const state=profileTableState;
  const ids=new Set(list.map(p=>Number(p.id)));
  for(const id of state.checked)if(!ids.has(id))state.checked.delete(id);
  if(!list.length)return `<div class="pt-blank">${queryText||deviceFilter||state.os?'No matching profiles. Clear the filters to see more.':archiveMode?'No archived profiles.':'No profiles yet. Add your first profile to get started.'}</div>`;
  const count=state.checked.size;
  const verb=archiveMode?'Restore':'Archive';
  const batch=count?`<div class="pt-batch" role="group" aria-label="Bulk actions">
    <span>${state.confirm?verb+' '+count+' selected profile'+(count===1?'':'s')+'?':count+' selected'}</span>
    <button type="button" data-pt-bulk="${state.confirm?'apply':'ask'}">${state.confirm?'Confirm':verb+' selected'}</button>
    <button type="button" data-pt-bulk="clear">${state.confirm?'Cancel':'Clear selection'}</button></div>`:'';
  return batch+`<table class="pt-table" aria-label="${archiveMode?'Archived':'Saved'} profiles">
    <thead><tr><th class="pt-mark" scope="col"><input type="checkbox" aria-label="Select all filtered profiles" data-pt-all ${count===list.length?'checked':''}></th>
    <th scope="col">Name <span class="pt-count">${list.length}</span></th><th scope="col">Browser &amp; device</th><th scope="col">Dates</th><th scope="col">Actions</th></tr></thead>
    <tbody>${list.map(profileRecord).join('')}</tbody></table>`;
}
function profileList(){
  const state=profileTableState;
  if(!confirmAction)state.os='';
  state.checked.clear();state.confirm=false;
  const sortChoices=[['updated_at:down','Last modified'],['updated_at:up','Least recently modified'],['created_at:down','Newest first'],['created_at:up','Oldest first'],['name:up','Name A–Z'],['name:down','Name Z–A']];
  const sort=state.sort+':'+(state.descending?'down':'up');
  return `<div class="section pt-title"><h2>${archiveMode?'Archived':'Saved'} profiles</h2></div><div id="editor"></div>
    <div class="pt-panel" id="profile-table-panel">
    <div class="pt-tools">
      ${button('new',svg('plus')+' New profile','','pt-new')}
      <label class="pt-toggle" title="Start new profiles with this preset"><input id="pt-quick" type="checkbox" role="switch" ${state.quick?'checked':''}>Quick</label>
      <select id="pt-preset" aria-label="Quick device preset">${quickDevices.map(([name],index)=>`<option value="${index}" ${index===state.preset?'selected':''}>${esc(name)}</option>`).join('')}</select>
      <label class="pt-search">${svg('search')}<input type="search" aria-label="Search profiles" placeholder="Search profiles, IDs and notes" value="${esc(queryText)}"></label>
      <button type="button" id="pt-import">${profileActionIcon('import')}Multiple</button>
      ${button('archive-mode',archiveMode?'Saved profiles':profileActionIcon('archive')+' Archived ('+archived.length+')','','pt-toggle-archive')}
    </div>
    <div class="pt-filters">
      <label>Sort <select id="pt-sort">${sortChoices.map(([key,label])=>`<option value="${key}" ${sort===key?'selected':''}>${label}</option>`).join('')}</select></label>
      <label>OS <select aria-label="Filter profiles by platform" id="pt-system"><option value="">All</option>${platforms.map(os=>`<option value="${os}" ${state.os===os?'selected':''}>${prettyOS(os)}</option>`).join('')}</select></label>
      <label>Device <select aria-label="Filter profiles by device" id="device-filter"><option value="">All devices</option>${options(deviceTypes,deviceFilter)}</select></label>
      <button type="button" data-pt-bulk="reset">Clear filters</button>
    </div><div id="profile-list">${profileRows()}</div>
    <div class="pt-help">Select pins a profile here. Play opens its homepage in this browser. For a separate local browser folder, use the <a href="/downloads">Windows launcher</a>.</div></div>`;
}
async function applyProfileSelection(panel){
  if(pending||!profileTableState.confirm)return;
  const ids=matchingProfiles().map(p=>Number(p.id)).filter(id=>profileTableState.checked.has(id));
  if(!ids.length)return;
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
  panel.querySelector('#pt-preset').onchange=e=>{
    state.preset=Number(e.target.value);state.quick=quick.checked=true;
  };
  panel.querySelector('#pt-import').onclick=()=>{if(!pending)showProfileImport();};
  function resetSelection(){
    state.confirm=false;state.checked.clear();
  }
  function redraw(focus=''){
    refreshRows();
    const all=panel.querySelector('[data-pt-all]');
    if(all)all.indeterminate=state.checked.size>0&&!all.checked;
    if(focus)panel.querySelector(focus)?.focus({preventScroll:true});
  }
  // Existing workspace listeners refresh the search and device filters.
  panel.querySelector('input[type=search]').addEventListener('input',resetSelection,true);
  panel.querySelector('#device-filter').addEventListener('change',resetSelection,true);
  panel.querySelector('#pt-system').onchange=e=>{state.os=e.target.value;resetSelection();redraw();};
  panel.querySelector('#pt-sort').onchange=e=>{
    const [column,direction]=e.target.value.split(':');
    state.sort=column;state.descending=direction==='down';state.confirm=false;redraw();
  };
  panel.addEventListener('change',event=>{
    const el=event.target;
    if(pending)return;
    if(el.hasAttribute('data-pt-all')){
      resetSelection();
      if(el.checked)for(const p of matchingProfiles())state.checked.add(Number(p.id));
      redraw('[data-pt-all]');
    }else if(el.hasAttribute('data-pt-pick')){
      const id=Number(el.value);
      if(el.checked)state.checked.add(id);else state.checked.delete(id);
      state.confirm=false;redraw('[data-pt-pick][value="'+id+'"]');
    }
  });
  panel.addEventListener('click',event=>{
    const action=event.target.closest('[data-pt-bulk]')?.dataset.ptBulk;
    if(!action||pending)return;
    if(action==='apply'){void applyProfileSelection(panel);return;}
    if(action==='reset'){
      resetSelection();queryText=deviceFilter=state.os='';
      panel.querySelectorAll('input[type=search],#pt-system,#device-filter').forEach(el=>el.value='');
      redraw('input[type=search]');return;
    }
    if(action==='ask'){state.confirm=true;redraw('[data-pt-bulk="apply"]');return;}
    if(state.confirm)state.confirm=false;else resetSelection();
    redraw(state.checked.size?'[data-pt-bulk="ask"]':'[data-pt-all]');
  });
}
