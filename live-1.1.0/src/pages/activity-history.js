const historyAdditionalLabels = {
  'account.profile_tools_changed':'Profile tools updated',
  'account.network_reference_changed':'Network reference updated',
  'account.preferences_changed':'Workspace settings updated',
  'account.mfa_enabled':'Two-factor authentication enabled',
  'account.mfa_disabled':'Two-factor authentication disabled',
  'account.mfa_recovered':'Account recovered with a backup code',
  'account.mfa_setup':'Authenticator setup started',
  'account.backup_used':'Used a backup code',
  'account.mfa_failed':'Two-factor verification failed'
};
const historyFilters = {all:'All activity',security:'Account & security',profiles:'Profiles'};
let activityPage;
function resetHistory(events={}) {
  activity = events.activity || [];
  activityPage = {category:'all', cursors:[null], next:events.nextCursor || null};
}
function activityLabel(action) {
  if(Object.hasOwn(historyAdditionalLabels,action))return historyAdditionalLabels[action];
  return Object.hasOwn(eventLabels,action)?eventLabels[action]:'Account activity';
}
function historyTime(value) {
  const d=new Date(value);
  return value&&Number.isFinite(d.valueOf())?d.toISOString():'';
}
function historyCsvCell(value) {
  const text=String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ');
  const safe=/^[\s\u200b-\u200f\ufeff]*[=+\-@＝＋－＠]/u.test(text)?"'"+text:text;
  return '"'+safe.replaceAll('"','""')+'"';
}
function activityCsv(rows) {
  const values=[['Event ID','Time (UTC)','Event'],...rows.map(item=>[
    item.id,historyTime(item.created_at),activityLabel(item.action)
  ])];
  return '\ufeff'+values.map(row=>row.map(historyCsvCell).join(',')).join('\r\n')+'\r\n';
}
function saveActivityPage() {
  if(!activity.length||!me)return;
  const link=document.createElement('a');
  const file=new Blob([activityCsv(activity)],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(file);
  link.href=url;
  link.download=`MultiProfile-${activityPage.category}-page-${activityPage.cursors.length}.csv`;
  document.body.appendChild(link);
  link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function activityView() {
  if(!activityPage)resetHistory({activity});
  const page=activityPage.cursors.length;
  const category=activityPage.category;
  const entries=activity.map(row=>{
    const timestamp=historyTime(row.created_at);
    const time=timestamp?new Date(timestamp).toLocaleString(undefined,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'}):'Time unavailable';
    const symbol=row.action.startsWith('profile.')?'profiles':row.action.startsWith('device.')?'devices':'account';
    return `<li><div>${svg(symbol)}<strong>${esc(activityLabel(row.action))}</strong></div>
      <time ${timestamp?'datetime="'+timestamp+'"':''}>${esc(time)}</time></li>`;
  }).join('');
  return `<section class="history-panel" aria-label="Activity history">
    <div class="history-toolbar">
      <label>Show <select class="field" id="history-category" aria-label="Activity category">
        ${Object.entries(historyFilters).map(([key,label])=>`<option value="${key}" ${category===key?'selected':''}>${esc(label)}</option>`).join('')}
      </select></label>
      <button class="btn ghost" type="button" data-history="refresh">${svg('refresh')} Refresh</button>
      <button class="btn" type="button" data-history="export" ${activity.length?'':'disabled'}>${svg('download')} Export page CSV</button>
    </div>
    <p class="hint">Times are shown in your time zone. The CSV includes only this page, with times in UTC.</p>
    ${entries?`<ol class="history-events">${entries}</ol>`:'<p class="empty">No events on this page. Refresh to see recent activity.</p>'}
    <div class="history-toolbar">
      <button class="btn ghost" type="button" data-history="newer" ${page>1?'':'disabled'}>Newer</button>
      <span role="status">Page ${page} · ${activity.length} ${activity.length===1?'event':'events'}</span>
      <button class="btn ghost" type="button" data-history="older" ${activityPage.next?'':'disabled'}>Older</button>
    </div>
  </section>`;
}
function bindHistory() {
  const panel=document.querySelector('.history-panel');
  if(!panel)return;
  const picker=panel.querySelector('#history-category');
  const button=name=>panel.querySelector('[data-history="'+name+'"]');
  const update=async (direction,category=activityPage.category)=>{
    if(pending||!me)return;
    let cursors=activityPage.cursors.slice();
    if(direction==='older'&&activityPage.next)cursors.push(activityPage.next);
    else if(direction==='newer'&&cursors.length>1)cursors.pop();
    else cursors=[null];
    const params=new URLSearchParams({category});
    if(cursors.at(-1))params.set('cursor',cursors.at(-1));
    const stamp=++revision;
    pending=true;panel.inert=true;panel.setAttribute('aria-busy','true');
    try{
      const events=await api('/api/account/activity?'+params);
      if(stamp!==revision||!me||view!=='activity'||!panel.isConnected)return;
      activity=events.activity;
      activityPage={category,cursors,next:events.nextCursor||null};
      flash('');
      const control=document.querySelector('[data-history="'+direction+'"]');
      const focus=control&&!control.disabled?control:document.getElementById('history-category');
      focus?.focus({preventScroll:true});
      document.querySelector('.history-panel')?.scrollIntoView({block:'start'});
    }catch(err){
      picker.value=activityPage.category;
      if(stamp===revision||!me)failure(err);
    }finally{panel.inert=false;panel.removeAttribute('aria-busy');pending=false;}
  };
  picker.onchange=()=>void update('category',picker.value);
  for(const key of ['refresh','older','newer'])button(key).onclick=()=>void update(key);
  button('export').onclick=saveActivityPage;
}
