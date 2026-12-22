import test from 'node:test';
import assert from 'node:assert/strict';
import {profileToolsData,handleProfileTools} from '../src/services/profile-tools.mjs';
const preset={name:'Mobile',os:'Android',browser:'Samsung Internet',device_type:'phone'};
const base={revision:0,pins:[9,2],presets:[preset],addons:['tags','layout']};
test('profile tools keep pin order and normalize named device presets',()=>{
  assert.deepEqual(profileToolsData({...base,presets:[{...preset,name:' Mobile '}]}),base);
  const full=Array.from({length:20},(_,i)=>i+1);
  assert.ok(profileToolsData({...base,pins:full,presets:full.map(id=>({...preset,name:String(id)}))}));
  for(const pins of [[...full,21],[1,1],[0],['2'],[1.5],[-1],[Number.MAX_SAFE_INTEGER+1]])
    assert.equal(profileToolsData({...base,pins}),null);
});
test('profile tools reject unknown keys, duplicate names, external plugins and unsupported browser pairs',()=>{
  for(const patch of [{name:' '},{name:'x'.repeat(49)},{name:'x\ny'},{os:'iOS'},{os:'__proto__'},{browser:'Safari'},{device_type:'tv'},{device_type:'desktop'},{secret:'x'}])
    assert.equal(profileToolsData({...base,presets:[{...preset,...patch}]}),null);
  for(const patch of [{owner_id:2},{revision:'2'},{revision:-1},{presets:[preset,{...preset,name:' MOBILE '}]},
    {addons:['layout','layout']},{addons:['https://example.org']},{addons:[null]},
    {presets:Array.from({length:21},(_,i)=>({...preset,name:String(i)}))}])
    assert.equal(profileToolsData({...base,...patch}),null);
});
test('profile tools reject anonymous, malformed and account-selecting calls before SQL',async()=>{
  const c={method:'PUT',url:new URL('https://example.org/'),readJson:async()=>({}),response:(_,code)=>code};
  assert.equal(await handleProfileTools(c),401);
  c.user={user_id:1,uuid:'u',id:'s'};
  assert.equal(await handleProfileTools(c),400);
  assert.equal(await handleProfileTools({...c,method:'GET',url:new URL('?id=4',c.url)}),400);
  assert.equal(await handleProfileTools({...c,method:'POST'}),405);
});
