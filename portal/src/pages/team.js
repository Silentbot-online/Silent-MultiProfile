function teamPage(){
  return `<section id="team-area" class="team-page">
    <div class="team-intro card"><div><h2>Share a project</h2>
    <p>Invite someone to view selected profiles or collaborate on a project note. You control access to each share.</p></div>
    <div class="actions"><button class="btn" id="team-start">${svg('plus')} Invite</button><button class="btn ghost" id="team-enter">${svg('key')} Join</button></div></div>
    <form id="team-invite" class="card" hidden>
      <h2>New invitation</h2>
      <div class="team-fields"><label>Project<input required maxlength="80" name="project" class="field" placeholder="Storefront review"></label>
      <label>Recipient email<input required type="email" maxlength="191" autocomplete="off" name="email" class="field" placeholder="name@company.com"></label>
      <label>Access<select class="field" name="role"><option value="viewer">Viewer</option><option value="contributor">Contributor</option></select></label></div>
      <p>Both roles can see your email, profile names, IDs, devices, systems and browsers. Contributors can also edit a shared note. Private notes, addresses, start pages and sign-ins stay private.</p>
      <div class="team-bar"><h3>Choose active profiles</h3><strong id="team-count" aria-live="polite"></strong></div>
      ${profiles.length?`<div class="team-bar"><input id="team-search" data-team-search type="search" aria-label="Filter profiles to share" class="field" placeholder="Find a name or ID">
      <button class="btn ghost" type="button" id="team-all">Select visible</button><button class="btn ghost" type="button" id="team-clear">Clear</button></div>
      <div class="team-picks">${profiles.map(p=>`<label><input type="checkbox" name="ids" value="${Number(p.id)}"><span><b>${esc(p.name)}</b><small>${profileID(p.id)} · ${esc(p.browser)} · ${esc(p.os)} · ${esc(p.device_type)}</small></span></label>`).join('')}</div>`:
      '<p><a href="/dashboard/profiles">Create a profile</a> before inviting someone.</p>'}
      <p>Review the selection and recipient. Only the matching account can redeem the code within seven days. You send the code yourself.</p>
      <div class="actions"><button class="btn" disabled type="submit">Create invitation</button><button type="button" data-close class="btn ghost">Cancel</button></div>
    </form>
    <form class="card" id="team-join" hidden><h2>Join a project</h2><p>Sign in with the invited email. Joining makes your membership visible to the owner.</p>
      <label>Invitation code<input class="field" autocomplete="off" spellcheck="false" name="code" required pattern="[a-f0-9]{64}" maxlength="64"></label>
      <div class="actions"><button class="btn" type="submit">Join project</button><button type="button" class="btn ghost" data-close>Cancel</button></div></form>
    <div class="card" id="team-code" hidden><h2>Send this code privately</h2><p>Copy it now. The code works once and cannot be shown again. No email was sent.</p>
      <label>Invitation code<input class="field" readonly autocomplete="off"></label>
      <div class="actions"><button class="btn" id="team-copy">Copy code</button><button class="btn ghost" data-close>Done</button></div></div>
    <div id="team-status" role="status" tabindex="-1"></div>
    <div class="team-bar"><h2>Your projects</h2><button class="btn ghost" id="team-refresh">${svg('refresh')} Refresh</button></div>
    <div id="team-list" aria-live="polite">Loading projects…</div>
    <p>Changes appear on refresh. Archiving a profile removes it from all shares. Restoring it keeps it private.</p>
  </section>`;
}
function teamCard(s){
  const canWrite=s.owner||s.role==='contributor';
  const role=s.role==='viewer'?'Viewer':'Contributor';
  const verb=s.owner?'Revoke':'Leave';
  return `<article class="card team-share" data-share="${esc(s.id)}">
    <div class="team-bar"><div><small>${s.owner?'Shared with':'Shared by'} ${esc(s.email)}</small><h3>${esc(s.project)}</h3></div>
    <span class="team-role">${s.pending?'Invitation pending · ':''}${role}</span></div>
    ${s.pending?`<p>Expires ${esc(localTime(s.expires))}. Revoke and invite again if you lose the code.</p>`:''}
    <details><summary>${s.profiles.length} shared profile${s.profiles.length===1?'':'s'}</summary>
    <ul>${s.profiles.map(p=>`<li><b>${esc(p.name)}</b><small>${profileID(p.id)} · ${esc(p.browser)} · ${esc(p.os)} · ${esc(p.device_type)}</small></li>`).join('')}</ul></details>
    ${s.pending?'':canWrite?`<form data-note><label>Shared project note<input class="field" maxlength="500" autocomplete="off" placeholder="Keep passwords and account details private" value="${esc(s.note)}"></label><button class="btn ghost" type="submit">Save note</button></form>`:
      `<p><strong>Shared project note</strong><br>${esc(s.note||'No note yet.')}</p>`}
    <div class="actions">${s.owner?`<button class="btn ghost" data-team="role">Make ${s.role==='viewer'?'contributor':'viewer'}</button>`:''}
    <button class="btn ghost" data-team="${s.owner?'revoke':'leave'}">${verb}</button></div>
    <div class="team-check" hidden><p></p><div class="actions"><button class="btn" data-yes>Confirm</button><button class="btn ghost" data-no>Cancel</button></div></div>
  </article>`;
}
async function bindTeam(){
  const area=document.getElementById('team-area');
  const find=id=>area.querySelector('#team-'+id);
  const invite=find('invite'),join=find('join'),code=find('code'),list=find('list'),status=find('status');
  const toggle=section=>{
    for(const panel of [invite,join,code])panel.hidden=panel!==section;
    find('start').disabled=find('enter').disabled=!!section;
    if(section)section.querySelector('input').focus();
    else find('start').focus();
  };
  let busy=false;
  function report(message,bad=false){
    status.className=bad?'notice error':message?'notice':'';
    status.textContent=message;
    if(bad)status.focus();
  }
  const update=()=>{
    const count=invite.querySelectorAll('[name=ids]:checked').length;
    find('count').textContent=count+' / 200 selected';
    invite.querySelector('button[type=submit]').disabled=count===0||count>200;
  };
  find('start').onclick=()=>{report('');toggle(invite);update();};
  find('enter').onclick=()=>{report('');toggle(join);};
  area.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{
    if(busy)return;
    invite.reset();join.reset();code.querySelector('input').value='';
    invite.querySelectorAll('.team-picks label').forEach(l=>l.hidden=false);
    toggle(null);report('');
  });
  find('copy').onclick=async()=>{
    const input=code.querySelector('input');
    try{await navigator.clipboard.writeText(input.value);report('Invitation code copied.');}
    catch{input.select();report('Select Copy on your device to copy this code.');}
  };
  invite.onchange=update;
  if(profiles.length){
    const boxes=[...invite.querySelectorAll('[name=ids]')];
    find('search').oninput=e=>{
      const q=e.target.value.trim().toLowerCase();
      for(const item of boxes)item.parentElement.hidden=!item.parentElement.textContent.toLowerCase().includes(q);
    };
    find('all').onclick=()=>{
      const wanted=boxes.filter(b=>b.checked||!b.parentElement.hidden);
      if(wanted.length>200)return report('Narrow your selection to 200 profiles.',true);
      for(const item of wanted)item.checked=true;
      report('');update();
    };
    find('clear').onclick=()=>{for(const item of boxes)item.checked=false;report('');update();};
  }
  const dirty=()=>[...list.querySelectorAll('[data-note] input')].some(e=>e.value!==e.defaultValue);
  async function run(command,message=''){
    if(busy)return;
    if(dirty()&&(!command||command.action!=='note'||[...list.querySelectorAll('[data-note] input')].some(e=>e.value!==e.defaultValue&&e.closest('article').dataset.share!==command.id))){
      report('Save or undo the other edited note first.',true);return;
    }
    busy=true;area.setAttribute('aria-busy','true');
    list.inert=true;invite.inert=join.inert=true;
    let saved=false;
    try{
      if(command){
        const result=await api('/api/team',{method:'POST',body:command});
        saved=true;
        if(!area.isConnected)return;
        if(command.action==='invite'||command.action==='accept'){
          join.reset();invite.reset();
          invite.querySelectorAll('.team-picks label').forEach(l=>l.hidden=false);
          if(result.code){code.querySelector('input').value=result.code;toggle(code);}
          else toggle(null);
        }
        if(command.action==='note')for(const input of list.querySelectorAll('[data-note] input'))input.defaultValue=input.value;
      }
      const {shares}=await api('/api/team');
      if(!area.isConnected)return;
      list.innerHTML=shares.length?shares.map(teamCard).join(''):'<div class="card team-empty"><h3>No shared projects yet</h3><p>Invite a teammate or join with a code. Your personal profiles stay in Profiles.</p></div>';
      for(const s of shares){
        const card=list.querySelector('[data-share="'+s.id+'"]');
        const act={id:s.id,revision:s.revision};
        const note=card.querySelector('[data-note]');
        if(note)note.onsubmit=e=>{e.preventDefault();run({...act,action:'note',note:note.querySelector('input').value},'Project note saved.');};
        const prompt=card.querySelector('.team-check');
        for(const button of card.querySelectorAll('[data-team]'))button.onclick=()=>{
          const action=button.dataset.team;
          const next={...act,action};
          if(action==='role')next.role=s.role==='viewer'?'contributor':'viewer';
          prompt.querySelector('p').textContent=action==='role'?'Change access to '+next.role+' for '+s.email+'?':button.textContent+' this share? The original profiles will stay with the owner.';
          prompt.hidden=false;
          prompt.querySelector('[data-no]').onclick=()=>{prompt.hidden=true;button.focus();};
          prompt.querySelector('[data-yes]').onclick=()=>run(next,action==='role'?'Role changed.':'Sharing ended.');
          prompt.querySelector('[data-no]').focus();
        };
      }
      report(message);
    }catch(e){
      if(!me)return flash(e.message,true);
      if(!command||saved)list.textContent='Refresh to load the latest shares.';
      if(e.status===409||e.status===404)list.querySelectorAll('[data-note] input').forEach(i=>i.defaultValue=i.value);
      report(saved?'Saved. Refresh to reload the project list.':e.message,true);
    }finally{busy=false;area.removeAttribute('aria-busy');list.inert=invite.inert=join.inert=false;}
  }
  invite.onsubmit=e=>{
    e.preventDefault();
    const form=new FormData(invite);
    run({action:'invite',email:form.get('email').trim(),project:form.get('project').trim(),role:form.get('role'),ids:form.getAll('ids').map(Number)},'Invitation created.');
  };
  join.onsubmit=e=>{e.preventDefault();run({action:'accept',code:join.elements.code.value.trim()},'Project joined.');};
  find('refresh').onclick=()=>run(null,'Projects refreshed.');
  await run(null);
}
