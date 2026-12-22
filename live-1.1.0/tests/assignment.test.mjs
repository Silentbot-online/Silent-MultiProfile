import test from 'node:test';
import assert from 'node:assert/strict';
import {describeAgent,handleDevice,isDeviceRoute,newState,publicDevice} from '../src/services/devices.mjs';

const id='smp:594f73c7-029b-45ef-9528-9606b61a2159';
const route='/api/devices/'+id;
const ua='SilentMultiProfile/1.1 (Windows NT 10.0)';

test('profile assignment requires PUT with current or a complete session ID',()=>{
  for(const target of [route,'/api/devices/current']){
    assert.equal(isDeviceRoute(target+'/profile','PUT'),true);
    for(const method of ['GET','POST','DELETE','PATCH']){
      assert.equal(isDeviceRoute(target+'/profile',method),false);
    }
  }
  for(const invalid of ['others','1','smp:',id.slice(0,-1),id+'0',id+'/profile','../current']){
    assert.equal(isDeviceRoute('/api/devices/'+invalid+'/profile','PUT'),false);
  }
  assert.equal(isDeviceRoute(route,'PUT'),true);
  assert.equal(isDeviceRoute(route,'DELETE'),true);
  assert.equal(isDeviceRoute('/api/devices/others','DELETE'),true);
});

test('browser label distinguishes launcher sessions and leaves Chrome sessions alone',()=>{
  const launcher={browser:'Windows launcher',system:'Windows',kind:'Computer'};
  assert.deepEqual(describeAgent(ua),launcher);
  assert.deepEqual(describeAgent('SilentMultiProfile/1.1.0 (Windows NT 10.0)'),launcher);
  assert.deepEqual(describeAgent('Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36'),
    {browser:'Chrome',system:'Windows',kind:'Computer'});
  assert.notEqual(describeAgent('SilentMultiProfile/1.1 (Android 14)').browser,launcher.browser);
  const row={id,payload:newState('c'.repeat(64),ua)};
  const state=JSON.parse(row.payload);
  row.payload=JSON.stringify({...state,profile:7,label:'Home PC'});
  const visible=publicDevice(row,'other',new Set([7]));
  assert.equal(visible.browser,launcher.browser);
  assert.equal(visible.current,false);
  assert.equal(visible.label,'Home PC');
  assert.equal(visible.profileId,7);
  assert.equal(publicDevice(row,'other',new Set()).profileId,null);
  assert.ok(!('csrf' in visible)&&!('payload' in visible));
});

test('invalid profile IDs never reach a database write',async()=>{
  for(const profileId of [undefined,'1',0,-1,1.5,Number.MAX_SAFE_INTEGER+1,true,[],{}]){
    const result=await handleDevice({
      p:route+'/profile',method:'PUT',user:{id:'current',user_id:1},
      readJson:async()=>({profileId}),response:(_,status)=>status
    });
    assert.equal(result,400);
  }
});
