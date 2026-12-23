// Durable account preferences, separate from local selection and device assignment.
let profileTools=null, onlyPinned=false;
const toolsEndpoint='/api/account/profile-tools';
function pinned(id){return profileTools?.pins.includes(Number(id))||false;}
function hasAddon(id){return profileTools?.addons.includes(id)||false;}
function acceptProfileTools(data){
  const before=profilePresets()[profileTableState.preset];
  profileTools=data;
  if(!data)onlyPinned=false;
  if(profileTableState.preset>=quickDevices.length){
    const index=profilePresets().findIndex(row=>before&&row.every((v,i)=>v===before[i]));
    if(index<quickDevices.length){profileTableState.preset=workspacePrefs.preset;profileTableState.quick=false;}
    else profileTableState.preset=index;
  }
}
async function saveTools(changes,region,feedback,success){
  if(!profileTools||pending)return;
  pending=true;
  region.inert=true;
  feedback.textContent='Saving…';
  try{
    const data=await api(toolsEndpoint,{method:'PUT',body:{...profileTools,...changes}});
    if(!me||!region.isConnected)return;
    acceptProfileTools(data);
    region.inert=false;
    success(data);
  }catch(e){
    if(!me)return failure(e);
    feedback.textContent=e.message;
  }finally{
    region.inert=false;pending=false;
  }
}
function presetOptions(){
  return profilePresets().map(([name],i)=>`<option value="${i}" ${i===profileTableState.preset?'selected':''}>${i>=quickDevices.length?'My preset · ':''}${esc(name)}</option>`).join('');
}
function pinAction(p){
  if(!profileTools)return '';
  const on=pinned(p.id),label=on?'Unpin':'Pin';
  return `<button type="button" class="pt-action pt-pin" data-pin-id="${Number(p.id)}" aria-pressed="${on}" aria-label="${label} ${esc(p.name)}" title="${label} across devices">${profileActionIcon('pin')}<span>${label}</span></button>`;
}
function tagShelf(){
  if(!hasAddon('tags')||archiveMode)return '';
  const tags=new Map();
  for(const p of profiles)for(const [key,label] of profileTags(p.notes)){
    const item=tags.get(key)||{label,n:0};item.n++;tags.set(key,item);
  }
  const rows=[...tags].sort((a,b)=>b[1].n-a[1].n||a[0].localeCompare(b[0])).slice(0,8);
  return `<div class="pt-shelf" aria-label="Frequent tags" role="group"><strong>Tags</strong>${rows.map(([key,{label,n}])=>
    `<button type="button" data-pt-tag="${esc(key)}" aria-pressed="${profileTableState.tag===key}">#${esc(label)} <b>${n}</b></button>`).join('')||'<span>Add a #tag in profile notes to see it here.</span>'}</div>`;
}
function presetManager(){
  if(!profileTools)return '<p class="pt-help" role="status">Pins and saved presets could not load. Refresh this page to try again.</p>';
  return `<div id="preset-panel" hidden>
    <div class="pm-top"><div><h3>My presets</h3><small>Reuse device and browser choices across your account. Editing a preset leaves existing profiles unchanged.</small></div>
      <button type="button" id="preset-close">Close</button></div>
    <form id="preset-form" autocomplete="off">
      <label>Preset name<input required maxlength="96" id="preset-name" placeholder="Design team"></label>
      <label>Device<select id="preset-device">${options(deviceTypes)}</select></label>
      <label>Platform<select id="preset-os">${options(platforms)}</select></label>
      <label>Browser<select id="preset-browser"></select></label>
      <div class="pm-actions"><button type="submit" id="preset-save">Save preset</button>
      <button type="button" id="preset-cancel" hidden>Cancel edit</button></div>
    </form>
    <div id="preset-saved"></div>
    <div id="preset-decision" hidden><strong></strong><button type="button" id="preset-confirm-delete">Remove preset</button>
      <button type="button" id="preset-keep">Cancel</button></div>
    </div><div id="pt-tools-status" role="status"></div>`;
}
function bindProfileTools(panel,redraw,resetSelection){
  if(!profileTools)return;
  const find=id=>panel.querySelector('#'+id);
  const manager=find('preset-panel'),picker=find('pt-preset'),toggle=find('preset-manage'),info=find('pt-tools-status');
  const decision=find('preset-decision'),form=find('preset-form'),name=find('preset-name');
  const device=find('preset-device'),os=find('preset-os'),browser=find('preset-browser');
  const filter=find('only-pins');
  let editing=-1,deleting=-1;
  const mobile=()=>['Android','iOS'].includes(os.value);
  const mobileKind=()=>['phone','tablet'].includes(device.value);
  function sync(brand=browser.value){
    const valid=browsers.filter(b=>browserSource(b,os.value));
    browser.innerHTML=options(valid,valid.includes(brand)?brand:['iOS','MacOS'].includes(os.value)?'Safari':valid[0]);
  }
  device.onchange=()=>{
    if(mobile()!==mobileKind())os.value=mobileKind()?'Android':'Windows';
    sync();
  };
  os.onchange=()=>{
    if(mobile()!==mobileKind())device.value=mobile()?'phone':'desktop';
    sync();
  };
  function closeDecision(){deleting=-1;decision.hidden=true;}
  function fill(idx){
    editing=idx;closeDecision();
    const row=profileTools.presets[idx];
    const [,kind,system,brand]=profilePresets()[profileTableState.preset]||quickDevices[0];
    name.value=row?.name||'';device.value=row?.device_type||kind;os.value=row?.os||system;
    sync(row?.browser||brand);
    find('preset-save').textContent=row?'Update preset':'Save preset';
    find('preset-cancel').hidden=!row;
  }
  function showList(){
    find('preset-saved').innerHTML=profileTools.presets.map((p,i)=>`<div class="pm-row">
      <div><strong>${esc(p.name)}</strong><small>${esc([p.device_type,prettyOS(p.os),p.browser].join(' · '))}</small></div>
      <button type="button" data-preset-use="${i}">Use</button>
      <button type="button" data-preset-edit="${i}">Edit</button>
      <button type="button" data-preset-delete="${i}">Remove</button></div>`).join('')||'<small>Save your first preset to add it to Quick, the profile editor and Multiple.</small>';
    picker.innerHTML=presetOptions();find('pt-quick').checked=profileTableState.quick;
  }
  function close(){
    manager.hidden=true;toggle.setAttribute('aria-expanded','false');closeDecision();toggle.focus({preventScroll:true});
  }
  function use(idx){
    profileTableState.preset=quickDevices.length+idx;profileTableState.quick=true;
    showList();close();info.textContent='Quick will use '+profileTools.presets[idx].name+'. Choose New profile to continue.';
  }
  function editorBusy(){
    if(!document.querySelector('#editor form'))return false;
    info.textContent='Finish editing or importing profiles before changing presets.';return true;
  }
  toggle.onclick=()=>{
    if(!manager.hidden)return close();
    if(editorBusy())return;
    showList();fill(-1);info.textContent='';manager.hidden=false;toggle.setAttribute('aria-expanded','true');name.focus();
  };
  find('preset-cancel').onclick=()=>{fill(-1);name.focus();};
  find('preset-close').onclick=close;
  find('preset-keep').onclick=()=>{
    const index=deleting;
    closeDecision();
    find('preset-saved').querySelector('[data-preset-delete="'+index+'"]')?.focus();
  };
  find('preset-saved').onclick=e=>{
    const b=e.target.closest('button');if(!b||pending)return;
    if(b.hasAttribute('data-preset-use'))return use(Number(b.dataset.presetUse));
    if(b.hasAttribute('data-preset-edit')){fill(Number(b.dataset.presetEdit));name.focus();return;}
    deleting=Number(b.dataset.presetDelete);
    decision.querySelector('strong').textContent='Remove “'+profileTools.presets[deleting].name+'” from your presets?';
    decision.hidden=false;find('preset-keep').focus();
  };
  find('preset-confirm-delete').onclick=()=>{
    if(deleting<0||editorBusy())return;
    const presets=profileTools.presets.filter((_,idx)=>idx!==deleting);
    void saveTools({presets},panel,info,()=>{
      showList();fill(-1);info.textContent='Preset removed. Saved profiles were kept.';name.focus();
    });
  };
  form.onsubmit=e=>{
    e.preventDefault();
    if(editorBusy())return;
    const presets=profileTools.presets.slice(),idx=editing<0?presets.length:editing;
    const label=name.value.trim().normalize('NFC');
    if(!label||[...label].length>48){info.textContent='Enter 1–48 characters for the preset name.';name.focus();return;}
    if(presets.some((p,i)=>i!==idx&&p.name.toLowerCase()===label.toLowerCase())){
      info.textContent='A preset with that name already exists.';name.focus();return;
    }
    if(idx>=20){info.textContent='You have 20 presets. Remove one before adding another.';return;}
    presets[idx]={name:label,device_type:device.value,os:os.value,browser:browser.value};
    void saveTools({presets},panel,info,()=>use(idx));
  };
  if(filter)filter.onchange=()=>{onlyPinned=filter.checked;resetSelection();redraw();};
  panel.addEventListener('click',e=>{
    const btn=e.target.closest('[data-pin-id]');
    if(!btn||pending||archiveMode)return;
    const id=Number(btn.dataset.pinId),remove=pinned(id);
    const pins=remove?profileTools.pins.filter(k=>k!==id):[...profileTools.pins,id];
    if(pins.length>20){info.textContent='Unpin a profile before adding another. You can pin up to 20.';info.scrollIntoView({block:'nearest'});return;}
    void saveTools({pins},panel,info,()=>{
      info.textContent=profileID(id)+(remove?' unpinned.':' pinned across your account.');
      redraw('[data-pin-id="'+id+'"]');
    });
  });
  if(location.hash==='#presets')toggle.click();
}

