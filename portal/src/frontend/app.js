const root=document.getElementById('root');
let me=null,profiles=[],view='overview',msg='',error=false;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=s=>`<span aria-hidden="true">${s}</span>`;
function csrf(){return (document.cookie.split('; ').find(s=>s.startsWith('__Host-smp_csrf='))||document.cookie.split('; ').find(s=>s.startsWith('smp_csrf='))||'').split('=').slice(1).join('=');}
async function api(endpoint,{method='GET',body}={}){
  const headers={'Accept':'application/json'};if(me)headers['X-Portal-Account']=String(me.id);
  if(method!=='GET'){headers['Content-Type']='application/json';headers['X-CSRF-Token']=csrf();}
  let resp;try{resp=await fetch(endpoint,{method,headers,credentials:'same-origin',body:body===undefined?undefined:JSON.stringify(body)});}catch{throw Error('Network unavailable');}
  let data;try{data=await resp.json();}catch{throw Error('Unexpected server response');}
  if(!resp.ok){
    const expired=resp.status===401&&me;
    if(expired){
      me=null;view='overview';profiles=[];devices=[];archived=[];activity=[];
      clearProfileView();
      closePortalGuide();
      notifyDesktopSignout();
      history.replaceState({},'','/login');
    }
    throw Object.assign(Error(expired?'Session expired. Sign in again.':data.error||'Request failed'),{status:resp.status});
  }
  return data;
}
function flash(message,isError=false){msg=message;error=isError;render();}
function notice(){return msg?`<div class="notice ${error?'error':''}" role="alert">${esc(msg)}</div>`:'';}
const modes={
  login:['Welcome back','Sign in to your Silent MultiProfile web dashboard.','Sign in','login'],
  register:['Create your account','We’ll email a one-time link and verification code.','Create account','register'],
  forgot:['Password recovery','Enter your email to request a password reset link and code.','Send reset link','forgot'],
  resend:['Email verification','Request a fresh verification link and code.','Resend verification','resend-verification'],
  verify:['Verify your email','Paste the code from your email to confirm your address.','Verify email','verify'],
  reset:['Choose a new password','Use a new password with at least 12 characters.','Reset password','reset']
};
let linkCode='';
function authScreen(mode='login'){
  const [title,description,submit,endpoint]=modes[mode];
  const signup=mode==='register', change=mode==='reset', login=mode==='login', proof=change||mode==='verify';
  const hasPassword=signup||login||change;
  document.title=title+' | Silent MultiProfile';
  root.innerHTML=`<main class="login-layout"><section class="login-visual"><a class="brand" href="/"><div class="brand-mark">S</div><span>Silent MultiProfile<small>WORKSPACE PORTAL</small></span></a><p class="eyebrow">Your secure control center</p><h1>Every workspace.<br/>One clear view.</h1><p>Manage your browser profile records and account preferences in a clean, secure online portal. Browser execution remains on authorized local environments.</p><div class="illustration" aria-hidden="true"><div class="block"></div><div class="block"></div><div class="block"></div></div></section>
    <section class="auth-panel"><div class="auth-box"><span class="eyebrow">ACCOUNT ACCESS</span>
    <h2>${title}</h2><p>${description}</p><div id="message" aria-live="polite">${notice()}</div>
    <form class="form" id="auth-form">
    ${signup?'<label>Full name<input class="field" name="name" autocomplete="name" minlength="2" maxlength="120" required></label>':''}
    ${proof?(linkCode?'':'<label>One-time code<input class="field" name="token" autocomplete="one-time-code" spellcheck="false" autocapitalize="none" maxlength="64" required></label>'):'<label>Email address<input class="field" type="email" name="email" maxlength="191" autocomplete="username" required></label>'}
    ${hasPassword?`<label>${login?'Password':'Password (12+ characters)'}<input class="field" type="password" name="password" minlength="${login?1:12}" maxlength="${login?256:72}" autocomplete="${login?'current-password':'new-password'}" required></label>`:''}
    ${signup||change?'<label>Confirm password<input class="field" type="password" name="confirmation" minlength="12" maxlength="256" autocomplete="new-password" required></label>':''}
    ${signup?'<label class="agree"><input type="checkbox" name="agree" required><span>I agree to the <a href="/terms" rel="noopener">Terms of Service</a> and have read the <a href="/privacy" rel="noopener">Privacy Policy</a>.</span></label>':''}
    <button class="btn" type="submit">${submit} <span aria-hidden="true">→</span></button></form>
    <div class="auth-links">${login?'<a href="/register">Create an account</a><a href="/forgot-password">Forgot password?</a><a href="/resend">Resend verification</a>':'<a href="/login">Back to sign in</a>'}
    ${mode==='resend'?'<a href="/verify-email">I have a code</a>':mode==='forgot'?'<a href="/reset-password">I have a code</a>':mode==='verify'?'<a href="/resend">Resend verification</a>':change?'<a href="/forgot-password">Request a new link</a>':''}</div>
    ${login?'<nav class="access-legal" aria-label="Terms and privacy"><a href="/terms" rel="noopener">Terms &amp; Conditions</a><span aria-hidden="true">&middot;</span><a href="/privacy" rel="noopener">Privacy Policy</a></nav>':''}
    <p class="small muted">© 2026 Silent MultiProfile · Secure access</p></div></section></main>`;
  root.querySelector('#auth-form').addEventListener('submit',async event=>{
    event.preventDefault();
    const form=event.currentTarget, btn=form.querySelector('[type=submit]');
    if(btn.disabled)return;
    const body=Object.fromEntries(new FormData(form));
    btn.disabled=true;
    try{
      if((signup||change)&&body.confirmation!==body.password)throw Error('Passwords do not match.');
      delete body.confirmation;
      if(proof)body.token=linkCode||body.token.trim().toLowerCase();
      const out=await api('/api/'+endpoint,{method:'POST',body});
      if((login||change)&&out.requiresSecondFactor===true){
        error=false;msg='';root.querySelector('#message').textContent='';
        promptSecondFactor(form,btn,change);
        return;
      }
      if(login||change)clearMfaChallenge(form);
      if(login){const dest=location.pathname==='/login'?new URLSearchParams(location.search).get('next'):null;location.replace(await signInTarget(dest));return;}
      error=false;
      linkCode='';
      msg=out.message||(change?'Password changed. Sign in with your new password.':'Email verified. Sign in to continue.');
      const next=signup||mode==='resend'?'verify':mode==='forgot'?'reset':'login';
      history.replaceState({},'',next==='verify'?'/verify-email':next==='reset'?'/reset-password':'/login');
      authScreen(next);
    }catch(ex){
      error=true;msg=ex.message;
      root.querySelector('#message').innerHTML=notice()+(signup&&ex.status===502?'<a href="/resend">Resend verification</a>':'');
      btn.disabled=false;
      const code=form.querySelector('[name=code]');
      if(code){code.value='';code.focus();}
    }
  });
}
function notifyDesktopSignout(){
  if(typeof desktopPortal==='function'&&desktopPortal()){
    try{window.chrome?.webview?.postMessage('signed-out');}catch{/* The native window may already be closing. */}
  }
}
/* dashboard code */
if(root&&document.addEventListener&&typeof window!=='undefined')bindPortalGuides();
const current=location.pathname.replace(/\/+$/,'')||'/';
const routes={'/login':'login','/register':'register','/forgot':'forgot','/forgot-password':'forgot','/resend':'resend','/resend-verification':'resend','/verify-email':'verify','/reset-password':'reset'};
const query=new URLSearchParams(location.search), fragment=new URLSearchParams(location.hash.slice(1));
const verify=fragment.get('verify')||query.get('verify')||(current==='/verify-email'&&query.get('token'));
const reset=fragment.get('reset')||query.get('reset')||(current==='/reset-password'&&query.get('token'));
if(current==='/login'&&query.get('changed')==='1'){msg='Password changed. Sign in again on each device.';history.replaceState({},'','/login');}
if(verify||reset){
  history.replaceState({},'',verify?'/verify-email':'/reset-password');
  linkCode=verify||reset;
  if(!/^[a-f0-9]{64}$/.test(linkCode)){linkCode='';error=true;msg='Invalid link. Paste your email code or request a new one.';}
  authScreen(verify?'verify':'reset');
}else if(routes[current])authScreen(routes[current]);
else if(current==='/start')showStart();
else if(current==='/downloads')void showDownloads();
else if(current==='/dashboard'||current.startsWith('/dashboard/'))void initialize();
else showPublicInfo();
function publicInfo(path){
  const pages={
  "/contact": [
    "Contact & support",
    "<p>For help with your account, profile records or a sign-in problem, contact SilentBot.</p><p><a href=\"mailto:support@silentbot.online\">support@silentbot.online</a> · <a href=\"tel:+15304816886\">+1 (530) 481-6886</a></p><p>Phone hours are Monday–Friday, 09:00–18:00 UTC. Our email response target is under four hours. Never send passwords, reset links or verification codes.</p>"
  ],
  "/about": [
    "About Silent MultiProfile",
    "<p>Silent MultiProfile is a SilentBot workspace for organizing browser profile records by project, client or account. Sign in to save a name, homepage and notes for each profile.</p><p>Silent Bot Online publishes this workspace. Browser sessions run on your own device. Windows offers layout previews. See the Devices and Browsers sections for setup instructions.</p><p><a href=\"/contact\">Contact support</a></p>"
  ],
  "/privacy": [
    "Privacy Policy",
    `<p class="effective">Updated 22 December 2026</p>
    <h2>1. Overview &amp; Data Ownership</h2>
    <p>SilentBot operates Silent MultiProfile. You control the profile records you save in your account. You can edit, archive or restore them and choose a profile for each signed-in browser. In Archived, you can permanently delete a profile by confirming its ID. This removes the portal record and its saved address. Audit history and files stored by local browsers remain.</p>
    <h2>2. Information Stored</h2>
    <ul><li><strong>Account data.</strong> Your name, email address, verification status, role and a bcrypt password hash. If you enable two-factor authentication, we store a password-encrypted authenticator key and hashes of your backup codes. We record when you accept the terms.</li>
    <li><strong>Sessions and security.</strong> The portal uses security cookies and stores a session identifier, hashed tokens, sign-in and expiry times, recent activity and optional device names. We use the browser user agent to estimate the browser, device type and operating system. Our hosting provider may log IP addresses and user agents.</li>
    <li><strong>Profile settings.</strong> Profile names, notes, homepages and your preferred browser, platform and device type. You can save an expected IPv4 or IPv6 address and compare it with the address the portal receives. A check alone does not save the address to your profile. The portal does not store proxy passwords or run fingerprint emulation or execution scripts. Keep credentials out of notes and URLs.</li></ul>
    <h2>3. Third-Party Telemetry</h2>
    <p>We do not sell, rent or monetize your browser profile details, cookies or credentials. The portal has no third-party analytics scripts. Our hosting and email providers process requests to deliver the service. Google Fonts receives network requests when the page loads. Opening a saved homepage takes you to a separate site with its own privacy policy.</p>
    <h2>4. Transactional Communications</h2>
    <p>We send account verification and password reset messages through our email provider. Each link and its code can be used once. Review recent sign-ins under Activity and sign out other browsers under Devices.</p>
    <p>For a privacy request, <a href="/contact">contact support</a>.</p><p><a href="/terms">View Terms of Service &rarr;</a></p>`
  ],
  "/terms": [
    "Terms of Service",
    "<p>Effective 22 December 2026 · Silent MultiProfile Platform</p><h2>1. Acceptance of Terms</h2><p>By creating an account or accessing the Silent MultiProfile service, you agree to comply with and be bound by these Terms of Service. If you disagree with any portion of these terms, you may not access or use the application.</p><h2>2. Acceptable Use Policy</h2><p>The software is intended for legitimate testing, multi-account management, digital marketing operations, and privacy enhancement. You agree not to use the service for</p><ul><li>Distributed denial of service (DDoS) attacks, automated brute force attacks, or vulnerability exploitation.</li><li>Unauthorized intrusion into computer systems or data harvesting in violation of applicable laws.</li><li>Distribution of malware, ransomware, or deceptive phishing campaigns.</li></ul><h2>3. Hosting Environment &amp; Execution Constraints</h2><p>For service or access questions, contact Silent MultiProfile support.</p><h2>4. Termination</h2><p>Administrators reserve the right to suspend or terminate accounts found violating acceptable use policies or generating anomalous activity patterns.</p><p><a href=\"/privacy\">View Privacy Policy &rarr;</a></p>"
  ]
};
  return Object.hasOwn(pages,path)?pages[path]:null;
}
function showPublicInfo(){
  document.querySelector?.('.mast nav a[href=\"'+current+'\"]')?.setAttribute('aria-current','page');
  if(current==='/'&&root&&document.querySelector?.('.landing-hero')){
    document.querySelector('.landing-hero').insertAdjacentHTML('afterend',showcaseMarkup());
    bindShowcase();
    if(['#showcase','#downloads','#roadmap','#features','#authentication','#verification','#profiles-devices','#communication','#administration','#maintenance','#network-management','#platforms'].includes(location.hash)){
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
  }
  if(document.querySelector?.('.company-page'))return;
  const page=publicInfo(current);
  if(page){
    const [title,content]=page;
    document.title=title+' | Silent MultiProfile';
    document.querySelector('.landing-hero').innerHTML='<div class="info"><h1>'+title+'</h1>'+content+'<a href="/">Return to Homepage</a></div>';
    for(const selector of ['#features','#network-management','#platforms','.join'])document.querySelector(selector)?.remove();
  }
}
