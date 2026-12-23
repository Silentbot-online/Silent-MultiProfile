import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
// Unit scope only. These are the actual view functions in the compiled JS.
// The staging suite covers database persistence and server authorization.
const js=await readFile(new URL('../dist/app.js',import.meta.url),'utf8');
const ctx={URL,URLSearchParams,document:{getElementById:()=>null},location:{pathname:'/',search:'',hash:''}};
const views=runInNewContext(js+ `
(()=>{
const empty=profileRows();
profiles=[{id:1,name:'North & West',notes:'<small>Team</small>',browser:'Chrome',device_type:'desktop',homepage:'https://example.org/'},
{id:2,name:'Trip',notes:'Field',browser:'Safari',device_type:'phone'}];
devices=[{current:true,profileId:1}];
const all=profileRows();
queryText='   TEAM ';
const found=profileRows();
deviceFilter='phone';
const none=profileRows();
queryText='';
const phone=profileRows();
deviceFilter='';
confirmAction='archive:1';
const confirm=profileRows();
confirmAction='';
const cancel=profileRows();
archived=[profiles[1]];
archiveMode=true;
return {empty,all,found,none,phone,confirm,cancel,old:profileRows()};
})()`,ctx);
assert.match(views.empty,/No profiles yet/);
assert.match(views.all,/Selected here/);
assert.match(views.all,/data-profile-web="1"/);assert.match(views.all,/data-profile-web="2"/);assert.doesNotMatch(views.all,/href="https?:|data-profile-home/);
assert.doesNotMatch(views.all,/target="_blank"/);
assert.match(views.found,/North &amp; West/);
assert.match(views.found,/&lt;small&gt;Team/);
assert.doesNotMatch(views.found,/Trip/);
assert.match(views.none,/No matching profiles/);
assert.match(views.phone,/Trip/);
assert.doesNotMatch(views.phone,/North/);
assert.match(views.confirm,/Move to archive/);
assert.equal(views.cancel,views.all);
assert.match(views.old,/Restore/);
assert.doesNotMatch(views.old,/Selected here/);
console.log('PASS bundled profile views, escaping, filters, selection, open markup, confirmation, cancellation, restore and empty states');
