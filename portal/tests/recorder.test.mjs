import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const source=await readFile(new URL('../dist/app.js',import.meta.url),'utf8');
const evalIn=expr=>runInNewContext(source+'\n'+expr,{URL,URLSearchParams,document:{getElementById:()=>null},location:{pathname:'/',search:'',hash:''}});
test('recorder only stores bounded preview state, not actions, URLs, or input',()=>{
  assert.equal(evalIn('JSON.stringify(recorderState({target:3,rotated:true}))'),'{"target":3,"rotated":true}');
  for(const state of [{target:-1,rotated:true},{target:5,rotated:false},{target:0,rotated:'yes'},{target:1,rotated:false,url:'https://example.org'},{target:1,rotated:false,action:'click'}])assert.equal(evalIn('recorderState('+JSON.stringify(state)+')'),null);
  const flow={id:1,name:'QA',seconds:4,steps:[{target:1,rotated:false}]};
  const read=value=>JSON.parse(evalIn('JSON.stringify(recorderRead('+JSON.stringify(JSON.stringify(value))+'))'));
  assert.deepEqual(read([flow]),[flow]);
  for(const value of [[flow,flow],[{...flow,steps:Array(41).fill(flow.steps[0])}],[{...flow,name:'\n'}],[{...flow,repeat:250}],[{...flow,steps:[{...flow.steps[0],text:'secret'}]}]])assert.equal(read(value),null);
});
test('recorder markup exposes manual capture, review and single-run local preview',()=>{
  const markup=evalIn('recorderPanel()');
  for(const token of ['rec-start','rec-pause','rec-stop','rec-search','rec-list','rec-review','rec-speed','Tutorial','Operation Recorder'])assert.ok(markup.includes(token));
  assert.match(markup,/no site navigation, recorded text, account data, background recording or repeat runs/);
});
