import test from 'node:test';
import assert from 'node:assert/strict';
import {teamCommand,teamPermission,validTeamIds} from '../src/services/team.mjs';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const owner='owner@example.org';
const draft={action:'invite',project:' Project A ',role:'viewer',email:'Team@example.org',ids:[3,1]};
const input={id:'a'.repeat(32),revision:1};
test('team shares require exact fields and distinct owned ID candidates',()=>{
  assert.deepEqual(teamCommand(draft,owner),{...draft,project:'Project A',ids:[1,3],email:'team@example.org'});
  for(const change of [{role:'admin'},{cookies:'x'},{project:'a\n'},{project:' '},{ids:[]},{ids:[1,1]},{ids:[0]},{ids:['1']},{email:owner.toUpperCase()},{email:'bad'}]){
    assert.throws(()=>teamCommand({...draft,...change},owner));
  }
  assert.ok(validTeamIds(Array.from({length:200},(_,i)=>i+1)));
  assert.equal(validTeamIds(Array.from({length:201},(_,i)=>i+1)),false);
});
test('team commands cannot change owners, bypass revisions or attach secrets as fields',()=>{
  for(const row of [{action:'accept',code:'a'.repeat(64)},{action:'leave',...input},{action:'role',...input,role:'contributor'},{action:'note',...input,note:'Review'}]){
    assert.deepEqual(teamCommand(row,owner),row);
    assert.throws(()=>teamCommand({...row,owner:1},owner));
  }
  for(const bad of [{action:'accept',code:'q'.repeat(64)},{...input,action:'note',note:'x'.repeat(501)},{...input,action:'revoke',revision:0}]){
    assert.throws(()=>teamCommand(bad,owner));
  }
});
test('only owners change access and only contributors edit the shared note',()=>{
  for(const role of ['viewer','contributor']){
    for(const op of ['role','revoke','note','leave','delete','launch']){
      assert.equal(teamPermission(true,false,role,op),['revoke','role','note'].includes(op));
      assert.equal(teamPermission(false,true,role,op),op==='leave'||(op==='note'&&role==='contributor'));
      assert.equal(teamPermission(false,false,role,op),false);
    }
  }
});
test('shared cards escape markup and show only permitted actions',async()=>{
  const code=await readFile(new URL('../src/pages/team.js',import.meta.url),'utf8');
  const data={...draft,...input,project:'<script>',owner:false,profiles:[],note:'<input>'};
  const render=opts=>runInNewContext(code+'; teamCard(s)',{s:{...data,...opts},esc:s=>String(s).replaceAll('<','&lt;')});
  const viewer=render({});
  assert.doesNotMatch(viewer,/data-note|data-team="revoke"|<script>|<input>/);
  assert.match(viewer,/data-team="leave"/);
  assert.match(render({role:'contributor'}),/data-note/);
  assert.match(render({owner:true}),/data-team="role"/);
});
