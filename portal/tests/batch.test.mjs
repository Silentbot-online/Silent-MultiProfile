import test from 'node:test';
import assert from 'node:assert/strict';
import {handleProfile,isProfileRoute,profileBatchData,profileData} from '../src/services/profiles.mjs';

const endpoint='/api/profiles/batch';
const example={name:'  Work  ',notes:'  Client A  ',homepage:'https://example.org',
  browser:'Firefox',os:'Linux',device_type:'desktop'};

test('batch route accepts POST only and preserves existing numeric profile routes',()=>{
  assert.equal(isProfileRoute(endpoint,'POST'),true);
  for(const method of ['GET','PUT','DELETE','PATCH'])assert.equal(isProfileRoute(endpoint,method),false);
  for(const suffix of ['/restore','/1','/nested','-other'])assert.equal(isProfileRoute(endpoint+suffix,'POST'),false);
  assert.equal(isProfileRoute('/api/profiles','POST'),true);
  assert.equal(isProfileRoute('/api/profiles/72','PUT'),true);
  assert.equal(isProfileRoute('/api/profiles/72/restore','POST'),true);
});

test('one to two hundred rows use ordinary profile validation and retain input order',()=>{
  assert.deepEqual(profileBatchData({profiles:[example]}),[profileData(example)]);
  const profiles=Array.from({length:200},(_,i)=>({name:'Team '+i,notes:'\u09ac'.repeat(2000)}));
  assert.deepEqual(profileBatchData({profiles}),profiles.map(profileData));
  for(const invalid of [undefined,null,[],{},'text',{profiles:example},{profiles:[]},{profiles:[...profiles,example]},
    {profiles:[example],user_id:1},{profiles:[example],cookies:[]}]){
    assert.throws(()=>profileBatchData(invalid),/1 to 200/);
  }
});

test('invalid rows identify their position without reflecting private inputs',()=>{
  const marker='private-fixture-marker';
  for(const invalid of [undefined,null,1,'text',[],{}, {name:' '},{name:'X'.repeat(141)},
    {name:'x',notes:'z'.repeat(2001)},{name:'x',notes:[]},{name:'x',homepage:false},
    {name:'x',os:'invalid'},{name:'x',browser:'unsupported'},{name:'x',device_type:'other'},
    {name:'x',homepage:'https://name:'+marker+'@example.org/'},
    {name:'x',homepage:'javascript:'+marker},{name:'x',homepage:'https://example.org/#reset='+marker},
    {name:'x',homepage:'https://example.org/?%61ccess_token='+marker},
    {name:'x',notes:'Cookie: test='+marker},{name:'x',notes:'password='+marker},
    ...['id','user_id','deviceId','password','cookies','proxy','session','browser_path','__proto__','constructor'].map(field=>({name:'x',[field]:marker}))
  ]){
    assert.throws(()=>profileBatchData({profiles:[example,invalid]}),error=>
      error.message.startsWith('Profile 2:')&&!error.message.includes(marker));
  }
});

test('a rejected batch ends before opening a transaction or returning a created ID',async()=>{
  const result=await handleProfile({
    method:'POST',p:endpoint,user:{id:'local-session',user_id:1},
    readJson:async()=>({profiles:[example,{name:'',browser:'Chrome'}]}),
    response:(_,status,body)=>({status,body})
  });
  assert.equal(result.status,400);
  assert.match(result.body.error,/^Profile 2:/);
  assert.deepEqual(Object.keys(result.body),['error']);
});
