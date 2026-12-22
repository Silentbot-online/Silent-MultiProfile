const networkSelectionLimit=200;
function networkPanel(){
  return `<section class="card ws-card network-panel" id="network" aria-labelledby="network-title">
    <h2 id="network-title">${svg('browsers')} Connection check</h2>
    <p>Check this device’s connection to the portal. An expected IP is a reference for comparison. Saving one never changes the connection, routes traffic or starts a browser.</p>
    <div class="net-observed"><span><small>Current request</small><strong id="net-address">Not checked</strong></span>
      <button type="button" id="net-check" class="btn">Check my IP</button></div>
    <p id="net-detail" role="status">Only this request is measured. Other devices and websites can use different routes.</p>
    ${profiles.length?`<fieldset class="net-fields" disabled>
      <legend>Expected IP by profile</legend>
      <label>Profile IDs<input class="field" id="net-ids" type="text" maxlength="4000" placeholder="P-0001, P-0002" autocomplete="off" spellcheck="false"></label>
      <div class="net-actions"><button type="button" class="btn ghost" id="net-select">Select IDs</button>
        <button type="button" class="btn ghost" id="net-none">Deselect all</button><span id="net-count" aria-live="polite"></span></div>
      <div class="net-lookup">
        <label>Find profiles<input class="field" id="net-find" type="text" autocomplete="off" placeholder="Name, ID, browser or platform" maxlength="140"></label>
        <label>Show<select class="field" id="net-filter">
          <option value="all">All profiles</option><option value="chosen">Selected</option>
          <option value="saved">With an expected IP</option><option value="empty">No saved IP</option>
          <option value="different">Different address</option><option value="same">Matches this request</option>
        </select></label>
        <button class="btn ghost" id="net-reset" type="button">Clear filters</button>
      </div>
      <div class="net-actions">
        <button class="btn ghost" id="net-select-filtered" type="button" aria-describedby="net-filter-hint">Select filtered</button>
        <button class="btn ghost" id="net-clear-filtered" type="button">Clear filtered</button>
        <span id="net-visible" role="status"></span>
      </div>
      <small id="net-filter-hint">Select filtered replaces the selection with up to 200 matches. Clear filtered keeps selections outside the current view.</small>
      <div class="net-list">${profiles.map(p=>`<label class="net-item"><input type="checkbox" value="${Number(p.id)}" data-network-pick>
        <span><strong>${esc(p.name)}</strong><small>${profileID(p.id)} · ${esc(p.browser)} · ${esc(prettyOS(p.os))}</small></span>
        <span><code data-ip></code><small data-comparison></small></span></label>`).join('')}</div>
      <label>Expected IPv4 or IPv6 address<input class="field" id="net-expected" type="text" maxlength="45" placeholder="Enter an IP address" autocomplete="off" spellcheck="false"></label>
      <p>Save one address for up to 200 selected profiles. It will be stored with your account until changed or cleared. Do not enter credentials or URLs.</p>
      <div class="net-actions"><button type="button" class="btn ghost" id="net-use" disabled>Use checked IP</button>
      <button type="button" class="btn" id="net-save" disabled>Save expected IP</button>
      <button type="button" class="btn ghost" id="net-clear" disabled>Clear saved IP</button></div>
      <div id="net-confirm" hidden><p id="net-review-title"></p>
        <ol id="net-review-list" tabindex="0" aria-label="Profiles in this change"></ol>
        <div class="net-actions"><button type="button" class="btn" id="net-apply" aria-describedby="net-review-title">Confirm</button><button type="button" class="btn ghost" id="net-cancel">Cancel</button></div></div>
    </fieldset><div id="net-status" role="status">Loading saved references…</div><div id="net-open" class="net-actions"></div>`:
    '<a class="btn ghost" href="/dashboard/profiles">Create a profile</a>'}
  </section>`;
}
function networkMatch(row,term,mode,selected,saved,observed){
  const q=term.trim().toLowerCase();
  if(q&&![profileID(row.id),row.name,row.browser,prettyOS(row.os),row.device_type].some(v=>String(v||'').toLowerCase().includes(q)))return false;
  if(mode==='chosen')return selected;
  if(mode==='saved')return !!saved;
  if(mode==='empty')return !saved;
  if(mode==='different'||mode==='same')return !!saved&&!!observed&&((saved===observed)===(mode==='same'));
  return mode==='all';
}
function parseNetworkIDs(raw,rows){
  const parts=raw.trim().split(/[\s,]+/);
  if(parts.length>networkSelectionLimit||!parts.every(v=>/^(?:P-)?[0-9]+$/i.test(v)))return null;
  const ids=parts.map(x=>Number(x.replace(/^P-/i,'')));
  const active=new Set(rows.map(row=>Number(row.id)));
  if(new Set(ids).size!==ids.length||ids.some(id=>!Number.isSafeInteger(id)||id<1||!active.has(id)))return null;
  return ids;
}
function networkSelection(rows,keepOutside){
  if(keepOutside)return rows.filter(r=>r.hidden&&r.chosen).map(r=>r.id);
  return rows.filter(r=>!r.hidden).slice(0,networkSelectionLimit).map(r=>r.id);
}
async function bindNetworkPanel(){
  const panel=document.getElementById('network');
  if(!panel)return;
  const find=id=>panel.querySelector('#net-'+id);
  const fields=panel.querySelector('fieldset');
  const inputs=Array.from(panel.querySelectorAll('[data-network-pick]'));
  const selected=()=>inputs.filter(x=>x.checked).map(x=>Number(x.value));
  let observed='',refs=new Map(),plan=null;
  const byId=new Map(profiles.map(p=>[Number(p.id),p]));
  const rows=inputs.map(box=>{
    const item=box.closest('label');
    return {id:Number(box.value),box,item,ip:item.querySelector('[data-ip]'),result:item.querySelector('[data-comparison]')};
  });
  const filterRows=()=>{
    const mode=find('filter').value,term=find('find').value;
    let shown=0,hiddenCount=0,chosenHere=0;
    for(const {id,box,item} of rows){
      const match=networkMatch(byId.get(id),term,mode,box.checked,refs.get(id),observed);
      if(item.hidden===match)item.hidden=!match;
      if(match){shown++;if(box.checked)chosenHere++;}else if(box.checked)hiddenCount++;
    }
    find('select-filtered').disabled=!shown;
    find('select-filtered').textContent=shown>networkSelectionLimit?'Select first 200':'Select filtered';
    find('clear-filtered').disabled=!chosenHere;
    const needCheck=!observed&&['different','same'].includes(mode);
    find('visible').textContent=(needCheck?'Check my IP to compare addresses.':shown?shown+' of '+inputs.length+' shown':'No profiles match these filters.')+
      (hiddenCount?' '+hiddenCount+' selected outside this view. Review the IDs before saving.':'');
  };
  const status=(text,issue=false)=>{
    find('status').textContent=text;find('status').dataset.result=issue?'warning':'success';
  };
  const dismiss=()=>{plan=null;find('confirm').hidden=true;find('review-list').replaceChildren();};
  const controls=ids=>{
    const synced=ids.map(profileID).join(', ')===find('ids').value;
    find('use').disabled=!synced||!observed||!ids.length;
    find('save').disabled=!synced||!ids.length||!find('expected').value.trim();
    find('clear').disabled=!synced||!ids.some(id=>refs.has(id));
  };
  const paint=(refreshAddresses=true)=>{
    if(!fields)return;
    if(refreshAddresses)for(const {id,ip:node,result:state} of rows){
      const ip=refs.get(id);
      node.textContent=ip||'Not set';
      state.textContent=!ip?'':!observed?'Awaiting check':ip===observed?'Matches this request':'Different address';
      state.dataset.result=ip&&observed?(ip===observed?'success':'warning'):'';
    }
    filterRows();
    const ids=selected();
    find('count').textContent=ids.length+' / '+networkSelectionLimit+' selected';
    controls(ids);
    for(const box of inputs)box.disabled=!box.checked&&ids.length>=networkSelectionLimit;
    const p=ids.length===1?byId.get(ids[0]):null;
    find('open').innerHTML=p?`<a href="/dashboard/browsers?profile=${Number(p.id)}">Manage ${profileID(p.id)}</a>${openLink(p)}`:'';
  };
  const select=(refreshAddresses=false)=>{
    dismiss();
    const ids=selected();
    find('ids').value=ids.map(profileID).join(', ');
    find('expected').value=ids.length===1?refs.get(ids[0])||'':'';
    status('');paint(refreshAddresses);
  };
  if(location.hash==='#network')panel.scrollIntoView();
  find('check').onclick=async()=>{
    find('check').disabled=true;
    if(fields)dismiss();
    observed='';paint();
    find('address').textContent='Checking…';
    find('detail').textContent='Requesting a new reading from the portal.';
    try{
      const data=await api('/api/connection');
      const usable=['peer','relay'].includes(data.source)&&data.address;
      observed=usable?data.address:'';
      find('address').textContent=data.address||'Unavailable';
      const note={peer:'Address observed on the incoming connection.',relay:'Reported by the hosting relay. This can be a gateway address and is not proof of device identity.',local:'Only a local address is visible. No public IP comparison is available.',unavailable:'The host did not provide an address. No public IP comparison is available.'};
      find('detail').textContent=note[data.source]+' Checked at '+new Date().toLocaleTimeString()+'.';
    }catch(e){
      find('address').textContent='Unavailable';find('detail').textContent=e.message;
    }finally{find('check').disabled=false;paint();}
  };
  if(!fields)return;
  try{
    const data=await api('/api/account/network-references');
    refs=new Map(data.references.map(r=>[Number(r.id),r.address]));
  }catch(e){if(!me)return flash(e.message,true);status('Could not load saved addresses. Refresh Devices to try again.',true);return;}
  if(!panel.isConnected)return;
  fields.disabled=false;
  find('find').oninput=find('filter').onchange=()=>{dismiss();filterRows();};
  find('reset').onclick=()=>{dismiss();find('filter').value='all';find('find').value='';filterRows();find('find').focus();};
  const selectIds=()=>{
    const ids=parseNetworkIDs(find('ids').value,profiles);
    if(!ids){status('Enter 1–200 distinct active profile IDs from this account. No selection was changed.',true);return;}
    const wanted=new Set(ids);
    inputs.forEach(box=>box.checked=wanted.has(Number(box.value)));select();
  };
  inputs.forEach(box=>box.onchange=()=>select());
  const chooseFiltered=keepOutside=>{
    const wanted=new Set(networkSelection(rows.map(({id,item,box})=>({id,hidden:item.hidden,chosen:box.checked})),keepOutside));
    for(const {id,box} of rows)box.checked=wanted.has(id);
    select();
  };
  find('select-filtered').onclick=()=>chooseFiltered(false);
  find('clear-filtered').onclick=()=>chooseFiltered(true);
  find('ids').oninput=()=>{dismiss();find('save').disabled=find('clear').disabled=find('use').disabled=true;status('Choose Select IDs to apply the list.');};
  find('ids').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();selectIds();}};
  find('select').onclick=selectIds;
  find('none').onclick=()=>{inputs.forEach(box=>box.checked=false);select();};
  find('expected').oninput=()=>{dismiss();controls(selected());};
  find('use').onclick=()=>{dismiss();find('expected').value=observed;controls(selected());};
  const preview=clear=>{
    const ids=selected();
    if(!ids.length||ids.length>networkSelectionLimit||ids.map(profileID).join(', ')!==find('ids').value){
      status('Select the profile IDs before continuing.',true);return;
    }
    const address=clear?null:find('expected').value.trim();
    if(!clear&&!address)return;
    plan={ids,address};
    find('confirm').hidden=false;
    const outside=rows.filter(({box,item})=>box.checked&&item.hidden).length;
    find('review-title').textContent=(clear?'Clear the saved address':'Set the expected address to '+address)+
      ' for '+ids.length+' profile'+(ids.length===1?'':'s')+'?'+(outside?' Includes '+outside+' outside this view.':'');
    find('review-list').replaceChildren(...ids.map(id=>{
      const li=document.createElement('li');
      li.textContent=profileID(id)+' · '+byId.get(id).name+' · '+(refs.get(id)||'No saved IP');
      return li;
    }));
    find('cancel').focus();status('');
  };
  find('save').onclick=()=>preview(false);
  find('clear').onclick=()=>preview(true);
  find('cancel').onclick=()=>{
    const trigger=plan?.address===null?'clear':'save';
    dismiss();status('No changes made.');find(trigger).focus();
  };
  find('confirm').onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();find('cancel').click();}};
  find('apply').onclick=async()=>{
    if(pending||!plan||!panel.isConnected)return;
    if(plan.ids.join(',')!==selected().join(',')||plan.ids.map(profileID).join(', ')!==find('ids').value||
       (plan.address!==null&&plan.address!==find('expected').value.trim())){
      dismiss();status('The selection or address changed. Review the change again.',true);return;
    }
    const data=plan;dismiss();fields.disabled=true;pending=true;status('Saving…');
    try{
      const result=await api('/api/account/network-references',{method:'PUT',body:data});
      for(const id of data.ids)if(data.address===null)refs.delete(id);else refs.set(id,result.address);
      find('expected').value=result.address||'';
      status((data.address===null?'Cleared':'Saved')+' for '+result.updated+' profile'+(result.updated===1?'':'s')+'.');
    }catch(e){if(!me)return flash(e.message,true);status(e.message,true);}
    finally{fields.disabled=false;pending=false;paint();}
  };
  select(true);
  const requested=new URLSearchParams(location.search).get('profiles');
  if(requested){
    find('ids').value=requested;selectIds();
    if(selected().length){find('filter').value='chosen';filterRows();}
  }
}
