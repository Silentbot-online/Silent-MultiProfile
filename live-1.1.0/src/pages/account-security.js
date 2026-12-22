// The sign-in and reset forms request a second factor only after the server
// validates the first step. Credentials never leave the form for storage.
function clearMfaChallenge(form){
  for(const name of ['password','confirmation','code','token']){
    const input=form.elements?.namedItem(name);
    if(input)input.value='';
  }
}
function mfaCodeInput(label,authenticatorOnly=false){
  const attributes=authenticatorOnly?'inputmode="numeric" maxlength="6" pattern="[0-9]{6}"':'maxlength="80"';
  return `<label>${label}<input class="field" required name="code" autocomplete="one-time-code" ${attributes} spellcheck="false" autocapitalize="none" autocorrect="off"></label>`;
}
function promptSecondFactor(form,btn,reset){
  if(!form.querySelector('[name=code]')){
    const title=reset?'Backup code':'Authenticator or backup code';
    const help=reset?'Use a saved backup code with your email reset code. Resetting your password turns off two-factor authentication. Set it up again after signing in.':
      'Enter the current six-digit code from your authenticator app or use a saved backup code once.';
    btn.insertAdjacentHTML('beforebegin',`<div class="mfa-challenge">${mfaCodeInput(title)}<p>${help}</p></div>`);
    btn.textContent=reset?'Reset password and turn off two-factor authentication':'Verify and sign in';
    window.addEventListener('pagehide',()=>clearMfaChallenge(form),{once:true});
  }
  const input=form.querySelector('[name=code]');
  input.value='';btn.disabled=false;input.focus();
}
function mfaPasswordField(){
  return me?.mfa?mfaCodeInput('Six-digit authenticator code',true):'';
}
function mfaSettings(){
  const active=Boolean(me?.mfa),left=Number(me?.recoveryRemaining);
  const remaining=active&&Number.isInteger(left)&&left>=0?
    `<p class="mfa-balance">${left} unused backup code${left===1?'':'s'} remaining.${left===0?' While you can still use your authenticator, turn this off and set it up again to get new backup codes.':''}</p>`:'';
  return `<section class="card mfa-card" id="mfa-settings" aria-labelledby="mfa-title">
    <div class="mfa-heading"><h2 id="mfa-title">Two-factor authentication</h2><span class="mfa-status ${active?'is-on':''}">${active?'On':'Off'}</span></div>
    <p class="hint">${active?'Sign in with your password and a code from your authenticator app. Keep your backup codes safe for account recovery.':'Add an authenticator app to protect your account if someone learns your password.'}</p>
    ${remaining}
    <button type="button" id="mfa-start" class="btn ${active?'ghost':''}">${active?'Turn off two-factor authentication':'Set up authenticator'}</button>
    <div id="mfa-step"></div><p role="alert" id="mfa-alert"></p>
  </section>`;
}
function mfaActionForm(stage){
  const enable=stage==='enable',disable=stage==='disable';
  const warning=disable?'Turning this off signs you out on every device. Future sign-ins will only need your password.':
    enable?'Enabling this signs you out on every device. Wait for a fresh code before signing in again.':
    'Confirm your password to generate a setup key. Use an authenticator app that supports time-based codes.';
  const submit=disable?'Turn off and sign out':enable?'Enable and sign out':'Continue';
  return `<form class="form mfa-form" method="post">
    <p class="hint">${warning}</p>
    <input type="hidden" autocomplete="username" value="${esc(me.email)}">
    <label>${enable?'Re-enter your password':'Current password'}<input class="field" type="password" name="password" autocomplete="current-password" maxlength="256" required></label>
    ${disable?mfaCodeInput('Authenticator or backup code'):enable?mfaCodeInput('Six-digit authenticator code',true):''}
    ${enable?'<label class="agree"><input name="saved" type="checkbox" required><span>I saved all eight backup codes somewhere safe.</span></label>':''}
    <div class="mfa-buttons"><button type="submit" class="btn ${disable?'danger':''}">${submit}</button><button class="btn ghost" type="button" id="mfa-cancel">Cancel</button></div>
  </form>`;
}
function mfaEnrollment(result){
  if(!/^[A-Z2-7]{32}$/.test(result.secret)||!Array.isArray(result.codes)||result.codes.length!==8||
    new Set(result.codes).size!==8||!result.codes.every(c=>/^(?:[0-9A-F]{4}-){7}[0-9A-F]{4}$/.test(c)))throw Error('Setup information is incomplete. Please start again.');
  return `<div class="mfa-enrollment"><div>
    <h3 tabindex="-1">1. Add the setup key</h3>
    <p class="hint">In your authenticator app, choose manual entry, name it Silent MultiProfile and select a time-based key. Keep this key private.</p>
    <code>${esc(result.secret)}</code>
    <p class="hint">Finish within 10 minutes. If you cancel, remove this entry from your app before starting again.</p>
  </div><div>
    <h3>2. Save your backup codes</h3>
    <p class="hint">Keep all eight codes in a safe place away from your phone. Each works once. You’ll need one to reset your password. This is the only time they’ll be shown.</p>
    <div class="mfa-codes">${result.codes.map(code=>`<code>${esc(code)}</code>`).join('')}</div>
  </div></div><h3>3. Confirm your authenticator</h3>`;
}
function bindMfaSettings(){
  const card=document.getElementById('mfa-settings');
  if(!card)return;
  const start=card.querySelector('#mfa-start'),slot=card.querySelector('#mfa-step'),alert=card.querySelector('#mfa-alert');
  let expiry,setupId=0;
  const close=(message='')=>{
    setupId++;clearTimeout(expiry);
    slot.replaceChildren();start.hidden=false;
    alert.textContent=message;
    if(card.isConnected)start.focus();
  };
  const clearOnLeave=()=>close();
  window.addEventListener('pagehide',clearOnLeave,{once:true});
  function step(stage,result){
    const setup=stage==='setup',enrolling=stage==='enable';
    const markup=(enrolling?mfaEnrollment(result):'')+mfaActionForm(stage);
    const id=++setupId;
    start.hidden=true;
    alert.textContent='';
    slot.innerHTML=markup;
    const form=slot.querySelector('form'),cancel=slot.querySelector('#mfa-cancel'),submit=form.querySelector('[type=submit]');
    cancel.onclick=()=>close();
    const first=enrolling?slot.querySelector('h3'):form.elements.password;
    first.focus();
    if(enrolling)expiry=setTimeout(()=>close('Setup expired. Start again to get a new key and backup codes.'),600000);
    form.onsubmit=async event=>{
      event.preventDefault();
      if(pending||id!==setupId||!card.isConnected||submit.disabled)return;
      if(enrolling&&!form.elements.saved.checked)return;
      const body={password:form.elements.password.value};
      if(!setup)body.code=form.elements.code.value.trim();
      submit.disabled=cancel.disabled=pending=true;
      alert.textContent='';
      try{
        const out=await api('/api/account/mfa/'+stage,{method:'POST',body});
        if(out.ok!==true)throw Error('The server did not confirm this change. Refresh your account before retrying.');
        if(!setup){
          close();
          notifyDesktopSignout();
          location.replace('/login');
        }else if(id===setupId&&card.isConnected&&me){
          step('enable',out);
        }
      }catch(ex){
        if(!me){close();flash(ex.message,true);return;}
        if(id!==setupId||!card.isConnected)return;
        alert.textContent=ex.message;
        if(!setup)form.elements.code.value='';
        form.elements.password.focus();
      }finally{
        form.elements.password.value='';
        submit.disabled=cancel.disabled=pending=false;
      }
    };
  }
  start.onclick=()=>{if(!pending)step(me.mfa?'disable':'setup');};
}
