// Display coarse, browser-reported details locally. Never submit them with the IP request.
function startEnvironment(ua,brands=[]){
  const matches=text=>brands.some(item=>item.brand===text);
  const browser=matches('Brave')||/Brave\//.test(ua)?'Brave':
    /(?:OPR|OPiOS|Opera)\//.test(ua)||matches('Opera')?'Opera':
    /(?:Edg|EdgiOS|EdgA)\//.test(ua)||matches('Microsoft Edge')?'Microsoft Edge':
    /(?:Firefox|FxiOS)\//.test(ua)?'Firefox':
    /SamsungBrowser\//.test(ua)?'Samsung Internet':
    /; wv\)/.test(ua)?'Android WebView':
    /CriOS\//.test(ua)||matches('Google Chrome')?'Google Chrome':
    /Chrom(?:ium|e)\//.test(ua)?'Chromium browser':
    /Safari\//.test(ua)?'Safari':'Browser not identified';
  const os=/Android/.test(ua)?'Android':/iPad|iPhone|iPod/.test(ua)?'iOS or iPadOS':
    /Windows/.test(ua)?'Windows':/CrOS/.test(ua)?'ChromeOS':/Macintosh/.test(ua)?'macOS':
    /Linux/.test(ua)?'Linux':'Unavailable';
  const kind=/iPad|Tablet/.test(ua)||(/Android/.test(ua)&&!/Mobile/.test(ua))?'Tablet':
    /Mobile|iPhone|iPod/.test(ua)?'Mobile':os==='Unavailable'?'Unavailable':'Desktop';
  return {browser,os,kind};
}
const screenTargets=[['Compact phone',320,640],['Phone',390,844],['Large phone',430,932],['Tablet',768,1024],['Desktop',1366,768]];
function compareScreen(index,rotated,width,height){
  const [name,x,y]=screenTargets[index];
  const [w,h]=rotated?[y,x]:[x,y];
  const delta=(actual,target)=>actual===target?'matched':Math.abs(actual-target)+' px '+(actual>target?'over':'under');
  return name+' · '+w+' × '+h+' px — '+(width===w&&height===h?'Exact match':'Width '+delta(width,w)+' · Height '+delta(height,h));
}
function showStart(){
  const main=document.querySelector('.public-site main');
  const env=startEnvironment(navigator.userAgent||'',navigator.userAgentData?.brands||[]);
  let zone;
  try{zone=Intl.DateTimeFormat().resolvedOptions().timeZone;}catch{}
  const info=[['Browser',env.browser],['Operating system',env.os],['Device type',env.kind],
    ['Window size',''],['Language',navigator.language],['Time zone',zone]];
  document.title='Connection & device | Silent MultiProfile';
  main.innerHTML=`<div class="wrap mp-start">
    <header><div class="subtitle">Browser start page</div><h1>Connection &amp; device</h1>
    <p>Check the connection and browser you’re using right now.</p></header>
    <div class="start-grid">
      <section class="start-network" aria-labelledby="start-connection">
        <h2 id="start-connection">${svg('browsers')} Connection</h2>
        <div class="start-caption">IP address seen by this site</div>
        <div id="start-ip" dir="ltr">Checking…</div>
        <div id="start-checked" role="status"></div>
        <div class="start-tools">
          <button id="start-refresh" type="button">${svg('refresh')} Refresh</button>
          <button id="start-copy" type="button" disabled>Copy IP</button>
          <button id="start-mask" type="button" disabled>Hide IP</button>
        </div>
        <p id="start-source"></p>
      </section>
      <section class="start-device" aria-labelledby="start-client">
        <h2 id="start-client">${svg('devices')} This device</h2>
        <dl>${info.map(([label,value])=>`<div><dt>${label}</dt><dd${label==='Window size'?' id="start-size"':''}>${esc(value||'Unavailable')}</dd></div>`).join('')}</dl>
        <p>Details come from your browser. Embedded views can report the name of their browser engine.</p>
      </section>
    </div>
    <details class="screen-compare">
      <summary>Compare preview sizes</summary>
      <p>In the Windows app, open a profile in This app, choose a Preview size and compare the result here. Your browser reports the visible area in CSS pixels.</p>
      <div class="start-tools"><label>Layout <select id="start-target">${screenTargets.map(([title,x,y],i)=>`<option value="${i}" ${i===1?'selected':''}>${title} · ${x} × ${y}</option>`).join('')}</select></label>
      <button id="start-turn" type="button" aria-pressed="false">Rotate target</button>
      <button id="start-reset" type="button">Reset target</button></div>
      <output id="start-diff" for="start-target"></output>
      <p>Rotation changes the comparison target only. Use Rotate in the Windows preview to resize the web page.</p>
    </details>
    ${recorderPanel()}
    <aside><div><h2>Choose what opens next time</h2>
    <p>In Profiles, edit the homepage to open your own URL. Clear it to return here on launch.</p></div>
    <a href="/dashboard/profiles">Manage profiles ${svg('right')}</a></aside>
    <nav aria-label="Start page shortcuts"><a href="/dashboard/devices#network">Device settings</a><a href="/downloads">Get the apps</a><a href="/#roadmap">Roadmap</a></nav>
    </div>`;
  const field=id=>main.querySelector('#start-'+id);
  const target=field('target'),turn=field('turn');
  let rotated=false;
  const updateSize=()=>{
    field('size').textContent=window.innerWidth+' × '+window.innerHeight+' px';
    turn.setAttribute('aria-pressed',String(rotated));
    field('diff').textContent=compareScreen(Number(target.value),rotated,window.innerWidth,window.innerHeight);
  };
  const recorder=bindPreviewRecorder(main,{
    read:()=>({target:Number(target.value),rotated}),
    apply:state=>{target.value=String(state.target);rotated=state.rotated;updateSize();},
    lock:locked=>{target.disabled=turn.disabled=field('reset').disabled=locked;},
    show:()=>{target.closest('details').open=true;}
  });
  target.onchange=()=>{rotated=false;updateSize();recorder.capture();};
  turn.onclick=()=>{rotated=!rotated;updateSize();recorder.capture();};
  field('reset').onclick=()=>{target.value='1';rotated=false;updateSize();recorder.capture();};
  updateSize();window.addEventListener('resize',updateSize);
  const ip=field('ip'),status=field('checked'),copy=field('copy'),refresh=field('refresh'),mask=field('mask');
  const messages={
    peer:'This is the address seen by the portal. Other sites may see a different connection.',
    relay:'Reported by the hosting relay. This may be a gateway address shared by several devices.',
    local:'Only a local address is visible. This check cannot determine your public IP.'
  };
  let value='',hidden=false,lastCheck='';
  const paint=()=>{
    ip.textContent=!value?'Unavailable':hidden?'Hidden':value;
    mask.textContent=hidden?'Show IP':'Hide IP';
    mask.disabled=!value;
    copy.disabled=!value||hidden||!navigator.clipboard?.writeText;
    status.textContent=lastCheck;
  };
  async function check(){
    if(refresh.disabled)return;
    refresh.disabled=mask.disabled=copy.disabled=true;
    value='';ip.textContent='Checking…';status.textContent='Contacting the portal…';
    field('source').textContent='';
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),12000);
    try{
      const res=await fetch('/api/connection',{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal});
      if(!res.ok)throw Error('Unavailable');
      const report=await res.json();
      if(!['peer','relay','local'].includes(report.source)||typeof report.address!=='string'||!/^([0-9a-f:.]){2,45}$/i.test(report.address))throw Error('Unavailable');
      value=report.address;
      lastCheck=(value.includes(':')?'IPv6':'IPv4')+' · Checked at '+new Date().toLocaleTimeString();
      field('source').textContent=messages[report.source];
    }catch{
      lastCheck='No address received';
      field('source').textContent='Check your network and select Refresh to try again. Your browser details are still available.';
    }finally{
      clearTimeout(timer);refresh.disabled=false;paint();
    }
  }
  mask.onclick=()=>{hidden=!hidden;paint();};
  copy.onclick=async()=>{
    if(hidden||!value)return;
    const current=value;
    try{await navigator.clipboard.writeText(current);if(!hidden&&current===value)status.textContent='IP copied · '+lastCheck;}
    catch{if(!hidden&&current===value)status.textContent='Select the address to copy it manually.';}
  };
  refresh.onclick=check;
  window.addEventListener('pageshow',event=>{if(event.persisted)void check();});
  void check();
}
