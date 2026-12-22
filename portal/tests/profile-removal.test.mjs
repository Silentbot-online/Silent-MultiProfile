import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveToken,creationAddress,handleProfile,isProfileRoute,profileBatchData} from '../src/services/profiles.mjs';

const endpoint='/api/profiles/12/delete';
const user={user_id:11,id:'smp:test',uuid:'test-account',csrf_hash:'a'.repeat(64)};
const row={id:12,name:'Example',updated_at:new Date(1700000000000),archiveVersion:'32'};
const call=(p,body,method='POST')=>handleProfile({method,p,user,url:new URL(p,'https://example.org'),
  readJson:async()=>body,response:(_,status,payload)=>({status,payload})});

test('permanent deletion has its own single ID route and leaves archive and restore intact',()=>{
  assert.equal(isProfileRoute(endpoint,'POST'),true);
  for(const method of ['DELETE','PUT','GET','PATCH'])assert.equal(isProfileRoute(endpoint,method),false);
  for(const id of ['0','01','-1','all','batch','1,2','1/restore','']){
    assert.equal(isProfileRoute('/api/profiles/'+id+'/delete','POST'),false);
  }
  assert.equal(isProfileRoute('/api/profiles/12','DELETE'),true);
  assert.equal(isProfileRoute('/api/profiles/12/restore','POST'),true);
});
test('confirmation is bound to one archive snapshot and sign-in',()=>{
  const token=archiveToken(user,row);
  assert.match(token,/^[a-f0-9]{64}$/);
  assert.equal(token,archiveToken({...user},{...row}));
  for(const change of [{id:5},{name:'Other'},{notes:'Revised'},{updated_at:new Date(1700000001000)},{archiveVersion:'33'}]){
    assert.notEqual(archiveToken(user,{...row,...change}),token);
  }
  for(const change of [{uuid:'another'},{id:'smp:other'},{csrf_hash:'0'.repeat(64)}]){
    assert.notEqual(archiveToken({...user,...change},row),token);
  }
});
test('malformed, extra, or mismatched confirmations are rejected before opening storage',async()=>{
  const good={confirmId:12,deleteToken:archiveToken(user,row)};
  for(const body of [{},{confirmId:12},{deleteToken:good.deleteToken},{...good,confirmId:'12'},{...good,confirmId:13},
    {...good,confirmId:[12]},{...good,deleteToken:9},{...good,deleteToken:'x'.repeat(64)},{...good,user_id:1}]){
    const {status,payload}=await call(endpoint,body);
    assert.equal(status,400);
    assert.deepEqual(Object.keys(payload),['error']);
    assert.ok(!JSON.stringify(payload).includes(good.deleteToken));
  }
  assert.equal((await call(endpoint+'?force=1',good)).status,400);
  assert.equal((await call('/api/profiles/9007199254740992/delete',good)).status,400);
});
test('new profiles accept an optional normalized IP and reject invalid addresses before insertion',async()=>{
  assert.equal(creationAddress(undefined),null);
  assert.equal(creationAddress(' '),null);
  assert.equal(creationAddress(' 192.0.2.9 '),'192.0.2.9');
  assert.equal(creationAddress('2001:DB8:0::1'),'2001:db8::1');
  for(const expectedIp of [null,[],true,44,{},'https://example.org','198.51.100.256','[::1]:90','10.0.0.1:80','fe80::1%eth0']){
    assert.equal((await call('/api/profiles',{name:'New',expectedIp})).status,400);
  }
  const data={name:'Test',expectedIp:'192.0.2.9'};
  assert.equal((await call('/api/profiles/12',data,'PUT')).status,400);
  assert.throws(()=>profileBatchData({profiles:[data]}));
});
