import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../dist/app.js',import.meta.url),'utf8');
const evaluate=expr=>runInNewContext(source+'\n'+expr,{URL,URLSearchParams,document:{getElementById:()=>null},location:{pathname:'/',search:'',hash:''}});

test('delete is only offered for archived rows with server confirmation, with no embedded token',()=>{
  const fixture='const row={id:11,name:"<Example>",deleteToken:"never-display"};';
  assert.doesNotMatch(evaluate(fixture+'profileRowActions(row,false)'),/data-op="delete"/);
  assert.doesNotMatch(evaluate('archiveMode=true;profileRowActions({id:1},false)'),/data-op="delete"/);
  const actions=evaluate(fixture+'archiveMode=true;profileRowActions(row,false)');
  assert.match(actions,/data-op="restore"/);
  assert.match(actions,/data-op="delete"/);
  assert.doesNotMatch(actions,/never-display|<Example>/);
  const review=evaluate(fixture+'deleteProfileNotice(row)');
  assert.match(review,/P-0011/);
  assert.match(review,/type="submit"[^>]*disabled/);
  assert.match(review,/&lt;Example&gt;/);
  assert.doesNotMatch(review,/never-display/);
  assert.equal(evaluate('activityLabel("profile.deleted")'),'Profile permanently deleted');
});
test('create uses an opt-in report and an editable blank expected address',()=>{
  const html=evaluate('profileEditorMarkup(null,null,()=> "")');
  assert.match(html,/name="expectedIp"/);
  for(const id of ['create-ip','create-check','create-use'])assert.match(html,new RegExp('id="'+id+'"'));
  assert.match(html,/id="create-use" hidden/);
  assert.doesNotMatch(evaluate('profileEditorMarkup({id:4,name:"Demo"},null,()=> "")'),/name="expectedIp"/);
});
test('device search handles profile ID, browser, missing readings and comparison status',()=>{
  const row='const row={id:22,browser:"Edge",os:"Windows",name:"Service",device_type:"desktop"};';
  const check=(...args)=>evaluate(row+'networkMatch(row,...'+JSON.stringify(args)+')');
  assert.ok(check('p-0022','chosen',true));
  assert.ok(check('edg','empty',false));
  assert.ok(check('serv','same',false,'192.0.2.1','192.0.2.1'));
  assert.ok(check('desktop','different',false,'192.0.2.1','192.0.2.2'));
  assert.ok(!check('other','all',false));
  assert.ok(!check('','different',false,'192.0.2.1',''));
  assert.ok(!check('','same',false,'',''));
});