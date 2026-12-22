// Import only declarative profile settings. Files never leave the browser.
const mpImportKeys=['name','homepage','device_type','os','browser','notes'];
const mpImportSample=mpImportKeys.join(',')+'\r\n'+
  'Project Alpha,https://example.org/,desktop,Windows,Chrome,"Design, review"\r\n'+
  'Project Beta,,phone,iOS,Safari,Mobile review\r\n';

// Export just the six declarative fields. Never serialize the session, owner or full row.
function profileCsvText(rows){
  if(!Array.isArray(rows)||!rows.length)throw Error('Select at least one profile to export.');
  function quote(value){
    const text=String(value??'');
    const safe=/^[\s\p{Cf}\p{Cc}]*[=+\-@\uff1d\uff0b\uff0d\uff20]/u.test(text)?"'"+text:text;
    return '"'+safe.replaceAll('"','""')+'"';
  }
  const lines=[mpImportKeys.join(',')];
  for(const [index,row] of rows.entries()){
    // Validate the same sensitive fields as import, without requiring unique names
    // across the entire account or changing persisted browser preferences.
    try{mpImportRows([{name:row.name,homepage:row.homepage??'',notes:row.notes??''}]);}
    catch{throw Error('Review the name, homepage and notes of row '+(index+1)+' for invalid text or private codes before exporting.');}
    lines.push(mpImportKeys.map(key=>quote(row[key])).join(','));
  }
  return '\ufeff'+lines.join('\r\n')+'\r\n';
}
function downloadProfilesCsv(rows){
  if(!me||pending||!rows.length)return;
  try{
    const file=new Blob([profileCsvText(rows)],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(file);
    const link=document.createElement('a');
    link.download='Silent-MultiProfile-profiles-'+new Date().toISOString().slice(0,10)+'.csv';
    link.href=url;document.body.appendChild(link);
    try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  }catch(err){
    flash(err.message||'Could not save the profile CSV.',true);
  }
}
function mpImportCSV(source,lines){
  const records=[];
  let record=[],field='',quoted=false,closed=false,line=1,start=1;
  function malformed(message){throw Error('CSV line '+start+' — '+message);}
  function finishField(){
    if(record.length>=mpImportKeys.length)malformed('Use only the six supported columns.');
    record.push(field);field='';closed=false;
  }
  function finishRow(){
    finishField();
    if(record.length>1||record[0].trim())records.push({record,start});
    if(records.length>201)throw Error('Import at most 200 profiles at a time.');
    record=[];
  }
  for(let i=0;i<source.length;i++){
    const ch=source[i];
    if(quoted){
      // Report the file's physical line numbers even with multiline notes.
      if(ch==='\r'||(ch==='\n'&&source[i-1]!=='\r'))line++;
      if(ch!=='"')field+=ch;
      else if(source[i+1]==='"'){field+='"';i++;}
      else{quoted=false;closed=true;}
    }else if(ch===',')finishField();
    else if(ch==='\n'||ch==='\r'){
      if(ch==='\r'&&source[i+1]==='\n')i++;
      finishRow();start=++line;
    }else if(ch==='"'&&!field&&!closed)quoted=true;
    else if(closed||ch==='"')malformed('Check the quotation marks in this record.');
    else field+=ch;
  }
  if(quoted)malformed('Close the last quoted CSV field.');
  finishRow();
  const columns=(records.shift()?.record||[]).map(c=>c.trim().toLowerCase());
  if(!columns.includes('name')||new Set(columns).size!==columns.length||columns.some(key=>!mpImportKeys.includes(key))){
    throw Error('Use the sample CSV headers, including name. Remove extra or duplicate columns.');
  }
  const errors=[];
  const rows=records.map(({record,start},i)=>{
    if(lines)lines.push(start);
    if(record.length!==columns.length)errors.push('CSV line '+start+' — Expected '+columns.length+' columns and found '+record.length+'.');
    return Object.fromEntries(columns.map((key,j)=>[key,record[j]]));
  });
  if(errors.length)throw Error(errors.join('\n'));
  return rows;
}

function mpImportRows(data,lines=[],label='CSV line '){
  if(!Array.isArray(data)||!data.length||data.length>200)throw Error('Choose between 1 and 200 profiles.');
  const seen=new Map(),errors=[];
  const locationOf=i=>lines[i]?label+lines[i]:'Profile '+(i+1);
  function validate(row,i){
    const invalid=message=>{throw Error(locationOf(i)+' — '+message);};
    if(!row||Array.isArray(row)||typeof row!=='object'||Object.keys(row).some(key=>!mpImportKeys.includes(key)))invalid('Use only the six fields in the sample.');
    if(Object.values(row).some(value=>typeof value!=='string'||/[\uD800-\uDFFF]/u.test(value)))invalid('All fields must contain valid text.');
    const read=key=>Object.hasOwn(row,key)?row[key].trim():'';
    const name=read('name'),notes=read('notes'),url=read('homepage');
    if(!name||name.length>140||/[\u0000-\u001f\u007f]/.test(name))invalid('Enter a name of 1 to 140 characters on one line.');
    if(notes.length>2000||notes.includes('\0'))invalid('Use up to 2,000 characters for notes.');
    if(/\b(?:password|passwd|cookies?|token|access_token|secret|authorization|api[_ -]?key|session[_ -]?id)\s*[:=]/i.test(name+' '+notes))invalid('Remove credentials and session information.');
    const key=name.normalize('NFC').toLowerCase();
    if(seen.has(key))invalid('Name already used in '+locationOf(seen.get(key))+'. Use a different name.');
    seen.set(key,i);
    const homepage=url?safeHome(url):'';
    if(url&&(!homepage||url.length>500||homepage.length>500))invalid('Use a public HTTP or HTTPS homepage without credentials.');
    if(homepage){
      const parsed=new URL(homepage);
      const fragment=new URLSearchParams(parsed.hash.slice(1).split('?').pop());
      for(const key of [...parsed.searchParams.keys(),...fragment.keys()]){
        if(/^(?:password|passwd|pass|pwd|secret|token|code|access_token|refresh_token|id_token|api[_-]?key|auth|session(?:_?id)?|cookies?|verify|reset)$/i.test(key))invalid('Remove credentials and access codes from the homepage.');
      }
    }
    const pick=(key,values,fallback)=>{
      const raw=read(key);
      if(!raw)return fallback;
      const match=values.find(x=>x.toLowerCase()===raw.toLowerCase());
      if(!match)invalid('Check the '+key.replace('_',' ')+' value.');
      return match;
    };
    const mobile=kind=>kind==='phone'||kind==='tablet';
    const os=pick('os',platforms,mobile(read('device_type').toLowerCase())?'Android':'Windows');
    const isMobile=os==='Android'||os==='iOS';
    const device_type=pick('device_type',deviceTypes,isMobile?'phone':'desktop');
    const browser=pick('browser',browsers,os==='iOS'||os==='MacOS'?'Safari':'Chrome');
    if(isMobile!==mobile(device_type))invalid('Choose a device type matching the platform.');
    if(!browserSource(browser,os))invalid('Choose a browser available on that platform.');
    return {name,homepage,device_type,os,browser,notes};
  }
  // Never preview a partial import. Include one actionable problem per invalid
  // record, without displaying file contents such as private URLs or tokens.
  const rows=data.map((row,i)=>{
    try{return validate(row,i);}
    catch(err){errors.push(err.message);}
  });
  if(errors.length)throw Error(errors.join('\n'));
  if(new TextEncoder().encode(JSON.stringify({profiles:rows})).byteLength>2000000)throw Error('This batch is too large. Split it into smaller files.');
  return rows;
}

async function mpImportRead(file){
  if(!file||!/\.(csv|json|xlsx)$/i.test(file.name))throw Error('Choose one CSV, JSON or XLSX file.');
  if(file.size>2000000)throw Error('Choose a file no larger than 2 MB.');
  if(/\.xlsx$/i.test(file.name)){
    const {rows,lines}=await mpBook.read(new Uint8Array(await file.arrayBuffer()),mpImportKeys);
    return mpImportRows(rows,lines,'XLSX row ');
  }
  let text;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
  catch{throw Error('Unable to read the file. Save it as UTF-8 and try again.');}
  if(/\.csv$/i.test(file.name)){
    const lines=[];
    return mpImportRows(mpImportCSV(text,lines),lines);
  }
  let parsed;
  try{parsed=JSON.parse(text);}catch{throw Error('Check the JSON syntax. Use an array of profile objects.');}
  if(parsed&&Object.keys(parsed).length===1&&Array.isArray(parsed.profiles))parsed=parsed.profiles;
  return mpImportRows(parsed);
}

function mpImportGenerate(prefix,count,preset){
  if(!prefix.trim())throw Error('Enter a name prefix.');
  if(!Number.isInteger(count)||count<1||count>200)throw Error('Enter a whole number from 1 to 200.');
  const [,device_type,os,browser]=profilePresets()[preset];
  return mpImportRows(Array.from({length:count},(_,i)=>({
    name:prefix.trim()+' '+String(i+1).padStart(2,'0'),device_type,os,browser
  })));
}

function showProfileImport(){
  const slot=document.getElementById('editor');
  if(!slot||!me||pending)return;
  const previous=document.activeElement,owner=me.id;
  const panel=document.createElement('section');
  panel.className='card profile-editor mp-import-panel';
  panel.setAttribute('aria-labelledby','mp-import-heading');
  panel.innerHTML=`<h2 id="mp-import-heading" tabindex="-1">Add profiles in bulk</h2>
    <p class="hint">Review up to 200 profiles. Only selected settings are sent when you confirm.</p>
    <form id="mp-import-form" class="form">
      <fieldset class="mp-import-fields">
        <div class="mp-import-modes" role="group" aria-label="Profile source">
          <button type="button" data-mode="file" aria-pressed="true">Import a file</button>
          <button type="button" data-mode="manual" aria-pressed="false">Generate names</button>
        </div>
        <section class="mp-import-file">
          <div class="mp-import-drop">
            <strong>Drop a CSV, JSON or XLSX file here</strong>
            <input type="file" hidden accept=".csv,.json,.xlsx,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
            <button type="button" class="btn ghost mp-import-browse">Browse files</button>
            <span>2 MB maximum · Save CSV and JSON as UTF-8</span>
          </div>
          <div class="mp-import-templates">
            <button type="button" class="mp-import-sample" id="mp-import-csv">Download sample CSV</button>
            <button type="button" class="mp-import-sample" id="mp-import-xlsx">Download XLSX template</button>
          </div>
          <p class="form-help">Replace the sample rows. Use one visible XLSX sheet with plain text cells, a CSV or a JSON array. Only <code>name</code> is required. Add <code>#Design</code> in notes to group projects.</p>
          <details class="mp-import-guide"><summary>File format and privacy</summary>
            <p class="form-help">Use <code>name, homepage, device_type, os, browser, notes</code>. Enter homepages as plain text. Remove formulas, hyperlinks and hidden rows. Never include passwords, cookies, session codes or private links. Review the selected rows before creating profiles.</p>
          </details>
        </section>
        <fieldset class="mp-import-fields mp-import-manual" hidden disabled>
          <div class="mp-import-settings">
            <label>Name prefix<input class="field" name="prefix" maxlength="136" placeholder="Project" autocomplete="off"></label>
            <label>Count<input class="field" name="quantity" type="number" min="1" max="200" step="1" value="3" inputmode="numeric"></label>
            <label>Device and browser<select class="field" name="preset">${profilePresets().map(([title,,,brand],i)=>`<option value="${i}">${esc(title)} · ${esc(brand)}</option>`).join('')}</select></label>
          </div>
          <p class="form-help">Each name gets a number, starting at 01. You can edit each profile after saving.</p>
        </fieldset>
      </fieldset>
      <div role="alert" class="mp-import-error"></div>
      <div class="mp-import-summary">
        <label hidden><input type="checkbox" id="mp-import-all" aria-controls="mp-import-review"> Select all</label>
        <div class="mp-import-count" role="status" aria-atomic="true"></div>
      </div>
      <ol id="mp-import-review" class="mp-import-preview" aria-label="Choose profiles to save" hidden></ol>
      <section class="mp-import-confirmation" aria-labelledby="mp-import-question" hidden>
        <h3 id="mp-import-question" tabindex="-1"></h3>
        <p class="form-help">These will be new records in your account. Existing profiles stay unchanged.</p>
        <div class="actions">
          <button type="button" class="btn" id="mp-import-confirm">Confirm creation</button>
          <button type="button" class="btn ghost" id="mp-import-revise">Review selection</button>
        </div>
      </section>
      <div class="actions">
        <button type="submit" class="btn" disabled>Create profiles</button>
        <button type="button" class="btn ghost mp-import-cancel">Cancel</button>
      </div>
    </form>`;
  slot.replaceChildren(panel);
  const get=selector=>panel.querySelector(selector);
  const form=get('form'),fields=get('fieldset'),fileInput=get('[type=file]'),drop=get('.mp-import-drop');
  const upload=get('.mp-import-file'),manual=get('.mp-import-manual');
  const preview=get('ol'),count=get('[role=status]'),errorBox=get('[role=alert]');
  const all=get('#mp-import-all');
  const submit=get('[type=submit]'),cancel=get('.mp-import-cancel');
  const review=get('.mp-import-confirmation'),confirm=get('#mp-import-confirm'),revise=get('#mp-import-revise');
  let rowsInView=[],batch=[],serial=0,busy=false,reading=false;
  function lockRows(locked){
    fields.disabled=all.disabled=locked;
    for(const item of preview.querySelectorAll('[data-mp-row]'))item.disabled=locked;
  }
  function resume(){
    if(busy)return;
    review.hidden=true;
    submit.parentElement.hidden=false;
    lockRows(false);
    updateSelection();
    submit.focus();
  }
  function updateSelection(){
    const controls=preview.querySelectorAll('[data-mp-row]');
    batch=rowsInView.filter((row,index)=>controls[index].checked);
    all.checked=batch.length===rowsInView.length&&batch.length>0;
    all.indeterminate=batch.length>0&&!all.checked;
    count.textContent=rowsInView.length?batch.length+' of '+rowsInView.length+' selected':'';
    submit.disabled=busy||!batch.length;
    submit.textContent=batch.length?(batch.length>20?'Review ':'Create ')+batch.length+' '+(batch.length===1?'profile':'profiles'):'Create profiles';
  }
  all.onchange=()=>{
    for(const item of preview.querySelectorAll('[data-mp-row]'))item.checked=all.checked;
    updateSelection();
  };
  preview.onchange=updateSelection;
  function display(rows=[],issue='',note=''){
    rowsInView=rows;
    preview.hidden=all.parentElement.hidden=!rows.length;
    errorBox.textContent=issue;
    preview.innerHTML=rows.map((row,i)=>`<li><label>
      <input type="checkbox" checked data-mp-row aria-label="Include profile ${i+1}, ${esc(row.name)}">
      <span class="mp-import-entry"><strong>${esc(row.name)}</strong>
      <span>${esc([row.device_type,row.os,row.browser].join(' · '))}</span>
      ${row.homepage?'<span>'+esc(row.homepage)+'</span>':''}
      ${row.notes?'<small>'+esc(row.notes)+'</small>':''}</span></label></li>`).join('');
    preview.scrollTop=0;
    updateSelection();
    if(note)count.textContent=note;
  }
  function generate(){
    const {prefix,quantity,preset}=form.elements;
    try{display(mpImportGenerate(prefix.value,Number(quantity.value),Number(preset.value)));}
    catch(err){display([],err.message);}
  }
  function close(){
    if(busy)return;
    serial++;
    panel.remove();
    if(previous?.isConnected)previous.focus();
  }
  cancel.onclick=close;
  panel.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();if(review.hidden)close();else resume();}};
  const modes=panel.querySelectorAll('[data-mode]');
  for(const btn of modes)btn.onclick=()=>{
    if(busy||btn.getAttribute('aria-pressed')==='true')return;
    serial++;display();fileInput.value='';
    upload.hidden=btn.dataset.mode!=='file';manual.disabled=manual.hidden=!upload.hidden;
    for(const item of modes)item.setAttribute('aria-pressed',String(item===btn));
    if(!manual.hidden){
      form.elements.prefix.focus();
      if(form.elements.prefix.value)generate();
    }
  };
  manual.oninput=generate;
  async function select(files){
    if(busy||reading||upload.hidden||!review.hidden)return;
    reading=true;
    const browse=get('.mp-import-browse');
    browse.disabled=true;
    const current=++serial;
    display([], '', 'Reading the file on this device…');
    try{
      if(files.length!==1)throw Error('Choose one file at a time.');
      const rows=await mpImportRead(files[0]);
      if(serial===current)display(rows);
    }catch(err){if(serial===current)display([],err.message);}
    finally{reading=false;browse.disabled=false;}
  }
  get('.mp-import-browse').onclick=()=>fileInput.click();
  fileInput.onchange=()=>{if(fileInput.files.length)void select(fileInput.files);fileInput.value='';};
  drop.ondragover=e=>{e.preventDefault();if(!busy)drop.classList.add('mp-import-hover');};
  drop.ondragleave=()=>drop.classList.remove('mp-import-hover');
  drop.ondrop=e=>{e.preventDefault();drop.classList.remove('mp-import-hover');void select(e.dataTransfer.files);};
  function downloadSample(xlsx){
    const type=xlsx?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'text/csv;charset=utf-8';
    const url=URL.createObjectURL(new Blob([xlsx?mpBook.template():mpImportSample],{type}));
    const link=document.createElement('a');
    link.href=url;link.download='Silent-MultiProfile-sample.'+(xlsx?'xlsx':'csv');
    panel.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
  }
  get('#mp-import-csv').onclick=()=>downloadSample(false);
  get('#mp-import-xlsx').onclick=()=>downloadSample(true);
  revise.onclick=resume;
  confirm.onclick=()=>{if(!review.hidden)void save();};
  form.onsubmit=event=>{
    event.preventDefault();
    if(!batch.length||busy||pending||!review.hidden)return;
    if(batch.length<=20)return void save();
    lockRows(true);
    submit.parentElement.hidden=true;review.hidden=false;
    const question=get('#mp-import-question');
    question.textContent='Create '+batch.length+' new profiles?';
    question.focus();
  };
  async function save(){
    if(!batch.length||busy||pending||me?.id!==owner||!panel.isConnected)return;
    busy=pending=submit.disabled=cancel.disabled=confirm.disabled=revise.disabled=true;
    lockRows(true);
    errorBox.textContent='';
    count.textContent='Creating '+batch.length+'…';
    try{
      const result=await api('/api/profiles/batch',{method:'POST',body:{profiles:batch}});
      if(!result?.ok||result.count!==batch.length||!Array.isArray(result.ids)||result.ids.length!==batch.length)throw Error('Save was not confirmed. Refresh your profiles before retrying.');
      if(me?.id!==owner||!panel.isConnected)return;
      panel.remove();archiveMode=onlyPinned=false;deviceFilter=queryText=confirmAction='';
      profileTableState.tag=profileTableState.os=profileTableState.browser='';profileTableState.checked.clear();profileTableState.confirm=false;
      await loadView(batch.length+(batch.length===1?' profile created.':' profiles created.'));
    }catch(err){
      if(!me){panel.remove();return flash(err.message,true);}
      if(me.id!==owner||!panel.isConnected)return;
      busy=cancel.disabled=confirm.disabled=revise.disabled=false;
      errorBox.textContent=err.status?err.message:'Save could not be confirmed. Check your profile list before retrying.';
      resume();
    }finally{pending=false;}
  }
  get('h2').focus();
}
