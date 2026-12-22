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
