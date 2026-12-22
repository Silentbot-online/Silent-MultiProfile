// Public tour runs only on examples. It never fetches a visitor's account or sessions.
const showcaseViews=['overview','profiles','devices','browsers','account','activity','settings','admin'];
function showcaseScreen(key){
  const profiles=[
    ['computer','Studio','Windows laptop','Edge'],
    ['phone','Research','Android phone','Chrome'],
    ['tablet','Reading','iPad','Safari']
  ];
  const devices=[
    ['computer','Office laptop','Edge on Windows','This device'],
    ['phone','Personal phone','Chrome on Android','Research']
  ];
  const events=[
    ['profiles','Profile selected','Studio','10:32'],
    ['phone','Device renamed','Personal phone','10:29'],
    ['account','Signed in','Office laptop','10:23']
  ];
  const views={
    overview:['Welcome, Sam.','See your profiles and signed-in browsers at a glance.','Saved profiles',profiles],
    profiles:['Profiles','Group your work by project and choose a browser for each profile.','Browser preferences',profiles],
    devices:['Devices','Assign profiles to your sign-ins and review which devices have access.','Signed-in browsers',devices],
    browsers:['Browsers','Find the setup instructions for your browser and operating system.','Browser guides',[
      ['browsers','Google Chrome','Windows and Android','Setup'],
      ['browsers','Microsoft Edge','Windows and macOS','Setup'],
      ['browsers','Mozilla Firefox','Windows and Linux','Setup']
    ]],
    account:['Account','Review your sign-in methods and keep recovery options up to date.','Account security',[
      ['account','Sam','Display name','Member'],
      ['admin','Email address','Account verification','Verified'],
      ['phone','Two-step verification','Authenticator app','Enabled']
    ]],
    activity:['Activity','Check your recent sign-ins, profile changes and device updates.','Recent activity',events],
    settings:['Settings','Choose how your workspace looks and what to include in exports.','Preferences',[
      ['overview','Layout density','Workspace','Comfortable'],
      ['profiles','Private profile exports','Hide notes and URLs','On'],
      ['settings','Profile review','Built-in add-on','On']
    ]],
    admin:['Administration','Administrators can review account totals and recent audit events.','Audit history',[
      ['profiles','profile.selected','Profile selected','10:32'],
      ['phone','device.renamed','Device renamed','10:29'],
      ['account','account.login','Signed in','10:23']
    ]]
  };
  const [heading,summary,caption,rows]=views[key];
  const stats=key==='overview'?[['Profiles',profiles.length],['Signed-in browsers',devices.length],['Account','Verified']]:
    key==='admin'?[['Total accounts',1],['Saved profiles',profiles.length],['Security','Audit enabled']]:null;
  return `<div class="tour-heading"><h3><small>Silent MultiProfile </small>${key==='overview'?'Overview':heading}</h3><p>${summary}</p>${svg(key)}</div>
    ${stats?`<dl>${stats.map(([title,value])=>`<div><dt>${title}</dt><dd>${value}</dd></div>`).join('')}</dl>`:''}
    <h4>${caption}</h4>
    <ul>${rows.map(([id,name,detail,value])=>`<li><span>${svg(id)}</span><strong>${name}</strong><small>${detail}</small><b>${value}</b></li>`).join('')}</ul>`;
}

