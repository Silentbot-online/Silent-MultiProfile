import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {profileBatchData} from '../src/services/profiles.mjs';

const code=(await Promise.all(['components/workspace','pages/browsers','pages/dashboard','pages/xlsx','pages/import-profiles'].map(
  path=>readFile(new URL('../src/'+path+'.js',import.meta.url),'utf8')))).join('\n');
const ui=runInNewContext(code+'\n;({exportCsv:profileCsvText,sample:mpImportSample,read:mpImportRead,normalize:mpImportRows,generate:mpImportGenerate,presets:quickDevices})',
  {URL,URLSearchParams,TextEncoder,TextDecoder});
const csv=text=>ui.read(new File([text],'profiles.CSV'));
const json=rows=>ui.read(new File([JSON.stringify(rows)],'profiles.json'));

test('profile export round trips supported fields in order and excludes private metadata',async()=>{
  const values=[{name:'Design, "alpha"',homepage:'https://example.org/',device_type:'desktop',os:'Windows',browser:'Opera',notes:'#QA\n#বাংলা'},
    {name:'Office',homepage:'',device_type:'phone',os:'Android',browser:'Chrome',notes:'ABC'}];
  const output=ui.exportCsv(values.map(p=>({...p,id:302,user_id:457,token:'hidden',other:'private'})));
  assert.ok(output.startsWith('\ufeffname,homepage,device_type,os,browser,notes\r\n'));
  assert.doesNotMatch(output,/hidden|private|302|457/);
  assert.deepEqual(JSON.parse(JSON.stringify(await csv(output))),values);
  assert.equal(ui.exportCsv(Array(28).fill(values[1])).split('\r\n').length,30);
});

test('profile export escapes spreadsheet commands and refuses private codes before download',()=>{
  for(const value of ['=1+1','  +1','\u200b-1','@example','\uff1d1','\uff0b1']){
    const output=ui.exportCsv([{name:'Test',notes:value}]);
    assert.ok(output.endsWith('"\''+value+'"\r\n'));
  }
  for(const row of [{notes:'token: private'},{homepage:'https://example.org/#reset=private'},{homepage:'https://x:y@example.org/'}]){
    assert.throws(()=>ui.exportCsv([{name:'Good'},{name:'Blocked',...row}]),/row 2/);
  }
  assert.throws(()=>ui.exportCsv([]));
});

test('sample CSV and all generated presets pass the actual batch validator',async()=>{
  const rows=await csv('\uFEFF'+ui.sample);
  assert.equal(profileBatchData({profiles:rows}).length,2);
  assert.equal(rows[0].notes,'Design, review');
  assert.equal(rows[1].os,'iOS');
  ui.presets.forEach(([title,kind,os,browser],i)=>{
    const records=ui.generate('Desk',20,i);
    assert.equal(records[0].name,'Desk 01');
    assert.equal(records[19].name,'Desk 20');
    assert.equal(records[0].device_type,kind);
    assert.equal(records[0].browser,browser);
    assert.equal(records[0].os,os);
    assert.equal(profileBatchData({profiles:records}).length,20,title);
  });
  for(const count of [0,-1,1.5,201])assert.throws(()=>ui.generate('Desk',count,0));
});

test('manual, CSV and JSON bulk review accept 200 settings records and reject 201',async()=>{
  const source=Array.from({length:200},(_,i)=>({name:'Review '+(i+1)}));
  for(const rows of [ui.generate('Draft',200,0),await json(source),await csv('name\n'+source.map(r=>r.name).join('\n'))]){
    assert.equal(rows.length,200);
    assert.equal(profileBatchData({profiles:rows}).length,200);
    assert.ok(rows[199].name.endsWith('200'));
    assert.equal(new Set(rows.map(r=>r.name)).size,200);
    assert.ok(rows.every(r=>Object.keys(r).every(k=>['name','homepage','device_type','os','browser','notes'].includes(k))));
  }
  await assert.rejects(csv('name\n'+source.map(r=>r.name).join('\n')+'\nExtra'),/200/);
  await assert.rejects(json([...source,{name:'Extra'}]),/200/);
  await assert.rejects(ui.read(new File(['x'.repeat(2000001)],'profiles.xlsx')),/2 MB/);
  await assert.rejects(ui.read(new File(['garbage'],'profiles.XLSX')),/valid.*XLSX/);
  await assert.rejects(ui.read(new File(['garbage'],'profiles.xlsm')),/CSV, JSON or XLSX/);
  const oversized=source.map(r=>({...r,notes:'\u0001'.repeat(2000)}));
  assert.throws(()=>ui.normalize(oversized),/too large/);
});

