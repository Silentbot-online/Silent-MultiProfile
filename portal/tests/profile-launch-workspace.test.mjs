import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const source=await readFile(new URL('../dist/app.js',import.meta.url),'utf8');
const evaluate=(code,native=false)=>runInNewContext(source+'\n'+
  (native?"globalThis.window={__SMP_DESKTOP__:true,__SMP_NATIVE_LAUNCH__:true};location.origin='https://multiprofile.silentbot.online';":"")+
  'me={id:7};const row={id:1,name:"<Fixture>",browser:"Chrome",homepage:"https://example.org",os:"Windows",device_type:"desktop"};'+code,
  {URL,URLSearchParams,document:{getElementById:()=>null},location:{pathname:'/',search:'',hash:''}});
test('web profile launch keeps authenticated dashboard and offers installed-app setup',()=>{
  assert.equal(evaluate('profileLaunchTarget(row)'),'Installed app required');
  assert.match(evaluate('profileLaunchPanel()'),/href="\/downloads"/);
  assert.match(evaluate('profileRecord(row)'),/Play:<\/span> Installed app required/);
  assert.doesNotMatch(evaluate('profileRecord(row)'),/<Fixture>/);assert.match(evaluate('profileRecord(row)'),/data-profile-web/);assert.doesNotMatch(evaluate('profileRecord(row)'),/data-profile-home|href="https:\/\/example.org/);
  assert.equal(evaluate('archiveMode=true;profileLaunchPanel()'),'');
});
test('native profile launch respects per-account selected opening destination',()=>{
  assert.equal(evaluate('profileLaunchTarget(row)',true),'Edge WebView2 in app');
  assert.match(evaluate('openLink(row)',true),/data-embedded="true"/);
  assert.equal(evaluate("chooseLaunchMode('installed');profileLaunchTarget(row)",true),'Chrome in separate window');
  assert.match(evaluate("chooseLaunchMode('installed');openLink(row)",true),/Open in Chrome/);
  assert.equal(evaluate("chooseLaunchMode('installed');row.browser='Safari';profileLaunchTarget(row)",true),'Edge WebView2 in app');
  assert.equal(evaluate("row.homepage='javascript:alert(1)';profileLaunchTarget(row)",true),'Edit homepage');
});
test('browser setup retains both explicit launch choices',()=>{
  const page=evaluate('launchInstructions(row)',true);
  assert.match(page,/Open in Chrome/);
  assert.match(page,/data-embedded="true"/);
});
