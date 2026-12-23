const root=document.getElementById('root');
let me=null,profiles=[],view='overview',msg='',error=false;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=s=>`<span aria-hidden="true">${s}</span>`;
function csrf(){return (document.cookie.split('; ').find(s=>s.startsWith('__Host-smp_csrf='))||document.cookie.split('; ').find(s=>s.startsWith('smp_csrf='))||'').split('=').slice(1).join('=');}
async function api(endpoint,{method='GET',body}={}){
  const headers={'Accept':'application/json'};
  if(method!=='GET'){headers['Content-Type']='application/json';headers['X-CSRF-Token']=csrf();}
  let resp;try{resp=await fetch(endpoint,{method,headers,credentials:'same-origin',body:body===undefined?undefined:JSON.stringify(body)});}catch{throw Error('Network unavailable');}
  let data;try{data=await resp.json();}catch{throw Error('Unexpected server response');}
  if(!resp.ok)throw Error(data.error||'Request failed');return data;
}
function flash(message,isError=false){msg=message;error=isError;render();}
function notice(){return msg?`<div class="notice ${error?'error':''}" role="alert">${esc(msg)}</div>`:'';}
function authScreen(mode='login',chosenEmail=''){
  const isRegister=mode==='register',isForgot=mode==='forgot',isReset=mode==='reset',isResend=mode==='resend',verifyCode=mode==='verifyCode',resetCode=mode==='resetCode';
  const tokenValue=new URLSearchParams(location.search).get('reset')||'';
  root.innerHTML=`<div class="login-layout"><section class="login-visual"><div class="brand"><div class="brand-mark">S</div><span>Silent MultiProfile<small>WORKSPACE PORTAL</small></span></div><p class="eyebrow">Your secure control center</p><h1>Every workspace.<br/>One clear view.</h1><p>Manage your browser profile records and account preferences in a clean, secure online portal. Browser execution remains on authorized local environments.</p><div class="illustration"><div class="block"></div><div class="block"></div><div class="block"></div></div></section><section class="auth-panel"><div class="auth-box"><span class="eyebrow">ACCOUNT ACCESS</span><h2>${verifyCode?'Enter your verification code':resetCode?'Reset your password':isRegister?'Create your account':isForgot?'Password recovery':isResend?'Email verification':isReset?'Choose a new password':'Welcome back'}</h2><p>${verifyCode||resetCode?'Enter the 8-digit code sent to your email.':isRegister?'Start organizing your workspaces. Email verification is required.':isForgot?'We will send instructions if the email belongs to an account.':isReset?'Use a new password with at least 12 characters.':'Sign in to your Silent MultiProfile web dashboard.'}</p>${notice()}<form class="form" id="auth-form">${isRegister?'<label>Full name<input class="field" name="name" autocomplete="name" required minlength="2" maxlength="120" /></label>':''}${!isReset?'<label>Email address<input class="field" type="email" name="email" autocomplete="email" required /></label>':''}${verifyCode||resetCode?'<label>Email code<input class="field" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{8}" maxlength="8" required /></label>':''}${!isForgot&&!isResend&&!verifyCode?`<label>${isRegister?'Password (12+ characters)':'Password'}<input class="field" type="password" name="password" minlength="${isRegister||isReset||resetCode?12:1}" autocomplete="${isRegister||isReset||resetCode?'new-password':'current-password'}" required /></label>`:''}<button class="btn" type="submit">${verifyCode?'Verify email':resetCode?'Reset password':isRegister?'Register':isForgot?'Send reset link':isResend?'Resend verification':isReset?'Reset password':'Sign in'} →</button></form><div class="auth-links"><button class="link-button" data-mode="${isRegister||isForgot||isResend||isReset||verifyCode||resetCode?'login':'register'}">${isRegister||isForgot||isResend||isReset||verifyCode||resetCode?'Back to sign in':'Create an account'}</button>${mode==='login'?'<button class="link-button" data-mode="forgot">Forgot password?</button><button class="link-button" data-mode="resend">Resend verification</button>':''}</div><p class="small muted">&copy; 2026 Silent MultiProfile &middot; Secure access</p></div></section></div>`;
  if(chosenEmail&&root.querySelector('input[name=email]'))root.querySelector('input[name=email]').value=chosenEmail;
  root.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{msg='';authScreen(b.dataset.mode)}));
  root.querySelector('#auth-form').addEventListener('submit',async e=>{
    e.preventDefault();const b=e.currentTarget;const f=new FormData(b);const btn=b.querySelector('button[type=submit]');btn.disabled=true;
    try{
      if(verifyCode||resetCode){
        await api(verifyCode?'/api/verify-code':'/api/reset-code',{method:'POST',body:{email:f.get('email'),code:f.get('code'),...(resetCode?{password:f.get('password')}:{})}});
        msg=verifyCode?'Email verified. Sign in to continue.':'Password changed. Sign in with your new password.';
        error=false;history.replaceState({},'','/login');authScreen('login');
      }
      else if(isRegister){const out=await api('/api/register',{method:'POST',body:{name:f.get('name'),email:f.get('email'),password:f.get('password')}});msg=out.message;error=false;authScreen(out.codeRequired?'verifyCode':'login',String(f.get('email')||''));}
      else if(isForgot){const out=await api('/api/forgot',{method:'POST',body:{email:f.get('email')}});msg=out.message;error=false;authScreen(out.codeRequired?'resetCode':'login',String(f.get('email')||''));}
      else if(isResend){const out=await api('/api/resend-verification',{method:'POST',body:{email:f.get('email')}});msg=out.message;error=false;authScreen(out.codeRequired?'verifyCode':'login',String(f.get('email')||''));}
      else if(isReset){await api('/api/reset',{method:'POST',body:{token:tokenValue,password:f.get('password')}});history.replaceState({},'',location.pathname);msg='Password changed. Sign in with your new password.';error=false;authScreen('login');}
      else {await api('/api/login',{method:'POST',body:{email:f.get('email'),password:f.get('password')}});msg='';history.replaceState({},'','/dashboard');await initialize();}
    }catch(ex){msg=ex.message;error=true;authScreen(mode,String(f.get('email')||''));}
  });
}
const navItems=[['overview','◫','Overview'],['profiles','▤','Profiles'],['account','⚙','Account'],['admin','◇','Administration']];
function sidebar(){return `<aside class="sidebar"><div class="brand"><div class="brand-mark">S</div><span>Silent MultiProfile<small>WORKSPACE PORTAL</small></span></div><nav class="nav">${navItems.filter(([id])=>id!=='admin'||me?.role==='admin').map(([id,ic,label])=>`<button data-nav="${id}" class="${view===id?'active':''}">${icon(ic)} ${label}</button>`).join('')}</nav><div class="sidebar-bottom">SECURE WEB EDITION<br/><br/>Profiles are managed online. Desktop browser launching is intentionally not offered by this web portal.</div></aside>`;}
function profileList(){return `<div class="section"><h3>Saved profiles</h3><button class="btn" id="add-profile">+ New profile</button></div><div class="table">${profiles.length?profiles.map(p=>`<div class="row"><div><div class="row-title">${esc(p.name)}</div><div class="row-sub">${esc(p.homepage||'No homepage')} · ${esc(p.notes||'No notes')}</div></div><div class="actions"><span class="tag">Saved</span><button class="btn ghost" data-edit="${Number(p.id)}">Edit</button><button class="btn danger" data-delete="${Number(p.id)}">Delete</button></div></div>`).join(''):'<div class="empty">No profiles yet. Add your first workspace profile to get started.</div>'}</div>`;}
function overview(){return `<div class="hero"><div><p class="eyebrow">Workspace overview</p><h2>Welcome, ${esc(me?.name||'Operator')}.</h2><p>Your account is connected. Keep your workspace profiles organized and review your account securely from anywhere.</p></div><button class="btn" id="hero-create">Create profile →</button></div><section class="grid"><div class="card"><div class="label">Saved profiles</div><div class="metric">${profiles.length}</div><p class="muted small">In your account</p></div><div class="card"><div class="label">Account status</div><div class="metric" style="font-size:22px;color:#61e3c7">Verified</div><p class="muted small">Email confirmed</p></div><div class="card"><div class="label">Workspace access</div><div class="metric" style="font-size:22px">${me.role==='admin'?'Admin':'Member'}</div><p class="muted small">Role-based permissions</p></div></section>${profileList()}`;}
function account(){return `<section class="card"><h3>Account details</h3><p class="muted">Email address</p><p>${esc(me.email)}</p><p class="muted">Display name</p><p>${esc(me.name)}</p><p class="muted">Account role</p><span class="pill">${esc(me.role)}</span><hr style="border:0;border-top:1px solid #29334c;margin:26px 0"/><h3>Security</h3><p class="muted">Email verification, securely hashed passwords, browser-bound session cookies and CSRF validation are enabled. If you suspect unauthorized access, reset your password.</p><button class="btn ghost" id="logout-account">Sign out of this session</button></section>`;}
async function adminView(){try{
  const {stats,audit}=await api('/api/admin/stats');
  const region=document.getElementById('admin-region');if(!region)return;
  region.innerHTML=`<div class="grid"><div class="card"><div class="label">Total accounts</div><div class="metric">${Number(stats.users)}</div></div><div class="card"><div class="label">Saved profiles</div><div class="metric">${Number(stats.profiles)}</div></div><div class="card"><div class="label">Security</div><div class="metric" style="font-size:20px;color:#63d9c4">Audit enabled</div></div></div><div class="section"><h3>Recent activity</h3></div><div class="table">${audit.map(a=>`<div class="row"><div><div class="row-title">${esc(a.action)}</div><div class="row-sub">${esc(a.created_at)}</div></div><span class="tag">#${Number(a.id)}</span></div>`).join('')||'<div class="empty">No activity yet.</div>'}</div>`;
}catch(ex){flash(ex.message,true)}}
function showModal(profile=null){
  const bg=document.createElement('div');bg.className='modal-bg';bg.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-label="Profile editor"><h2>${profile?'Edit profile':'New profile'}</h2><p class="muted">Store a profile record; no automated browser is launched.</p><form class="form" id="profile-form"><label>Profile name<input class="field" name="name" required maxlength="140" value="${esc(profile?.name||'')}"/></label><label>Homepage (optional)<input class="field" name="homepage" type="url" placeholder="https://example.com" value="${esc(profile?.homepage||'')}"/></label><label>Notes<textarea class="field" rows="4" maxlength="2000" name="notes">${esc(profile?.notes||'')}</textarea></label><div class="actions"><button class="btn" type="submit">Save profile</button><button class="btn ghost" type="button" id="cancel-modal">Cancel</button></div><p id="modal-error" class="muted small"></p></form></div>`;
  document.body.appendChild(bg);
  bg.querySelector('#cancel-modal').onclick=()=>bg.remove();
  bg.addEventListener('click',e=>{if(e.target===bg)bg.remove()});
  bg.querySelector('#profile-form').addEventListener('submit',async e=>{
    e.preventDefault();const f=new FormData(e.target),body={name:f.get('name'),homepage:f.get('homepage'),notes:f.get('notes')};
    try{await api(profile?`/api/profiles/${profile.id}`:'/api/profiles',{method:profile?'PUT':'POST',body});bg.remove();await refreshProfiles();flash('Profile saved successfully.');}
    catch(ex){bg.querySelector('#modal-error').textContent=ex.message;}
  });
}
async function refreshProfiles(){const result=await api('/api/profiles');profiles=result.profiles;render();}
async function delProfile(id){if(!confirm('Delete this saved profile? This cannot be undone.'))return;
  try{await api(`/api/profiles/${id}`,{method:'DELETE',body:{}});await refreshProfiles();flash('Profile deleted.');}catch(ex){flash(ex.message,true)}
}
function render(){if(!me)return authScreen('login');
  root.innerHTML=`<div class="shell">${sidebar()}<main class="main"><div class="top"><div><div class="eyebrow">SILENT MULTIPROFILE / ${esc(view.toUpperCase())}</div><h1>${{overview:'Dashboard',profiles:'Profile management',account:'Account & security',admin:'Administration'}[view]}</h1></div><span class="pill">● Secure connection</span></div>${notice()}${view==='overview'?overview():view==='profiles'?profileList():view==='account'?account():'<div id="admin-region" class="loading">Loading administrative overview…</div>'}<footer class="footer">© 2026 Silent MultiProfile · Production web portal · No browser spoofing or remote session control</footer></main></div>`;
  root.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{view=b.dataset.nav;msg='';render();});
  root.querySelectorAll('#add-profile,#hero-create').forEach(b=>b.onclick=()=>showModal());
  root.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>showModal(profiles.find(p=>Number(p.id)===Number(b.dataset.edit))));
  root.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>delProfile(b.dataset.delete));
  root.querySelector('#logout-account')?.addEventListener('click',async()=>{try{await api('/api/logout',{method:'POST',body:{}})}catch{}me=null;msg='';authScreen('login')});
  if(view==='admin')void adminView();
}
async function initialize(){
  try{const result=await api('/api/me');me=result.user;await refreshProfiles();}catch{me=null;authScreen('login');}
}
(async()=>{
  const params=new URLSearchParams(location.search);
  if(params.has('verify')){
    const t=params.get('verify');history.replaceState({},'',location.pathname);
    try{await api('/api/verify',{method:'POST',body:{token:t}});msg='Email verified. Sign in to continue.';error=false;}
    catch(ex){msg=ex.message;error=true;}
    return authScreen('login');
  }
  if(params.has('reset'))return authScreen('reset');
  const routes={'/login':'login','/register':'register','/forgot':'forgot','/forgot-password':'forgot','/resend':'resend','/verify-email':'login','/reset-password':'forgot'};
  if(location.pathname==='/')return;
  if(routes[location.pathname])return authScreen(routes[location.pathname]);
  await initialize();
})();
