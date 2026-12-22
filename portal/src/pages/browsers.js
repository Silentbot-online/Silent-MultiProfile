// This directory opens the publisher's own downloads. Only the local launcher checks this PC.
const browserCatalogue={
  Chrome:{
    color:'cyan',help:'Google Chrome',local:true,
    platforms:['Windows','MacOS','Linux','iOS','Android','ChromeOS'],
    url:'https://www.google.com/chrome/',
    android:'com.android.chrome',ios:'google-chrome/id535886823',
    guide:'https://support.google.com/chrome/answer/95414?hl=en',
    steps:'Open Help → About Google Chrome. Let Chrome check for updates and relaunch when prompted.'
  },
  Edge:{
    color:'sky',help:'Microsoft Edge',local:true,
    platforms:['Windows','MacOS','Linux','iOS','Android'],
    url:'https://www.microsoft.com/en-us/edge/download',
    android:'com.microsoft.emmx',ios:'microsoft-edge/id1288723196',
    guide:'https://support.microsoft.com/en-us/edge/microsoft-edge-update-settings',
    steps:'Open Settings and more → Help and feedback → About Microsoft Edge. Restart Edge if prompted.'
  },
  Firefox:{
    color:'orange',help:'Mozilla Firefox',local:true,
    platforms:['Windows','MacOS','Linux','iOS','Android'],
    url:'https://www.firefox.com/en-US/',
    android:'org.mozilla.firefox',ios:'firefox-fast-private-browser/id989804926',
    guide:'https://support.mozilla.org/en-US/kb/update-firefox-latest-release',
    linux:'https://support.mozilla.org/en-US/kb/install-firefox-linux',
    steps:'Open Help → About Firefox, or Firefox → About Firefox on Mac. Restart Firefox to finish the update.'
  },
  Safari:{
    color:'blue',help:'Apple Safari',platforms:['MacOS','iOS'],
    url:'https://support.apple.com/en-us/102665',
    steps:'Safari updates come with the operating system. Go to General → Software Update in Settings on iPhone or iPad, or System Settings on Mac.'
  },
  Brave:{
    color:'red',help:'Brave',local:true,
    platforms:['Windows','MacOS','Linux','iOS','Android'],
    url:'https://brave.com/download/',
    android:'com.brave.browser',ios:'brave-browser-search-engine/id1052879175',
    guide:'https://brave.com/latest/',linux:'https://brave.com/linux/',
    steps:'Choose About Brave in the browser menu to check for updates. Relaunch Brave when prompted.'
  },
  Opera:{
    color:'rose',help:'Opera',local:true,
    platforms:['Windows','MacOS','Linux','iOS','Android'],
    url:'https://www.opera.com/download',
    android:'com.opera.browser',ios:'opera-browser-with-vpn/id1411869974',
    guide:'https://help.opera.com/en/latest/crashes-and-issues/',
    steps:'Open the Opera menu and choose Update & Recovery. Check for updates and restart Opera if prompted.'
  },
  'Samsung Internet':{
    color:'purple',help:'Samsung Browser',platforms:['Windows','Android'],
    url:'https://browser.samsung.com/',
    guide:'https://developer.samsung.com/browser/release-note/windows-release-note.html',
    android:'com.sec.android.app.sbrowser',
    steps:'Compare your Windows version of Samsung Browser with the release notes. Use Samsung’s download page to get the latest build.'
  }
};
const chromeOSHelp='https://support.google.com/chromebook/answer/177889?hl=en';
function browserSource(name,system){
  const v=Object.hasOwn(browserCatalogue,name)?browserCatalogue[name]:null;
  if(!v||!v.platforms.includes(system))return null;
  if(system==='ChromeOS')return {label:'Check ChromeOS updates',url:chromeOSHelp};
  if(name==='Safari')return {label:'Update Safari',url:v.url};
  if(system==='Android')return {label:'Google Play',url:'https://play.google.com/store/apps/details?id='+v.android};
  if(system==='iOS')return {label:'App Store',url:'https://apps.apple.com/us/app/'+v.ios};
  return {label:'Get '+v.help,url:system==='Linux'&&v.linux?v.linux:v.url};
}
function browserUpdate(name,system){
  const v=browserCatalogue[name];
  if(name==='Safari')return {steps:v.steps,url:v.url,label:'Apple update guide'};
  if(system==='ChromeOS')return {steps:'Go to Settings → About ChromeOS → Check for updates. Restart your Chromebook if prompted.',url:chromeOSHelp,label:'ChromeOS update guide'};
  if(system==='Android')return {steps:'Open the listing on your Android device. Choose Update if available. If you installed from another store, check there instead.',url:'https://support.google.com/googleplay/answer/113412?hl=en',label:'Google Play update guide'};
  if(system==='iOS')return {steps:'Open the App Store on your iPhone or iPad. Tap your account picture and check for available app updates.',url:'https://support.apple.com/en-us/102629',label:'App Store update guide'};
  if(system==='Linux')return {steps:'For a package installation, use your distribution’s software updater. For a manual installation, follow the publisher’s instructions.',url:v.linux||v.guide,label:v.linux?'Linux installation guide':'Publisher help'};
  return {steps:v.steps,url:v.guide,label:name==='Samsung Internet'?'Windows release notes':name==='Brave'?'Brave release notes':'Update guide'};
}
const vendorLink=(source,css='')=>source?`<a class="vendor-link ${css}" href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.label)} ${svg('open')}</a>`:'';
const prettyOS=name=>name==='MacOS'?'macOS':name;
const profileID=id=>'P-'+String(id).padStart(4,'0');
const deviceID=d=>'S-'+String(d.id).replace(/^smp:/,'').slice(0,8).toUpperCase();
function deviceName(d){
  return (d.current?'This session · ':'')+(d.label||d.browser+' on '+d.system)+' · '+deviceID(d);
}
function deviceChoices(id=''){
  return devices.map(d=>`<option value="${esc(d.id)}" ${id===d.id?'selected':''}>${esc(deviceName(d))}</option>`).join('');
}
function profileChoices(val){
  return profiles.map(p=>`<option value="${Number(p.id)}" ${Number(val)===Number(p.id)?'selected':''}>${profileID(p.id)} · ${esc(p.name)} · ${esc(p.browser)}</option>`).join('');
}
function pinForm(d){
  if(!profiles.length&&!d.profileId)return '<a class="setup-link" href="/dashboard/profiles">Create a profile first</a>';
  return `<form class="device-pin" data-form="pin" data-id="${esc(d.id)}">
    <label><span>Assigned profile</span><select name="profileId" class="field" aria-label="Assigned profile for ${esc(deviceName(d))}"><option value="">No profile</option>${profileChoices(d.profileId)}</select></label>
    <button class="btn ghost" type="submit">Save assignment</button></form>`;
}
async function assignProfile(id,profileId){
  if(!devices.some(d=>d.id===id))throw Error('Refresh the device list and choose an active session.');
  await api('/api/devices/'+id+'/profile',{method:'PUT',body:{profileId}});
}
const sourceForProfile=p=>browserSource(p.browser,p.os);
function quickSetup(p){
  const link=sourceForProfile(p);
  return `<details class="quick-setup"><summary>Browser &amp; device setup</summary>
    <div class="setup-inner"><p>${esc(p.browser)} · ${esc(prettyOS(p.os))} · ${esc(p.device_type)}</p>
    ${link?vendorLink(link):'<span>Choose a browser available on this platform under Edit.</span>'}
    <a class="setup-link" href="/dashboard/browsers?profile=${Number(p.id)}">Assign a device and see launch options ${svg('right')}</a></div></details>`;
}
function launchInstructions(p){
  if(!p)return '<p class="hint">Save a profile to choose a browser and assign a signed-in device.</p><a class="btn" href="/dashboard/profiles">Create a profile</a>';
  const link=sourceForProfile(p);
  const windows=p.os==='Windows'&&browserCatalogue[p.browser]?.local&&link;
  return `<div class="launch-plan">
      <div class="plan-summary"><span class="glyph">${svg(p.device_type)}</span><div><strong>${esc(p.name)}</strong>
      <span>${profileID(p.id)} · ${esc(p.browser)} · ${esc(prettyOS(p.os))} · ${esc(p.device_type)}</span></div></div>
      <p>${!link?'This browser and platform are not listed together. Edit the profile to choose a supported pair.':windows?'In the Windows launcher, sign in and refresh your profiles. Select this profile and check the installed browser before opening it. Each profile uses a separate local folder.':'On the target device, install or update this browser and sign into the portal there. Use Open tab from that browser. The tab shares its existing cookies.'}</p>
      <div class="setup-links">${vendorLink(link)}${windows?'<a class="setup-link" href="/downloads#launcher">Windows launcher</a>':''}
      <a class="setup-link" href="/dashboard/profiles">Manage profiles</a>${openLink(p)}</div></div>`;
}
function catalogMatches(system='',query=''){
  const term=query.trim().toLowerCase();
  return browsers.filter(name=>{
    const item=browserCatalogue[name];
    return (!system||item.platforms.includes(system))&&
      (name.toLowerCase().includes(term)||item.help.toLowerCase().includes(term));
  });
}
function catalogCount(count){
  return `${count} ${count===1?'browser':'browsers'}`;
}
function catalogRows(system='',query='',matches=catalogMatches(system,query)){
  if(!matches.length)return `<div class="browser-empty">
    <strong>No browsers found</strong>
    <p>Try another browser name or platform.</p>
    <button type="button" id="browser-clear">Clear filters</button></div>`;
  return matches.map(name=>{
    const item=browserCatalogue[name], os=system||item.platforms[0];
    const launcher=item.local&&os==='Windows';
    const update=browserUpdate(name,os);
    const stores=system||name==='Safari'?'':['Android','iOS'].map(mobile=>vendorLink(browserSource(name,mobile),'browser-store')).join('');
    const note=launcher?'Open profiles with the Windows launcher.':
      name==='Safari'?'Included with supported Apple devices.':
      os==='ChromeOS'?'Chrome updates with your Chromebook.':
      name==='Samsung Internet'?'Install Samsung Browser and open it manually on your device.':
      'Open the browser on your device and sign in to Silent MultiProfile.';
    return `<article class="vendor" data-browser="${esc(name)}">
      <div class="vendor-head"><span class="vendor-icon ${item.color}">${svg('browsers')}</span>
        <div><h3>${esc(item.help)}</h3><small>${item.platforms.map(prettyOS).join(' · ')}</small></div></div>
      <p>${esc(note)}</p>
      <div class="browser-actions">
        ${vendorLink(browserSource(name,os),'browser-get')}
        ${stores?`<div class="setup-links">${stores}</div>`:''}
        ${launcher?'<a class="setup-link browser-launcher" href="/downloads#launcher">Windows launcher '+svg('right')+'</a>':''}
      </div>
      <details class="browser-update"><summary>How to update</summary>
        <p>${esc(update.steps)}</p>${vendorLink(update,'browser-help')}
      </details></article>`;
  }).join('');
}
function catalog(system=''){
  const matches=catalogMatches(system);
  return `<section class="browser-catalog" id="catalog"><div class="browser-heading">
    <div><span class="kicker">Official downloads</span><h2>Choose a browser</h2></div>
    <div class="browser-filters">
      <label>Search browsers<span class="browser-searchbox">${svg('search')}<input class="field" type="text" role="searchbox" id="browser-search" placeholder="Name or publisher" autocomplete="off" spellcheck="false" aria-controls="vendor-grid"></span></label>
      <label>Platform<select class="field" id="system-filter" aria-controls="vendor-grid"><option value="">All platforms</option>${platforms.map(os=>`<option value="${os}" ${os===system?'selected':''}>${prettyOS(os)}</option>`).join('')}</select></label>
    </div></div>
    <p class="hint">Select your platform for installation and update instructions. Downloads open on the publisher’s site or in your app store. Availability depends on your device and region.</p>
    <span id="browser-count" role="status" aria-live="polite" aria-atomic="true">${catalogCount(matches.length)}</span>
    <div id="vendor-grid" class="vendor-grid">${catalogRows(system,'',matches)}</div></section>`;
}
function setupGuides(){
  const external=(url,label)=>vendorLink({url,label});
  return `<section id="emulators" class="setup-guides"><span class="kicker">Mobile testing</span><h2>Real devices and virtual devices</h2>
    <p class="hint">Choosing a phone in a profile saves a preference. To run mobile apps, start a virtual device or sign in on your phone.</p>
    <details><summary>Android Emulator</summary><p>Install Android Studio, open Device Manager, create a virtual phone or tablet and choose a system image. Start it from Device Manager or select a detected virtual device in the Windows launcher. Open the browser inside Android, then visit multiprofile.silentbot.online and sign in.</p><div class="setup-links">${external('https://developer.android.com/studio','Android Studio')}${external('https://developer.android.com/studio/run/managing-avds','Create a device')}</div></details>
    <details><summary>iPhone and iPad Simulator on a Mac</summary><p>Install Xcode on a supported Mac. Install the desired simulator runtime, start the simulator and open the portal in Safari.</p>${external('https://developer.apple.com/xcode/','Get Xcode')}</details>
    <details><summary>Preview a phone or tablet screen</summary><p>Use the responsive preview in your browser’s developer tools. It changes the test viewport and does not run a mobile operating system.</p><div class="setup-links">${external('https://developer.chrome.com/docs/devtools/device-mode/','Chrome')}${external('https://learn.microsoft.com/en-us/microsoft-edge/devtools/device-mode/','Edge')}${external('https://firefox-source-docs.mozilla.org/devtools-user/responsive_design_mode/','Firefox')}</div></details>
    <details><summary>Install the portal on your phone</summary><p>On iPhone or iPad, use Safari’s Share menu and choose Add to Home Screen. On Android, use the browser menu and choose Install app or Add to Home screen when available. Internet access is required.</p></details>
  </section>`;
}
function setupPage(){
  const requested=Number(new URLSearchParams(location.search).get('profile'));
  const pick=profiles.find(p=>Number(p.id)===requested)||profileFor(sessionHere())||profiles[0];
  return `<section class="card pairing"><span class="kicker">Profile setup</span><h2>Choose a profile and device</h2>
    <p class="hint">Assign one saved profile to each signed-in session. Refresh the launcher or the portal on that device to see changes. Assignment never starts software remotely.</p>
    ${pick?`<form data-form="assign" class="pairing-fields">
      <label>Browser profile<select class="field" id="profile-pick" name="profileId">${profileChoices(pick.id)}</select></label>
      <label>Signed-in device<select class="field" name="sessionId" id="session-pick">${deviceChoices(sessionHere()?.id)}</select></label>
      <button type="submit" class="btn">Assign profile</button></form>`:''}
    <div id="launch-plan">${launchInstructions(pick)}</div></section>
    <div class="download-banner">${svg('computer')}<div><strong>Silent MultiProfile for Windows</strong><p>Check installed browsers and open profiles on this computer.</p></div><a class="btn ghost" href="/downloads">Downloads &amp; updates</a></div>
    ${catalog(platforms.includes(pick?.os)?pick.os:'')}${setupGuides()}`;
}
function bindCatalog(){
  const os=document.getElementById('system-filter');
  if(!os)return;
  const input=document.getElementById('browser-search');
  const grid=document.getElementById('vendor-grid');
  const count=document.getElementById('browser-count');
  const refresh=()=>{
    const matches=catalogMatches(os.value,input.value);
    grid.innerHTML=catalogRows(os.value,input.value,matches);
    count.textContent=catalogCount(matches.length);
    const clear=document.getElementById('browser-clear');
    if(clear)clear.onclick=()=>{
      input.value='';
      os.value='';
      refresh();
      input.focus();
    };
  };
  os.onchange=refresh;
  input.oninput=refresh;
  input.onkeydown=event=>{
    if(event.key==='Escape'&&input.value){
      event.preventDefault();
      input.value='';
      refresh();
    }
  };
  const select=document.getElementById('profile-pick');
  if(select)select.onchange=()=>{
    const pick=profiles.find(p=>String(p.id)===select.value);
    document.getElementById('launch-plan').innerHTML=launchInstructions(pick);
    if(pick)history.replaceState({},'','/dashboard/browsers?profile='+Number(pick.id));
    os.value=platforms.includes(pick?.os)?pick.os:'';
    input.value='';
    refresh();
  };
}
function downloadPanel(release){
  const find=kind=>release.files.find(file=>file.kind===kind);
  const setup=find('windows-setup'),portable=find('windows-preview'),source=find('windows-source');
  const executable=setup||portable;
  const button=(file,label)=>file?`<div class="download-item">
    <a class="download-btn ${file===executable?'':'source'}" download href="${esc(file.url)}">${label} ${svg('download')}</a>
    <small>${file===setup?'EXE':'ZIP'} · ${Math.ceil(file.bytes/1024)} KB · v${esc(file.version)}</small>
    <details><summary aria-label="SHA-256 checksum for ${esc(file.title)}">SHA-256 checksum</summary>
      <code>${esc(file.file)}</code><code>${esc(file.sha256)}</code></details></div>`:'';
  const buttons=button(setup,'Download setup')+button(portable,'Portable ZIP')+button(source,'Download source');
  return `<div class="release-line"><span class="kicker">Windows${executable?' · Unsigned preview':''}</span><span class="version-tag">v${esc(release.version)}</span></div>
    <h2>Silent MultiProfile for Windows</h2>
    <p>Open saved profiles with Chrome, Edge, Firefox, Brave or Opera installed on this PC. Each profile uses a separate local folder. Requires .NET Framework 4.8 and a verified portal account.</p>
    ${executable?'<p class="unsigned">This Windows preview is unsigned. Verify the SHA-256 checksum and review the source before running it. If Windows blocks the app, leave protection enabled.</p>':''}
    <div class="download-items">${buttons||'<p>Downloads are unavailable. Please check again later.</p>'}</div>
    ${buttons?`<details><summary>Install and open a profile</summary><ol>
      ${setup?'<li>Choose <strong>Download setup</strong>. Run the verified EXE and select Install. Open Silent MultiProfile from the Start menu. Setup applies to your Windows account.</li>':''}
      ${portable?`<li>${setup?'For a portable copy instead, choose':'Choose'} <strong>Portable ZIP</strong>. Extract the ZIP to a folder you control, such as a folder on drive D. Open Silent-MultiProfile-Windows.exe.</li>`:''}
      ${!executable?'<li>Extract the source ZIP and follow its Windows build guide.</li>':''}
      <li>Sign in and complete two-step verification if enabled. <a href="/dashboard/profiles">Create a profile</a> in the portal or refresh your saved profiles in the app.</li>
      <li>Select the profile and an installed browser. If a browser is missing, <a href="#catalog">get it from the publisher</a> and choose <strong>Rescan browsers</strong>. Confirm the homepage, then choose <strong>Open browser</strong>.</li>
    </ol></details>`:''}
    ${executable?`<details><summary>Updates and removal</summary>
      <p>Check this page for updates. Compare the checksum of your original download, since a new build may keep the same version. Close the launcher before updating.</p>
      ${setup?'<p>Run the new setup file to update the installed app. To uninstall, open Windows Settings, choose Apps, find Silent MultiProfile in Installed apps and select Uninstall.</p>':''}
      ${portable?'<p>For a portable copy, extract the new ZIP into a fresh folder. Remove the old copy when you no longer need it.</p>':''}
      <p>Your browser data folders and account records stay in place.</p>
    </details>`:''}`;
}
async function showDownloads(){
  document.title='Downloads & updates | Silent MultiProfile';
  const main=document.querySelector('.public-site main');
  main.innerHTML=`<div class="wrap downloads"><section class="download-title"><span class="kicker">SilentBot workspace</span><h1>Downloads &amp; updates</h1>
    <p>Get the Windows launcher or choose a browser below, then <a href="/dashboard/browsers">connect it to a saved profile</a>.</p></section>
    <section class="launcher" id="launcher" aria-live="polite">Checking release files…</section>
    ${catalog()}${setupGuides()}</div>`;
  bindCatalog();
  const slot=document.getElementById('launcher');
  try{slot.innerHTML=downloadPanel(await api('/api/releases'));}
  catch{slot.innerHTML='<p>Unable to check downloads right now.</p><a href="/downloads">Try again</a>';}
  if(['#launcher','#catalog','#emulators'].includes(location.hash))document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