test('CSV accepts quoted commas, escaped quotes, multiline notes, UTF-8 and CRLF',async()=>{
  const rows=await csv('Name,notes,browser\r\n"Team, ""Blue""","First\nNext",edge\r\nকাজ,ওয়েব,Firefox\r\n');
  assert.equal(rows[0].name,'Team, "Blue"');
  assert.equal(rows[0].notes,'First\nNext');
  assert.equal(rows[0].browser,'Edge');
  assert.equal(rows[1].name,'কাজ');
  assert.equal(rows.length,2);
});

test('JSON normalizes only supported settings, including full Unicode batches',async()=>{
  const list=await json({profiles:[{name:'Tablet',device_type:'Tablet',browser:'Samsung Internet'}]});
  assert.equal(list[0].os,'Android');
  const rows=await json(Array.from({length:20},(_,i)=>({name:'Case '+i,notes:'界'.repeat(2000)})));
  assert.equal(profileBatchData({profiles:rows}).length,20);
});

test('CSV diagnostics identify physical lines across blanks and multiline fields without echoing private text',async()=>{
  const rows='name,notes\r\n\r\nDesign,"Planning\r\nReview"\r\n';
  await assert.rejects(csv(rows+'design,ok\r\nOps,token=private-value\r\n,missing\r\n'),err=>{
    assert.match(err.message,/CSV line 5 .*CSV line 3/);
    assert.match(err.message,/CSV line 6 .*Remove credentials/);
    assert.match(err.message,/CSV line 7 .*Enter a name/);
    assert.doesNotMatch(err.message,/private-value/);
    return true;
  });
  await assert.rejects(csv(rows+'Delivery,"first\nsecond'),/CSV line 5 .*Close/);
  await assert.rejects(csv(rows+'Delivery\nReview,ok,extra'),/CSV line 5 .*2 columns.*1\.\nCSV line 6 .*2 columns.*3\./);
  const fixed=await csv(rows+'Ops,#Review\r\n');
  assert.equal(fixed[1].notes,'#Review');
  assert.equal(profileBatchData({profiles:fixed}).length,2);
});

test('JSON lists multiple row errors and rejects the entire batch',async()=>{
  await assert.rejects(json([{name:'Team'},{name:'team'},{name:'QA',device_type:'phone',os:'Linux'}]),
    /Profile 2 .*Profile 1.*\nProfile 3 .*matching/);
});

test('malformed input or unsafe records stop the whole batch, allowing a corrected file',async()=>{
  for(const text of ['name,name\nabc,abc','name\n"a','name\n"a"b','name,notes\nA','name\nDesk\ndesk',
      'name,cookies\nA,x','name,owner\nA,5','name\n','name\nA,B','notes\nA']){
    await assert.rejects(csv(text));
  }
  for(const row of [{name:'x',password:'test'},{name:'x',id:4},{name:'x',notes:{}},{name:'x',notes:'Cookie: hidden'},
      {name:'x',os:'iOS',device_type:'desktop'},{name:'x',browser:'Safari',os:'Windows'},
      {name:'x',homepage:'javascript:void(0)'},{name:'x',homepage:'https://user@example.org/'},
      {name:'x',homepage:'https://example.org/#verify=hidden'},{name:'x',homepage:'https://example.org/?%74oken=test'}]){
    await assert.rejects(json([{name:'Valid'},row]),/Profile 2/);
  }
  await assert.rejects(ui.read(new File(['[invalid'],'bad.json')));
  await assert.rejects(ui.read(new File(['test'],'bad.txt')));
  await assert.rejects(ui.read(new File([Uint8Array.of(255)],'invalid.csv')),/UTF-8/);
  await assert.rejects(csv('a'.repeat(2000001)),/2 MB/);
  await assert.rejects(json(Array.from({length:201},(_,i)=>({name:String(i)}))));
  assert.equal((await csv('name\nCorrected'))[0].name,'Corrected');
});
