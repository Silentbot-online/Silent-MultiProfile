import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

// Render the real views with isolated data. The browser suite exercises the live DOM.
const read=part=>readFile(new URL('../src/'+part+'.js',import.meta.url),'utf8');
const entry=(await read('frontend/app')).split('/* dashboard code */')[0];
const parts=['components/workspace','pages/dashboard','pages/browsers','pages/profile-table',
  'pages/profile-tools','pages/account-security','pages/network','pages/settings','frontend/controller'];
const source=entry+'\n'+(await Promise.all(parts.map(read))).join('\n');
function render(code,{role='user',fields=[],editing=false}={}){
  const dom={querySelectorAll:()=>fields};
  const document={getElementById:()=>dom,querySelector:()=>editing};
  return runInNewContext(source+'\n'+`
    me={id:17,name:'<Team>',email:'<private>',role};
    devices=[{id:'smp:12345678',label:'<Device>',kind:'Computer',browser:'Edge',system:'Windows',current:true}];
    `+code,{URL,URLSearchParams,document,location:{search:''},role});
}
test('the signed-in menu has one current page, safe identity text and role-specific destinations',()=>{
  for(const role of ['user','admin']){
    const menu=render("view='devices';sidebar()",{role});
    assert.equal((menu.match(/aria-current="page"/g)||[]).length,1);
    assert.match(menu,/data-nav="devices" aria-current="page"/);
    assert.match(menu,/href="#workspace-title"/); assert.match(menu,/class="brand" href="\/dashboard"/); assert.doesNotMatch(menu,/href="\/"/);
    assert.match(menu,/&lt;Team&gt;/);
    assert.doesNotMatch(menu,/<Team>|<private>/);
    assert.equal(menu.includes('href="/dashboard/admin"'),role==='admin');
    assert.equal((menu.match(/data-nav=/g)||[]).length,role==='admin'?9:8);
  }
});
test('all device, account and browser section shortcuts lead to a unique rendered destination',()=>{
  for(const [id,markup] of [['devices','deviceList()'],['account','account()'],['browsers','setupPage()']]){
    const [links,content]=render(`[sectionLinks('${id}'),${markup}]`);
    const targets=[...links.matchAll(/href="#([^"]+)"/g)].map(m=>m[1]);
    assert.equal(new Set(targets).size,3);
    for(const target of targets)assert.equal(content.split('id="'+target+'"').length,2,target);
    assert.doesNotMatch(content,/<Device>|<private>/);
  }
  assert.doesNotMatch(render("sectionLinks('devices')"),/#layout-check/);
  const enabled=render("profileTools={addons:['layout']};sectionLinks('devices')+deviceList()");
  assert.match(enabled,/href="#layout-check"/);
  assert.match(enabled,/id="layout-check"/);
});
test('overview IP shortcut uses the current saved profile and ignores stale device assignments',()=>{
  const devices="devices[0].profileId=24;";
  assert.match(render(devices+'overview()'),/class="db-network" href="\/dashboard\/devices#network"/);
  const html=render(devices+`profiles=[{id:24,name:'<North>',browser:'Edge',os:'Windows',device_type:'desktop',
    homepage:'',notes:'',created_at:'2026-12-22',updated_at:'2026-12-22'}];overview()`);
  assert.match(html,/class="db-network" href="\/dashboard\/devices\?profiles=24#network"/);
  assert.match(html,/P-0024 · Edge · Windows/); assert.match(html,/Running browser profiles/);assert.doesNotMatch(html,/id="profile-table-panel"/);assert.match(html,/Workspace setup/);
  assert.match(html,/&lt;North&gt;/);
  assert.doesNotMatch(html,/<North>/);
});
test('workspace guide opens the current topic and preserves a draft before offering navigation',()=>{
  const guide=opts=>render("view='devices';workspaceGuide()[1]",opts);
  const html=guide({});
  assert.match(html,/<details open>\s*<summary>[^<]*<span[^>]*>2<\/span>Assign a profile/);
  assert.match(html,/Product roadmap/);
  assert.equal((html.match(/data-nav=/g)||[]).length,7);
  assert.doesNotMatch(html,/data-nav="admin"/);
  assert.match(guide({role:'admin'}),/data-nav="admin"/);
  for(const dirty of [{editing:true},{fields:[{type:'password',value:'entered'}]},
    {fields:[{type:'text',value:'new name',defaultValue:'initial'}]}]){
    const help=guide(dirty);
    assert.match(help,/Use Back to return/);
    assert.doesNotMatch(help,/href=|entered|new name/);
  }
});
