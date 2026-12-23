import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {hashPassword} from '../src/middleware/security.mjs';
const script=await readFile(new URL('../dist/app.js',import.meta.url),'utf8');

test('expired authentication clears private UI state and returns to login',async()=>{
  const redirects=[];
  const ctx={document:{getElementById:()=>null},URLSearchParams,location:{pathname:'/',hash:'',search:''},
    history:{replaceState:(_,__,path)=>redirects.push(path)},
    fetch:async()=>new Response('{"error":"Authentication required"}',{status:401})};
  const state=await runInNewContext(script+`
    (async()=>{me={role:'admin'};profiles=[{id:1}];view='admin';
      try{await api('/api/me')}catch(err){return [me,profiles.length,view,err.status,err.message]}})()`,ctx);
  assert.deepEqual([...state],[null,0,'overview',401,'Session expired. Sign in again.']);
  assert.deepEqual(redirects,['/login']);
});

test('profile form rejects a second submission and recovers from an error',async()=>{
  let submit,count=0;
  const save={disabled:false},error={};
  const form={addEventListener:(_,fn)=>{submit=fn},querySelector:()=>save};
  const modal={addEventListener(){},querySelector:selector=>selector==='#profile-form'?form:selector==='#modal-error'?error:{}};
  const ctx={document:{cookie:'',getElementById:()=>null,createElement:()=>modal,body:{appendChild(){}}},URLSearchParams,
    location:{pathname:'/',hash:'',search:''},FormData:class{get(){return 'test'}},
    fetch:async()=>{count++;return new Response('{"error":"Try again"}',{status:503})}};
  runInNewContext(script+";me={role:'user'};showModal()",ctx);
  const event={target:form,preventDefault(){}};
  await Promise.all([submit(event),submit(event)]);
  assert.equal(count,1);
  assert.equal(save.disabled,false);
  assert.equal(error.textContent,'Try again');
});

test('new passwords exceeding bcrypt byte limit are rejected without truncation',async()=>{
  await assert.rejects(hashPassword('é'.repeat(37)),/72 UTF-8 bytes/);
});
