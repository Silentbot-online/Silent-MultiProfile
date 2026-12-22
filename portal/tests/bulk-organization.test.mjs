import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const read=part=>readFile(new URL('../src/'+part+'.js',import.meta.url),'utf8');
const entry=(await read('frontend/app')).split('/* dashboard code */')[0];
const parts=['components/workspace','pages/dashboard','pages/browsers','pages/profile-table',
  'pages/profile-tools','pages/account-security','pages/network','pages/settings','pages/import-profiles','frontend/controller'];
const source=entry+'\n'+(await Promise.all(parts.map(read))).join('\n');
function render(code){
  return runInNewContext(source+'\n'+`
    me={id:17,name:'Test',email:'test@example.org',role:'user'};
    profiles=Array.from({length:500},(_,i)=>({id:i+1,name:'Project '+(i+1),browser:'Edge',
      os:i<250?'Windows':'Linux',device_type:'desktop',notes:'',homepage:''}));
    profileTableState.sort='name';profileTableState.descending=false;
    `+code,{URL,URLSearchParams,TextEncoder,document:{getElementById:()=>null},location:{search:''}});
}

test('500 profile workspace renders one page and prevents an oversized export',()=>{
  const markup=render('profileRows()');
  assert.equal(markup.match(/data-pt-pick/g)?.length,50);
  assert.match(markup,/Page 1 of 10/);
  assert.match(markup,/id="pt-next"/);
  assert.match(markup,/id="pt-export"[^>]*disabled/);
  assert.match(markup,/Select first 200/);
  assert.match(render("profileTableState.page=9;profileTableState.os='Linux';profileRows()"),/Page 5 of 5/);
});

test('select filtered takes the first 200 matching rows across pages, never silent excess',()=>{
  const choose="profileTableState.os='Linux';chooseFilteredProfiles(matchingProfiles());";
  const markup=render(choose+'profileTableState.page=4;profileRows()');
  assert.match(markup,/200 \/ 200 selected/);
  assert.match(markup,/200 selected<\/span>/);
  assert.equal(markup.match(/data-pt-pick[^>]*disabled/g)?.length,50);
  assert.match(markup,/id="pt-bulk-tag"/);
  assert.doesNotMatch(markup,/id="pt-export"[^>]*disabled/);
  assert.match(markup,/Archive up to 20/);
  assert.doesNotMatch(markup,/data-pt-bulk="ask"/);
  assert.match(markup,/profiles=251,252,.*449,450#network/);
  const csv=render(choose+'profileCsvText(csvRowsForSettings(profileExportRows(matchingProfiles())))');
  assert.equal(csv.trim().split('\n').length,201);
  assert.match(csv,/Project 251/);
  assert.match(csv,/Project 450/);
  assert.doesNotMatch(csv,/Project 451/);
});

test('review escapes names and restore keeps the smaller limit',()=>{
  const review=render("profileReviewList([{id:3,name:'<Demo>'}])");
  assert.match(review,/P-0003/);
  assert.match(review,/&lt;Demo&gt;/);
  assert.doesNotMatch(review,/<Demo>/);
  const archive='archiveMode=true;archived=profiles;';
  const batch=n=>render(archive+'chooseFilteredProfiles(archived.slice(0,'+n+'));profileBulkPanel(archived)');
  assert.match(batch(20),/Restore selected/);
  assert.doesNotMatch(batch(21),/Restore selected|pt-bulk-tag/);
  assert.match(batch(21),/Restore up to 20/);
});

test('expected IP IDs accept 200 active records and reject duplicate, oversized or missing IDs',()=>{
  assert.equal(render("parseNetworkIDs(profiles.slice(0,200).map(p=>profileID(p.id)).join(', '),profiles).length"),200);
  assert.equal(render("parseNetworkIDs(profiles.slice(0,201).map(p=>p.id).join(','),profiles)"),null);
  assert.equal(render("parseNetworkIDs('1, P-0001',profiles)"),null);
  assert.equal(render("parseNetworkIDs('1, 501',profiles)"),null);
  const rows='const rows=profiles.map(({id})=>({id,chosen:id<10,hidden:id<5}));';
  assert.equal(render(rows+'networkSelection(rows,false).length'),200);
  assert.equal(render(rows+'networkSelection(rows,false).at(-1)'),204);
  assert.equal(render(rows+'networkSelection(rows,true).join(",")'),'1,2,3,4');
  const markup=render('networkPanel()');
  for(const id of ['net-select-filtered','net-clear-filtered','net-count','net-review-title','net-review-list','net-apply']){
    assert.ok(markup.includes('id="'+id+'"'));
  }
});
