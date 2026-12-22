import test from 'node:test';
import assert from 'node:assert/strict';
import {handleProfile,isProfileRoute,profileTagData,withProfileTag} from '../src/services/profiles.mjs';

const endpoint='/api/profiles/tags';
const add={ids:[2,1],action:'add',tag:'Review'};
const remove={...add,action:'remove'};

test('only POST can change profile tags, with 1 to 200 distinct owned ID candidates',()=>{
  assert.equal(isProfileRoute(endpoint,'POST'),true);
  for(const method of ['GET','PUT','PATCH','DELETE'])assert.equal(isProfileRoute(endpoint,method),false);
  for(const suffix of ['/1','/restore','/','-extra'])assert.equal(isProfileRoute(endpoint+suffix,'POST'),false);
  assert.deepEqual(profileTagData(add),{...add,ids:[1,2]});
  assert.deepEqual(add.ids,[2,1]);
  const ids=Array.from({length:200},(_,i)=>i+1);
  for(const tag of ['1','QA_02','sales-2026','বাংলা','é','a'.repeat(48),'𐐀'.repeat(48)]){
    const data={ids,action:'remove',tag};
    assert.deepEqual(profileTagData(data),data);
  }
  for(const input of [null,{},[],undefined,'invalid',{...add,user_id:3},{...add,notes:''},
    ...['','#review','-first','two words','foo.bar',' end','end ','x\n','a'.repeat(49),'\ud800',123,null].map(tag=>({...add,tag})),
    ...['replace','ADD',null,1].map(action=>({...add,action})),
    ...[null,1,[],['1'],[2,2],[0],[-2],[1.1],[false],[null],[NaN],[Number.MAX_SAFE_INTEGER+1],
      [1,,2],[...ids,201]].map(ids=>({...add,ids}))]){
    assert.throws(()=>profileTagData(input));
  }
});

test('rejected tag input returns 400 before connecting to the database and does not reflect the payload',async()=>{
  const marker='sensitive-marker';
  const result=await handleProfile({method:'POST',p:endpoint,user:{id:'test',user_id:1},
    readJson:async(_,limit)=>{assert.equal(limit,8192);return {...add,notes:marker};},
    response:(_,status,body)=>({status,body})});
  assert.equal(result.status,400);
  assert.deepEqual(Object.keys(result.body),['error']);
  assert.ok(!result.body.error.includes(marker));
});

test('tagging is idempotent and preserves surrounding notes, URL fragments and unrelated labels',()=>{
  for(const notes of ['', 'URL https://example.org/#Review', 'Text #Review2 #Review-A #Review_B',
    'Ticket #qa\nOriginal\t  ', 'one\r\ntwo\n', 'Project #বাংলা']){
    const next=withProfileTag(notes,add);
    assert.equal(next,notes+(notes?' ':'')+'#Review');
    assert.equal(withProfileTag(next,add),next);
    assert.equal(withProfileTag(next,remove),notes);
    assert.equal(withProfileTag(notes,remove),notes);
  }
  const notes='Start #review #Review2 #REVIEW\n#Other';
  assert.equal(withProfileTag(notes,add),notes);
  assert.equal(withProfileTag(notes,remove),'Start #Review2\n#Other');
  assert.equal(withProfileTag('A #Review, B',remove),'A, B');
  assert.equal(withProfileTag('x#Review and ##Review',remove),'x#Review and ##Review');
});

test('only matching Unicode tag keys are normalized, leaving existing text unchanged',()=>{
  const unicode='Cafe\u0301 #CAFÉ #cafe\u0301';
  assert.equal(withProfileTag(unicode,{...add,tag:'café'}),unicode);
  assert.equal(withProfileTag(unicode,{...remove,tag:'café'}),'Cafe\u0301');
  assert.equal(withProfileTag('বাংলা #ঢাকা',{...remove,tag:'ঢাকা'}),'বাংলা');
  const full='a'.repeat(48);
  assert.equal(withProfileTag('#'+full+'z',{...remove,tag:full}),'#'+full+'z');
});
