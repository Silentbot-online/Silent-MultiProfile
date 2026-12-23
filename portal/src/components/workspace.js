let devices=[], archived=[], activity=[], archiveMode=false, queryText='', deviceFilter='', confirmAction='', pending=false, revision=0;
const sections={overview:'Overview',profiles:'Profiles',devices:'Devices',browsers:'Browsers',team:'Team',account:'Account',activity:'Activity',settings:'Settings',admin:'Administration'};
const route=id=>id==='overview'?'/dashboard':'/dashboard/'+id;
const dashboardRoutes=Object.keys(sections).map(route);
const paths={
  team:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0 M16 4a3 3 0 0 1 0 6 M18 14q4 1 4 5v2',
  guide:'M12 6C9 3 5 3 2 4v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-3-1-7-1-10 2Zm0 0v15',
  connection:'M3 9a14 14 0 0 1 18 0M6 13a9 9 0 0 1 12 0M9 17a4.5 4.5 0 0 1 6 0M12 20h.01',
  key:'M14 8V6a4 4 0 0 0-8 0v4M5 10h10a2 2 0 0 1 2 2v8H3v-8a2 2 0 0 1 2-2ZM10 14v2',
  overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  profiles:'M12 3 2 8l10 5 10-5-10-5Z M2 12l10 5 10-5 M2 16l10 5 10-5',
  download:'M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5',
  browsers:'M12 2a10 10 0 1 0 .001 20A10 10 0 1 0 12 2 M2 12h20 M12 2c-6 6-6 14 0 20 6-6 6-14 0-20',
  devices:'M12 17H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2 M6 21h6 M9 17v4 M16 10h6v11h-6z',
  account:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a7 6 0 0 1 7-6h2a7 6 0 0 1 7 6v2',
  activity:'M3 12a9 9 0 1 1 3 6.7 M3 5v7h6 M12 7v5l3 2',
  settings:'M4 6h7m4 0h5M4 12h2m4 0h10M4 18h10m4 0h2 M15 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M10 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M18 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  admin:'M12 2 3 6v5q1 8 9 11 8-3 9-11V6l-9-4Z M8 12l3 3 5-6',
  phone:'M6 2h12v20H6Z M11 19h2',tablet:'M4 2h16v20H4Z M11 19h2',
  computer:'M2 4h20v13H2Z M8 21h8 M12 17v4',
  logout:'M10 3H4v18h6 M9 12h13 M16 6l6 6-6 6',
  open:'M9 5H4v15h15v-5 M10 14 21 3 M13 3h8v8',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6',
  plus:'M4 12h16M12 4v16',refresh:'M3 10a9 9 0 0 1 16-4l2 3 M21 4v5h-5 M21 14a9 9 0 0 1-16 4l-2-3 M3 20v-5h5',
  right:'M5 12h14 M13 6l6 6-6 6'
};
function svg(id){return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]||paths.computer}"/></svg>`;}
const localTime=t=>t?new Date(t).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Not recorded';
const sessionHere=()=>devices.find(d=>d.current);
const profileFor=d=>profiles.find(p=>Number(p.id)===d?.profileId);
const brandLink=`<a class="brand" href="/dashboard" aria-label="Silent MultiProfile dashboard"><img class="brand-mark" src="/logo.svg" width="38" height="38" alt=""><span>Silent MultiProfile<small>WORKSPACE PORTAL</small></span></a>`;
function linkTo(id,label=sections[id]){
  return `<a href="${route(id)}" data-nav="${id}" ${view===id?'aria-current="page"':''}>${svg(id)}<span>${esc(label)}</span></a>`;
}
function sidebar(){
  const admin=me.role==='admin';
  return `<a href="#workspace-title" class="db-skip">Skip to content</a>
    <aside class="sidebar">${brandLink}
    <nav class="nav ${admin?'db-admin':'db-member'}" aria-label="Workspace">
      <span class="db-label" aria-hidden="true">Workspace</span>
      ${['overview','profiles','devices','browsers'].map(k=>linkTo(k)).join('')}
      <span class="db-label" aria-hidden="true">Personal</span>
      ${['team','account','activity','settings'].map(k=>linkTo(k)).join('')}
      ${admin?linkTo('admin','Admin'):''}
    </nav>
    <button type="button" id="wb-help" class="wb-guide" aria-label="Workspace guide">${svg('guide')}<span><span class="wb-wide">Workspace </span>Guide</span>${svg('right')}</button>
    <div class="sidebar-bottom"><span class="avatar" aria-hidden="true">${esc(Array.from(me.name||'U')[0].toUpperCase())}</span><span><strong>${esc(me.name)}</strong><small>${esc(me.email)}</small></span></div></aside>`;
}
// Same-page links keep form values and keyboard focus within the signed-in view.
function sectionLinks(id){
  let links;
  if(id==='devices'){
    links=[['device-sessions','devices','Sign-ins'],['network','connection','IP check']];
    if(hasAddon('layout'))links.push(['layout-check','overview','Layout']);
    links.push(['add-device','phone','Mobile setup']);
  }else if(id==='account'){
    links=[['account-details','account','Details'],['password-settings','key','Password'],['mfa-settings','admin','Two-factor']];
  }else if(id==='browsers'){
    links=[['launch-plan','profiles','Launch options'],['catalog','browsers','Browsers'],['emulators','phone','Mobile setup']];
  }else return '';
  return `<nav class="ws-jump db-jump" aria-label="${sections[id]} sections">${links.map(([target,icon,label])=>
    `<a href="#${target}">${svg(icon)}${label}</a>`).join('')}</nav>`;
}
function safeHome(value){
  try{const u=new URL(value);if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)return u.href;}catch{}
  return '';
}
// Never add user or profile identifiers to the start URL.
const profileStartURL='https://multiprofile.silentbot.online/start';
function profileHome(value){
  return value?safeHome(value):'/start';
}
function desktopPortal(){
  return typeof window!=='undefined'&&window.__SMP_DESKTOP__===true&&
    (location.origin==='https://multiprofile.silentbot.online'||
      (location.protocol==='http:'&&['localhost','127.0.0.1'].includes(location.hostname)));
}
function nativeLauncher(){
  return desktopPortal()&&window.__SMP_NATIVE_LAUNCH__===true;
}
// Stored only in this page session. A different account gets the embedded default.
const launchChoices=new Map();
function preferEmbedded(){
  if(!nativeLauncher())return false;
  const owner=String(me?.id||'');
  if(launchChoices.has(owner))return launchChoices.get(owner)==='embedded';
  try{return sessionStorage.getItem('launch.mode.'+owner)!=='installed';}catch{return true;}
}
function chooseLaunchMode(value){
  const owner=String(me?.id||'');
  const mode=value==='installed'?'installed':'embedded';
  launchChoices.set(owner,mode);
  try{sessionStorage.setItem('launch.mode.'+owner,mode);}catch{}
}
function selectedBrowser(p){
  return nativeLauncher()&&nativeBrowsers.includes(p.browser)?p.browser:'';
}
function desktopProfileMessage(owner,p,embedded=false){
  if(!Number.isSafeInteger(owner)||owner<1||!Number.isSafeInteger(p?.id)||p.id<1)return '';
  const url=p.homepage?safeHome(p.homepage):profileStartURL;
  if(!url)return '';
  const parsed=new URL(url);
  for(const key of [...parsed.searchParams.keys(),...new URLSearchParams(parsed.hash.slice(1).split('?').pop()).keys()]){
    if(/^(?:password|passwd|pwd|pass|secret|token|access_token|refresh_token|id_token|api[_-]?key|auth|session(?:_?id)?|cookies?|verify|reset)$/i.test(key))return '';
  }
  const browser=embedded?'':selectedBrowser(p);
  if(browser)return 'open:'+owner+':'+p.id+':'+browser+':'+url;
  return 'profile:'+owner+':'+p.id+':'+url;
}
function desktopProfileButton(p,compact=false,embedded=false){
  const browser=embedded?'':selectedBrowser(p);
  const label=browser?'Open in '+browser:'Open in app';
  const title=browser?label+' on this PC in a separate window':'Open in app using Edge WebView2';
  return `<button type="button" class="${compact?'pt-play':'btn launch'}" data-open-profile="${Number(p.id)}"${embedded?' data-embedded="true"':''} aria-label="${label}: ${esc(p.name)}" title="${title}">${compact?svg('right'):label+' '+svg('open')}</button>`;
}
async function openDesktopProfile(id,embedded=false){
  if(!desktopPortal()||!me||pending)return;
  const owner=Number(me.id);
  const selected=profiles.find(p=>Number(p.id)===id);
  if(!selected)return failure(Error('Refresh your profiles and select a saved profile.'));
  pending=true;
  try{
    const [account,list]=await Promise.all([api('/api/me'),api('/api/profiles')]);
    const latest=list.profiles.find(p=>Number(p.id)===id);
    if(!me||Number(me.id)!==owner||Number(account.user.id)!==owner||!latest||
        latest.homepage!==selected.homepage||latest.name!==selected.name||latest.browser!==selected.browser||
        latest.os!==selected.os||latest.device_type!==selected.device_type){
      throw Error('This profile changed. Refresh the workspace and review it before opening.');
    }
    const message=desktopProfileMessage(owner,{id,homepage:latest.homepage,browser:latest.browser},embedded);
    if(!message)throw Error('Choose a public web address without credentials or private codes, or leave the homepage empty.');
    if(!window.chrome?.webview?.postMessage)throw Error('The desktop connection is unavailable. Reopen Silent MultiProfile.');
    window.chrome.webview.postMessage(message);
    const status=document.getElementById('status');
    if(status)status.textContent='Requested '+latest.name+(message.startsWith('open:')?' in '+latest.browser+'. Check the Windows status bar for details.':' in the app using Edge WebView2.');
  }catch(ex){failure(ex);}
  finally{pending=false;}
}
function webProfileButton(p,compact=false){
  const id=Number(p?.id);
  if(!Number.isSafeInteger(id)||id<1||!profileHome(p.homepage))return '';
  const label='Open profile in installed app';
  return `<button type="button" class="${compact?'pt-play':'btn launch'}" data-profile-web="${id}" aria-label="${label}: ${esc(p.name)}" title="${label}">${compact?svg('right'):label+' '+svg('open')}</button>`;
}
function openLink(p){
  if(!p)return '';
  if(desktopPortal())return desktopProfileButton(p,false,preferEmbedded());

  return webProfileButton(p);
}
const button=(op,label,id='',cls='ghost')=>`<button type="button" class="btn ${cls}" data-op="${op}" data-id="${esc(id)}">${label}</button>`;
function confirmButton(op,id,label,question){
  return confirmAction===op+':'+id?`<div class="confirm"><span>${question}</span>${button('yes-'+op,'Confirm',id,'danger')}${button('cancel','Cancel')}</div>`:button(op,label,id,'soft-danger');
}
function options(items,value=''){
  return items.map(x=>`<option value="${esc(x)}" ${x===value?'selected':''}>${esc(x==='iOS'||x==='MacOS'?prettyOS(x):x.charAt(0).toUpperCase()+x.slice(1))}</option>`).join('');
}
const deviceTypes=['desktop','laptop','tablet','phone'];
const platforms=['Windows','MacOS','Linux','Android','iOS','ChromeOS'];
const browsers=['Chrome','Edge','Firefox','Safari','Brave','Opera','Samsung Internet'];
