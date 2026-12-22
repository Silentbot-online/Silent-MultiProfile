import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {defaultPreferences,validPreferences} from '../src/services/preferences.mjs';
const parts=['components/workspace','pages/dashboard','pages/browsers','pages/profile-table','pages/settings'];
const source=(await Promise.all(parts.map(p=>readFile(new URL('../src/'+p+'.js',import.meta.url),'utf8')))).join('\n');
const evaluate=(code,env={})=>runInNewContext(source+'\n'+code,{URL,URLSearchParams,...env});
test('client defaults, every preset and sort use the server contract',()=>{
  const data=JSON.parse(evaluate('JSON.stringify({defaults:workspaceDefaults,presets:quickDevices,orders:profileOrders})'));
  assert.deepEqual(data.defaults,defaultPreferences);
  for(const [preset] of data.presets.entries())for(const [order] of data.orders){
    const settings={...data.defaults,preset,order};
    assert.ok(validPreferences({revision:1,settings}));
    assert.equal(evaluate('applyWorkspacePreferences({revision:1,settings});quickProfilePreset()',{settings}),preset);
  }
});
test('private exports redact only the copy and keep the account intact',()=>{
  const row={id:1,name:'Office',homepage:'https://example.org/',notes:'Private',browser:'Firefox'};
  const settings={...defaultPreferences,protectExports:true};
  const copy=evaluate('applyWorkspacePreferences({revision:1,settings});csvRowsForSettings([row])[0]',{settings,row});
  assert.equal(copy.homepage,'');assert.equal(copy.notes,'');assert.equal(copy.name,row.name);
  assert.equal(row.notes,'Private');assert.equal(row.homepage,'https://example.org/');
});
test('review finds duplicate names and invalid pairings without exposing markup',()=>{
  const profiles=[{name:'<Tester>',id:2,browser:'Chrome',os:'Windows',homepage:''},{name:'<TESTER>',id:3,browser:'Safari',os:'Linux',homepage:'https://example.org/'}];
  const output=evaluate('reviewProfiles(rows)',{rows:profiles});
  assert.equal(output.length,2);assert.ok(output[1].reasons.includes('Review platform and browser'));
  const html=evaluate('reviewPanel()',{profiles,esc:s=>s.replaceAll('<','&lt;').replaceAll('>','&gt;')});
  assert.doesNotMatch(html,/<tester>/i);assert.match(html,/&lt;Tester&gt;/);
  assert.equal(evaluate('workspacePrefs.profileReview=false;reviewPanel()',{profiles}),'');
});
