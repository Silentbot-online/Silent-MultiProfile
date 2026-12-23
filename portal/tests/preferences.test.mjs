import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultPreferences,handlePreferences,validPreferences} from '../src/services/preferences.mjs';

const defaults={start:'overview',preset:0,quick:true,order:'updated_at:down',density:'comfortable',
  motion:'system',showTools:true,protectExports:false,profileReview:true,fileCheck:true};
const base={revision:0,settings:defaults};

test('workspace defaults and valid setting choices have a strict wire format',()=>{
  assert.deepEqual(defaultPreferences,defaults);
  assert.ok(Object.isFrozen(defaultPreferences));
  assert.ok(validPreferences(base));
  const choices={
    start:['overview','profiles','devices','browsers','team','account','activity','settings'],
    preset:[0,1,2,3,4,5,6,7,8],order:['updated_at:up','updated_at:down','created_at:up','created_at:down','name:up','name:down'],
    density:['comfortable','compact'],motion:['reduced','system']
  };
  for(const [key,value] of Object.entries(defaults)){
    for(const choice of choices[key]??[true,false]){
      assert.equal(validPreferences({revision:19,settings:{...defaults,[key]:choice}}),true,key);
    }
    const partial={...defaults};
    delete partial[key];
    assert.equal(validPreferences({revision:1,settings:partial}),false,key);
    for(const bad of [undefined,null,{},[],...typeof value==='boolean'?['true','false',1,0]:[true,false]]){
      assert.equal(validPreferences({revision:7,settings:{...defaults,[key]:bad}}),false,key);
    }
  }
});

test('workspace preferences reject injected fields, invalid revisions and unsafe navigation values',()=>{
  for(const revision of [null,-1,0.3,'1',NaN,{},false,4294967295,Number.MAX_SAFE_INTEGER]){
    assert.equal(validPreferences({...base,revision}),false);
  }
  for(const wrong of [null,[],{},{...base,owner_id:1},{...base,settings:[]},Object.create(base)]){
    assert.equal(validPreferences(wrong),false);
  }
  for(const extra of [{user_id:1},{start:'admin'},{start:'/dashboard'},{start:'https://example.org'},
    {order:'name:asc'},{density:'CAPS'},{motion:'off'},{preset:-1},{preset:1.5},{preset:9},{preset:'1'},
    JSON.parse('{"__proto__":{"x":true}}')]){
    assert.equal(validPreferences({...base,settings:{...defaults,...extra}}),false);
  }
});

test('anonymous requests, foreign selectors, invalid verbs and malformed saves fail before storage access',async()=>{
  const ctx={user:{id:'sid',user_id:1,uuid:'account'},url:new URL('https://example.org/api/account/preferences'),
    response:(_,status)=>status,readJson:async(_,limit)=>{assert.equal(limit,4096);return {revision:0};}};
  assert.equal(await handlePreferences({...ctx,method:'GET',user:null}),401);
  assert.equal(await handlePreferences({...ctx,method:'PUT',user:{user_id:1}}),401);
  assert.equal(await handlePreferences({...ctx,method:'GET',url:new URL('?owner=3',ctx.url)}),400);
  assert.equal(await handlePreferences({...ctx,method:'DELETE'}),405);
  assert.equal(await handlePreferences({...ctx,method:'PUT'}),400);
});