const bundledTools=[
  ['layout','Layout check','See the current page width, height and orientation. Resize or rotate this device to update the reading. Values stay in this window.','/dashboard/devices#layout-check','Check this device'],
  ['tags','Tag shortcuts','Show the eight most frequent tags and profile counts above your saved profiles. Select a tag to filter the list.','/dashboard/profiles','Open profiles']
];
function addonList(){
  return bundledTools.map(([id,label,detail,link,action])=>{
    const on=hasAddon(id);
    return `<article><h3>${svg(id==='tags'?'profiles':'devices')}${label}</h3><p>${detail}</p>
      <div class="ws-actions"><button class="btn ${on?'ghost':''}" type="button" data-addon="${id}" aria-label="${on?'Remove':'Install'} ${label}">${on?'Remove':'Install'}</button>
      ${on?`<a href="${link}">${action} →</a>`:''}</div></article>`;
  }).join('');
}
function addonCenter(){
  if(!profileTools)return '<p class="hint">Optional add-ons could not load. Refresh Settings to try again.</p>';
  return `<section id="tool-catalog" class="card ws-card"><h2>${svg('plus')} Optional add-ons</h2>
    <p>These tools are included with Silent MultiProfile. Install or remove them for your account immediately. Your profiles stay intact.</p>
    <div class="ws-grid">${addonList()}</div><div role="status" id="addon-message"></div>
    <a href="/dashboard/profiles#presets">Manage custom presets →</a></section>`;
}
function bindAddonCenter(){
  const catalog=document.getElementById('tool-catalog');if(!catalog)return;
  const feedback=document.getElementById('addon-message');
  catalog.onclick=e=>{
    const btn=e.target.closest('[data-addon]');if(!btn||pending)return;
    const id=btn.dataset.addon;
    const remove=hasAddon(id);
    const addons=remove?profileTools.addons.filter(k=>k!==id):[...profileTools.addons,id];
    void saveTools({addons},catalog,feedback,()=>{
      catalog.querySelector('.ws-grid').innerHTML=addonList();
      feedback.textContent=bundledTools.find(r=>r[0]===id)[1]+(remove?' removed.':' installed.');
      catalog.querySelector('[data-addon="'+id+'"]').focus({preventScroll:true});
    });
  };
  if(location.hash==='#tool-catalog')catalog.scrollIntoView();
}
function layoutCheck(){
  if(!hasAddon('layout'))return '';
  return `<section class="card ws-card" id="layout-check"><h2>${svg('devices')} Layout check</h2>
    <p>Measurements for this window in CSS pixels. Rotation, zoom and split screen may affect the values.</p>
    <div class="layout-readout"><strong></strong><span></span></div>
    <a href="/dashboard/settings#tool-catalog">Manage add-ons</a></section>`;
}
let layoutObserver;
function bindLayout(){
  layoutObserver?.disconnect();
  const box=document.querySelector('#layout-check .layout-readout');
  if(!box)return;
  const measure=()=>{
    const w=document.documentElement.clientWidth,h=document.documentElement.clientHeight;
    box.querySelector('strong').textContent=w+' × '+h+' px';
    box.querySelector('span').textContent=w>h?'Landscape':h>w?'Portrait':'Square';
  };
  measure();
  if(typeof ResizeObserver==='function'){
    layoutObserver=new ResizeObserver(measure);layoutObserver.observe(document.documentElement);
  }
  if(location.hash==='#layout-check')box.closest('section').scrollIntoView();
}
