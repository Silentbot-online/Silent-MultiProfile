import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
const app=await readFile(new URL('../dist/app.js',import.meta.url),'utf8');
const evaluate=code=>runInNewContext(app+'\n'+code,{URL,URLSearchParams,document:{getElementById:()=>null},location:{pathname:'/',search:'',hash:''}});
test('configuration picker uses actual sign-ins and saved profiles without copying private fields',()=>{
  const html=evaluate(`devices=[{id:'smp:75213acb',current:true,browser:'Chrome',system:'Windows',kind:'Desktop',label:'<First>'}];
    profiles=[{id:4,name:'Client',notes:'private',browser:'Safari',os:'iOS',device_type:'phone',homepage:'https://example.org'}];
    configRows(availableConfigurations())`);
  for(const text of ['&lt;First&gt;','Signed in','P-0004','Client','iPhone','Chrome'])assert.ok(html.includes(text));
  assert.doesNotMatch(html,/private|example.org|<First>/);
  assert.match(evaluate('configRows(availableConfigurations(),"Windows","iOS")'),/No matching/);
});
test('quick preset zero, switch off, sorted list and safe editor markup',()=>{
  assert.equal(evaluate('profileTableState.quick=true;profileTableState.preset=0;quickProfilePreset()'),0);
  assert.equal(evaluate('profileTableState.quick=false;quickProfilePreset()'),null);
  assert.equal(evaluate('profiles=[{id:1,name:"Mine",os:"Windows"},{id:2,name:"Help",os:"Linux"}];profileTableState.os="Linux";matchingProfiles()[0].id'),2);
  const html=evaluate('profileEditorMarkup({id:10,name:"<New>",notes:"</textarea>"},null,()=> "")');
  for(const text of ['&lt;New&gt;','P-0010','&lt;/textarea&gt;','save-open','reset-profile','config-pool','Save profile'])assert.ok(html.includes(text));
});
test('note tags normalize only comparison keys and distinguish Unicode, prefixes and URL fragments',()=>{
  const note='#QA #qa #qa2 #বাংলা #é #e\u0301 https://example.org/#fragment #project-2 #ops_team';
  assert.deepEqual(JSON.parse(evaluate(`JSON.stringify([...profileTags(${JSON.stringify(note)})])`)),[
    ['qa','QA'],['qa2','qa2'],['বাংলা','বাংলা'],['é','é'],['project-2','project-2'],['ops_team','ops_team']
  ]);
  assert.equal(evaluate('profileTags("#"+"x".repeat(49)).size'),0);
  assert.equal(evaluate('bulkTagLabel(" #Project_1 ")'),'Project_1');
  for(const input of ['#','##qa','-start','two tags','x'.repeat(49),'#<img>']){
    assert.equal(evaluate(`bulkTagLabel(${JSON.stringify(input)})`),'');
  }
});
test('tag filtering intersects platform and device, and CSV includes only visible or checked rows',()=>{
  const fixture=`
    profiles=[{id:1,name:'One',notes:'#QA',os:'Windows',device_type:'desktop'},
      {id:2,name:'Two',notes:'#qa2',os:'Windows',device_type:'desktop'},
      {id:3,name:'Three',notes:'#qa',os:'Linux',device_type:'desktop'},
      {id:4,name:'Four',notes:'#qa',os:'Windows',device_type:'laptop'}];
    archived=[{id:5,name:'Five',notes:'#qa #old'}];
    profileTableState.tag='qa';
  `;
  const ids='profileExportRows(matchingProfiles()).map(row=>row.id).join(",")';
  assert.equal(evaluate(fixture+ids),'4,3,1');
  assert.equal(evaluate(fixture+'profileTableState.checked=new Set([1,2,3]);'+ids),'3,1');
  assert.equal(evaluate(fixture+'deviceFilter="desktop";profileTableState.os="Windows";'+ids),'1');
  assert.equal(evaluate(fixture+'archiveMode=true;'+ids),'5');
  assert.doesNotMatch(evaluate(fixture+'profileTagOptions()'),/#old/);
  const html=evaluate(fixture+'profileTableState.checked.add(1);profileRows()');
  assert.match(html,/1 selected/);
  assert.match(html,/CSV includes notes and homepages/);
  assert.match(html,/data-pt-tag="qa"/);
  assert.match(html,/id="pt-bulk-tag"/);
  assert.doesNotMatch(evaluate(fixture+'archiveMode=true;profileTableState.checked.add(5);profileRows()'),/pt-bulk-tag/);
  assert.match(evaluate('profileTagTools(200)'),/pt-bulk-tag/);
  assert.doesNotMatch(evaluate('profileTagTools(201)'),/pt-bulk-tag/);
  assert.match(evaluate('profileRows()'),/id="pt-export"[^>]*disabled/);
});
test('session expiration clears profile filters, selection and pending confirmations',()=>{
  assert.equal(evaluate(`
    profileTableState.checked.add(3);
    profileTableState.confirm=archiveMode=true;
    confirmAction=queryText=deviceFilter=profileTableState.os=profileTableState.tag='client';
    clearProfileView();
    [profileTableState.checked.size,profileTableState.confirm,archiveMode,confirmAction,
      queryText,deviceFilter,profileTableState.os,profileTableState.tag].every(value=>!value)
  `),true);
});

test('pinned profiles sort first and filtering, tags, custom presets and session cleanup stay independent',()=>{
  const fixture=`
    profiles=[{id:1,name:'A',notes:'#Ops'},{id:2,name:'B',notes:'#ops #project'}];
    profileTableState.sort='name';profileTableState.descending=false;
    acceptProfileTools({revision:1,pins:[2],presets:[{name:'<demo>',os:'Linux',device_type:'laptop',browser:'Firefox'}],addons:['tags','layout']});
  `;
  assert.equal(evaluate(fixture+'matchingProfiles().map(p=>p.id).join(",")'),'2,1');
  assert.equal(evaluate(fixture+'onlyPinned=true;matchingProfiles().length'),1);
  assert.match(evaluate(fixture+'pinAction(profiles[1])'),/aria-pressed="true"/);
  assert.match(evaluate(fixture+'tagShelf()'),/<b>2<\/b>/);
  assert.match(evaluate(fixture+'presetOptions()'),/&lt;demo&gt;/);
  assert.match(evaluate(fixture+'layoutCheck()'),/layout-readout/);
  assert.equal(evaluate(fixture+'onlyPinned=true;clearProfileView();profilePresets().length===9&&!onlyPinned&&!hasAddon("tags")'),true);
});
