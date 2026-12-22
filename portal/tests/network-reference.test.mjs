import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validReference,handleNetworkReference,connectionReport,canonicalAddress} from '../src/services/network-reference.mjs';

test('network references accept plain addresses or deletion only',()=>{
  for(const address of ['192.0.2.1','2001:db8::1',null])assert.ok(validReference({ids:[1],address}));
  for(const address of [undefined,'','host','192.0.2.1:80','[::1]:80','::1%eth0','https://192.0.2.1','a:b@192.0.2.1','0x7f000001','1.2.3.999',{}])
    assert.equal(validReference({ids:[1],address}),false);
  assert.equal(canonicalAddress('2001:DB8:0:0:0:0:0:1'),'2001:db8::1');
  assert.equal(canonicalAddress('::ffff:192.0.2.3'),'192.0.2.3');
});
test('connection report distinguishes a direct peer, relay hint and unavailable address',()=>{
  const headers={'x-forwarded-for':'192.0.2.2, 198.51.100.12'};
  assert.deepEqual(connectionReport({socket:{remoteAddress:'192.0.2.7'},headers}),{source:'peer',address:'192.0.2.7'});
  assert.deepEqual(connectionReport({socket:{remoteAddress:'::1'},headers}),{source:'relay',address:'198.51.100.12'});
  assert.deepEqual(connectionReport({socket:{remoteAddress:'::1'}}),{source:'local',address:'::1'});
  assert.deepEqual(connectionReport({socket:{}}),{source:'unavailable',address:null});
});
test('network reference scope is a bounded set of profile IDs',()=>{
  const ids=Array.from({length:200},(_,i)=>i+1);
  assert.ok(validReference({ids,address:null}));
  for(const bad of [[],[1,1],[-1],[0],[1.1],['1'],[...ids,201]])assert.equal(validReference({ids:bad,address:null}),false);
  assert.equal(validReference({ids,address:null,owner_id:4}),false);
});
test('network references reject missing sessions, selectors and malformed saves before storage',async()=>{
  const c={method:'PUT',url:new URL('https://example.org/'),readJson:async()=>({}),response:(_,code)=>code};
  assert.equal(await handleNetworkReference(c),401);
  c.user={user_id:1,uuid:'u',id:'s'};
  assert.equal(await handleNetworkReference(c),400);
  assert.equal(await handleNetworkReference({...c,method:'GET',url:new URL('?id=4',c.url)}),400);
  assert.equal(await handleNetworkReference({...c,method:'POST'}),405);
});
