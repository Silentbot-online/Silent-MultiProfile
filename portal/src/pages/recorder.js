// Intentional local start-page preview QA only. No global input listeners,
// website actions, credential collection, arbitrary scripts, or network replay.
const recorderKey='smp-preview-recorder-v1',recorderMaxFlows=20,recorderMaxSteps=40;
function recorderState(value){
  if(!value||Object.keys(value).length!==2||!Number.isInteger(value.target)||value.target<0||value.target>=screenTargets.length||typeof value.rotated!=='boolean')return null;
  return {target:value.target,rotated:value.rotated};
}
function recorderName(value){
  if(typeof value!=='string')return '';
  const name=value.trim();
  return name.length>=1&&name.length<=48&&!/[\x00-\x1f\x7f]/.test(name)?name:'';
}
function recorderRead(raw){
  if(typeof raw!=='string'||raw.length>65536)return null;
  try{
    const data=JSON.parse(raw);
    if(!Array.isArray(data)||data.length>recorderMaxFlows)return null;
    const seen=new Set(),out=[];
    for(const item of data){
      if(!item||typeof item!=='object'||Object.keys(item).length!==4||!Number.isSafeInteger(item.id)||item.id<=0||seen.has(item.id)||!recorderName(item.name)||!Number.isInteger(item.seconds)||item.seconds<0||item.seconds>86400||!Array.isArray(item.steps)||!item.steps.length||item.steps.length>recorderMaxSteps)return null;
      const steps=item.steps.map(recorderState);
      if(steps.some(x=>!x))return null;
      seen.add(item.id);out.push({id:item.id,name:recorderName(item.name),seconds:item.seconds,steps});
    }
    return out;
  }catch{return null;}
}
function recorderPanel(){
  return '<details class="local-recorder" id="local-recorder"><summary>Operation Recorder</summary>'+
    '<p>Record the preview size and rotation controls above. Saved workflows stay in this browser. Playback only changes the local comparison; no site navigation, recorded text, account data, background recording or repeat runs.</p>'+
    '<div class="recorder-bar"><label>Workflow name <input id="rec-name" maxlength="48" autocomplete="off" placeholder="Preview check"></label>'+
    '<button id="rec-start" type="button">Record</button><button id="rec-pause" type="button" disabled>Pause</button><button id="rec-stop" type="button" disabled>Stop &amp; save</button></div>'+
    '<div id="rec-status" role="status" aria-live="polite">Ready</div>'+
    '<div class="recorder-bar"><label>Search saved workflows <input id="rec-search" type="search" maxlength="48" autocomplete="off"></label></div>'+
    '<ul id="rec-list" aria-label="Saved preview workflows"></ul><div id="rec-review" hidden></div>'+
    '<details><summary>Settings</summary><label>Playback interval <select id="rec-speed"><option value="300">0.3 s</option><option value="600" selected>0.6 s</option><option value="1000">1 s</option></select></label><p>Only a reviewed single run can be started, up to 40 steps.</p></details>'+
    '<details><summary>Tutorial</summary><p>Name a workflow, press Record, then adjust Compare preview sizes. Pause ignores changes. Stop saves the steps. Review a saved workflow, then Run once; Stop cancels playback without leaving this page.</p></details></details>';
}
function bindPreviewRecorder(main,preview){
  const q=id=>main.querySelector('#rec-'+id),panel=main.querySelector('#local-recorder');
  if(!panel)return {capture(){}};
  const storage=()=>globalThis.localStorage;
  let flows=[],snapshot=null,storageReady=false;
  try{snapshot=storage().getItem(recorderKey);const parsed=recorderRead(snapshot===null?'[]':snapshot);
    if(parsed!==null){flows=parsed;storageReady=true;}}catch{}
  let active=null,paused=false,running=false,cancel=false,runId=0,review=null;
  const setStatus=s=>{if(panel.isConnected)q('status').textContent=s;};
  function paint(){
    q('start').disabled=!storageReady||!!active||running||flows.length>=recorderMaxFlows;
    q('pause').disabled=!active||running;q('pause').textContent=paused?'Resume':'Pause';
    q('stop').disabled=!active&&!running;q('stop').textContent=running?'Stop playback':'Stop & save';
    q('name').disabled=!!active||running;
    q('speed').disabled=!!active||running;
    q('search').disabled=!!active||running;
    q('list').replaceChildren();
    const term=q('search').value.trim().toLowerCase();
    for(const flow of flows.filter(x=>x.name.toLowerCase().includes(term))){
      const li=document.createElement('li'),label=document.createElement('strong'),meta=document.createElement('small'),buttons=document.createElement('div');
      label.textContent=flow.name;meta.textContent=flow.steps.length+' steps · '+flow.seconds+' s';
      li.append(label,meta,buttons);
      for(const [title,act] of [['Review',()=>showReview(flow,'play')],['Rename',()=>showReview(flow,'rename')],['Delete',()=>showReview(flow,'delete')]]){
        const b=document.createElement('button');b.type='button';b.textContent=title;b.disabled=!!active||running;
        b.addEventListener('click',act);buttons.append(b);
      }
      q('list').append(li);
    }
    if(!q('list').children.length){const li=document.createElement('li');li.textContent=term?'No matching workflows':'No saved workflows';q('list').append(li);}
  }
  function save(next){
    try{
      if(!storageReady||storage().getItem(recorderKey)!==snapshot){setStatus('Saved workflows changed in another window. Reload before saving.');return false;}
      const value=JSON.stringify(next);storage().setItem(recorderKey,value);snapshot=value;flows=next;return true;
    }
    catch{setStatus('Local storage unavailable. Changes have not been saved.');return false;}
  }
  function closeReview(){review=null;q('review').hidden=true;q('review').replaceChildren();}
  function showReview(flow,mode){
    if(active||running||!flows.includes(flow))return;
    closeReview();review={id:flow.id,mode};
    const box=q('review');box.hidden=false;
    const title=document.createElement('strong');title.textContent=mode==='play'?'Review '+flow.name:mode==='delete'?'Delete '+flow.name+'?':'Rename '+flow.name;box.append(title);
    let rename;
    if(mode==='play'){
      const list=document.createElement('ol');
      for(const step of flow.steps){const li=document.createElement('li');li.textContent=screenTargets[step.target][0]+(step.rotated?' – rotated':' – portrait/default');list.append(li);}
      box.append(list);
    }else if(mode==='rename'){
      rename=document.createElement('input');rename.maxLength=48;rename.value=flow.name;rename.setAttribute('aria-label','New workflow name');box.append(rename);
    }
    const yes=document.createElement('button'),no=document.createElement('button');
    yes.type=no.type='button';yes.textContent=mode==='play'?'Run once':mode==='delete'?'Confirm delete':'Save name';no.textContent='Cancel';
    yes.onclick=()=>{
      if(active||running||!review||review.id!==flow.id||review.mode!==mode||!flows.includes(flow))return;
      if(mode==='play'){closeReview();void play(flow);}
      else if(mode==='delete'){if(save(flows.filter(x=>x!==flow))){closeReview();paint();setStatus('Workflow deleted.');}}
      else {const name=recorderName(rename.value);if(!name){setStatus('Enter a name of 1–48 characters.');return;}
        if(save(flows.map(x=>x===flow?{...x,name}:x))){closeReview();paint();setStatus('Workflow renamed.');}}
    };
    no.onclick=closeReview;box.append(yes,no);no.focus();
  }
  async function play(flow){
    const steps=flow.steps.map(recorderState);
    if(running||active||!steps.length||steps.some(x=>!x))return;
    const delay=Number(q('speed').value);
    if(![300,600,1000].includes(delay))return;
    running=true;cancel=false;const id=++runId;preview.lock(true);preview.show();paint();
    let applied=0;
    try{
      for(let i=0;i<steps.length;i++){
        if(cancel||id!==runId||!panel.isConnected)break;
        preview.apply(steps[i]);const actual=recorderState(preview.read());
        if(!actual||actual.target!==steps[i].target||actual.rotated!==steps[i].rotated)throw Error('Preview did not match');
        applied++;setStatus('Playback '+applied+' of '+steps.length+' steps');
        if(i+1<steps.length)await new Promise(resolve=>setTimeout(resolve,delay));
      }
      setStatus(cancel||applied!==steps.length?'Playback stopped at '+applied+' steps.':'Playback complete: '+applied+' steps verified.');
    }catch{setStatus('Playback stopped; preview did not match.');}
    finally{running=false;preview.lock(false);if(panel.isConnected)paint();}
  }
  function stopAndSave(){
    if(running){cancel=true;setStatus('Stopping playback…');return;}
    if(!active)return;
    const flow={id:active.id,name:active.name,seconds:Math.min(86400,Math.floor((Date.now()-active.started)/1000)),steps:active.steps};
    if(save([...flows,flow])){active=null;paused=false;paint();setStatus('Saved '+flow.steps.length+' steps.');}
  }
  q('start').onclick=()=>{
    if(!storageReady||active||running||flows.length>=recorderMaxFlows)return;
    const name=recorderName(q('name').value),state=recorderState(preview.read());
    if(!name||!state){setStatus('Enter a valid workflow name.');return;}
    closeReview();const id=Math.max(Date.now(),...flows.map(f=>f.id+1));
    if(!Number.isSafeInteger(id))return;
    active={id,name,started:Date.now(),steps:[state]};paused=false;preview.show();paint();setStatus('Recording 1 initial step.');
  };
  q('pause').onclick=()=>{if(!active||running)return;paused=!paused;paint();setStatus(paused?'Paused. Changes are not recorded.':'Recording resumed.');};
  q('stop').onclick=stopAndSave;q('search').oninput=()=>{closeReview();paint();};
  paint();if(!storageReady)setStatus('Local workflow storage unavailable or invalid. Existing data was not changed.');
  return {capture(){
    if(!active||paused||running)return;
    const state=recorderState(preview.read()),last=active.steps.at(-1);
    if(!state||state.target===last.target&&state.rotated===last.rotated)return;
    if(active.steps.length>=recorderMaxSteps){paused=true;paint();setStatus('Step limit reached. Stop & save.');return;}
    active.steps.push(state);setStatus('Recording '+active.steps.length+' steps.');
  }};
}