function showcaseMarkup(){
  return `<section class="mp-tour" id="showcase" aria-labelledby="tour-title"><div class="wrap">
    <div class="subtitle">Interactive tour</div>
    <h2 id="tour-title">Explore the dashboard</h2>
    <p>Choose a section to see how it works. This preview uses sample data.</p>
    <div class="tour-window">
      <div class="tour-titlebar"><img src="/silentbot.png" width="26" height="26" alt="">Silent MultiProfile<span>Preview</span></div>
      <div class="tour-rail" role="group" aria-label="Dashboard previews">
        ${showcaseViews.map(key=>`<button type="button" data-showcase-view="${key}" aria-pressed="${key==='overview'}" aria-controls="showcase-screen">${svg(key)}${key==='admin'?'Admin':esc(sections[key])}</button>`).join('')}
      </div>
      <div id="showcase-screen" aria-live="polite" aria-atomic="true">${showcaseScreen('overview')}</div>
    </div>
    <div class="tour-links"><a href="/dashboard">Open my dashboard ${svg('right')}</a><a href="#downloads">Get the apps ${svg('download')}</a><a href="#features">Explore six domains ${svg('profiles')}</a></div>
  </div></section>
  <section class="mp-get" id="downloads" aria-labelledby="apps-title"><div class="wrap">
    <div class="subtitle">Windows &amp; Android</div>
    <h2 id="apps-title">Take your profiles with you</h2>
    <p>Install the app and sign in with your existing account. Your saved profiles and settings follow you. Browser history stays on your device.</p>
    <div id="showcase-files" role="status">Checking available downloads…</div>
    <div class="tour-links"><a href="/downloads">Installation and update guide ${svg('right')}</a></div>
  </div></section>
  <section class="mp-road" id="roadmap" aria-labelledby="road-title"><div class="wrap">
    <div class="subtitle">Product roadmap</div>
    <h2 id="road-title">What’s next for Silent MultiProfile</h2>
    <ol>
      <li><strong>Available now</strong><h3>Profiles across devices</h3><p>Save browser choices, manage sign-ins and check your current connection on the <a href="/start">browser start page</a>.</p></li>
      <li><strong>Planned</strong><h3>Windows signing</h3><p>Sign the Windows installer with a verified publisher certificate and test updates on more PCs.</p></li>
      <li><strong>Under consideration</strong><h3>Shared workspaces</h3><p>Explore invitations, roles and revoking access to shared projects.</p></li>
    </ol>
  </div></section>`;
}

function showcaseDownloads(release){
  const targets=[
    ['windows-setup','Silent-MultiProfile-Setup-1.1.0.exe','Windows','computer','Windows x64','Unsigned preview','EXE'],
    ['android-apk','Silent-MultiProfile-1.1.0.apk','Android','phone','Android 9+','Signed preview','APK']
  ];
  if(release?.version!=='1.1.0'||!Array.isArray(release.files))return '';
  return targets.map(([kind,file,name,icon,platform,label,type])=>{
    const url='/downloads/'+file;
    const item=release.files.find(x=>x?.kind===kind&&x.version===release.version&&x.file===file&&x.url===url&&Number.isSafeInteger(x.bytes)&&x.bytes>0);
    if(!item)return '';
    return `<article class="tour-${icon}"><div>${svg(icon)}<h3>${platform}</h3><span>v${esc(item.version)}</span></div>
      <p>${label} · ${type} · ${Math.ceil(item.bytes/1024)} KB</p>
      <a download href="${url}">${svg('download')} Download for ${name}</a></article>`;
  }).join('');
}

async function bindShowcase(){
  const screen=document.getElementById('showcase-screen');
  const slot=document.getElementById('showcase-files');
  if(!screen||!slot)return;
  const controls=[...document.querySelectorAll('#showcase [data-showcase-view]')];
  for(const [i,button] of controls.entries()){
    button.onclick=()=>{
      if(button.getAttribute('aria-pressed')==='true')return;
      for(const other of controls)other.setAttribute('aria-pressed',String(other===button));
      screen.innerHTML=showcaseScreen(button.dataset.showcaseView);
    };
    button.onkeydown=e=>{
      if(e.altKey||e.ctrlKey||e.metaKey)return;
      const index=({ArrowLeft:i-1,ArrowUp:i-1,ArrowRight:i+1,ArrowDown:i+1,Home:0,End:controls.length-1})[e.key];
      if(!Number.isInteger(index))return;
      e.preventDefault();
      const next=controls[(controls.length+index)%controls.length];
      next.focus();next.click();
    };
  }
  let links='';
  try{links=showcaseDownloads(await api('/api/releases'));}catch{}
  slot.innerHTML=links||'<p>Unable to load installers. <a href="/downloads">Check downloads again</a></p>';
}
