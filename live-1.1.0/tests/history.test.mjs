import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {historyParams,handleAccount} from '../src/services/account.mjs';

const code=(await Promise.all([
  '../src/components/workspace.js','../src/pages/dashboard.js','../src/pages/activity-history.js'
].map(path=>readFile(new URL(path,import.meta.url),'utf8')))).join('\n');
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;');
const render=(expr,vars={})=>runInNewContext(code+'\n'+expr,{esc,...vars});

test('account history accepts only canonical page cursors and categories',()=>{
  const input=params=>historyParams(new URLSearchParams(params));
  assert.deepEqual(input(''),{category:'all',cursor:null});
  assert.deepEqual(input('category=security&cursor=42'),{category:'security',cursor:'42'});
  assert.deepEqual(input('category=profiles&cursor=18446744073709551615'),{category:'profiles',cursor:'18446744073709551615'});
  for(const query of ['category=other','category=profiles&category=all','user_id=2','cursor=1&cursor=2',
    'cursor=00','cursor=0','cursor=-1','cursor=1.5','cursor=1e9','cursor=','cursor=18446744073709551616']){
    assert.equal(input(query),null,query);
  }
});
test('history queries require a session and reject user ID selectors before SQL',async()=>{
  const input={p:'/api/account/activity',method:'GET',url:new URL('https://example.org/?user_id=10'),
    response:(_,status)=>status};
  assert.equal(await handleAccount(input),401);
  assert.equal(await handleAccount({...input,user:{id:'example',user_id:1}}),400);
});
test('CSV preserves labels, quotes cells, rejects formula prefixes and omits private values',()=>{
  const rows=[{id:'42',created_at:'2026-12-21T23:00:00.000Z',action:'account.mfa_enabled',email:'user@example.org',token:'private'},
    {id:'43',created_at:'not a date',action:'private user@example.org'}];
  const csv=render('activityCsv(rows)',{rows});
  assert.equal(csv,'\ufeff"Event ID","Time (UTC)","Event"\r\n"42","2026-12-21T23:00:00.000Z","Two-factor authentication enabled"\r\n"43","","Account activity"\r\n');
  for(const value of ['=SUM(1)',' +123','\t-23','\n@import','\ufeff＝1','\u200b@formula']){
    assert.ok(render('historyCsvCell(value)',{value}).startsWith('"\''));
  }
  assert.equal(render('historyCsvCell(value)',{value:'A,"B"\nC'}),'"A,""B"" C"');
});
test('activity renders page boundaries and neutral labels for unknown events',()=>{
  const initial=render('resetHistory();activityView()');
  for(const name of ['older','newer','export'])assert.ok(initial.includes('data-history="'+name+'" disabled'));
  const rows=[{id:'21',created_at:'2026-12-21T23:00:00.000Z',action:'profile.created'},
    {id:'20',created_at:'2026-12-21T22:59:59.000Z',action:'<script>private</script>'}];
  const page=render('resetHistory({activity:rows,nextCursor:"20"});activityView()',{rows});
  assert.ok(page.includes('Profile created'));
  assert.ok(!page.includes('private'));
  assert.ok(!page.includes('data-history="older" disabled'));
  assert.ok(page.includes('data-history="newer" disabled'));
  assert.ok(page.includes('Page 1 · 2 events'));
});
