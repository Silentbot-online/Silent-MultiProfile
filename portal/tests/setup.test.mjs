import {readFile,writeFile,mkdtemp,unlink,rmdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {runInNewContext} from 'node:vm';
import {getRelease,readPackages} from '../src/services/releases.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const bundle=await readFile(new URL('../dist/app.js',import.meta.url),'utf8');
const view=code=>runInNewContext(bundle+'\n'+code,{URL,URLSearchParams,document:{getElementById:()=>null},location:{pathname:'/',search:'',hash:''}});
test('device presets have a supported browser and vendor link',()=>{
  assert.equal(view('quickDevices.length'),9);
  assert.equal(view('quickDevices.every(([,kind,os,browser])=>deviceTypes.includes(kind)&&platforms.includes(os)&&browsers.includes(browser)&&browserSource(browser,os).url.startsWith("https://"))'),true);
  assert.equal(view('browserSource("Safari","Windows")'),null);
  assert.equal(view('browserSource("Samsung Internet","Android").url.startsWith("https://play.google.com/")'),true);
  assert.equal(view('browserSource("toString","Android")'),null);
});
test('session picker distinguishes active devices, escapes input and shows the assigned profile',()=>{
  const page=view(`profiles=[{id:52,name:'<Testing>',browser:'Edge',os:'Windows',device_type:'desktop'}];
  devices=[{id:'smp:7c2bd96a-bbee-4455-9888-abc12345ffff',label:'Local',profileId:52,current:true},{id:'smp:6fe27131-27ab-4015-9909-aacc22ff082a',label:'<Phone>',current:false}];
  setupPage()`);
  for(const value of ['P-0052','S-7C2BD96A','S-6FE27131','&lt;Testing&gt;','&lt;Phone&gt;','/downloads#launcher','Assign profile'])assert.ok(page.includes(value),value);
  assert.ok(!page.includes('<Phone>'));
  assert.match(view('profiles=[{id:34,name:"Saved",browser:"Firefox"}];pinForm({id:"smp:12345678",profileId:34})'),/value="34" selected/);
});
test('release service rejects files with incorrect digest and missing entries',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'mp-artifact-'));
  const file='portal-windows-source-1.1.0.zip';
  const manifest=join(dir,'manifest.json');
  const bytes=await readFile(new URL('../downloads/'+file,import.meta.url));
  try{
    await writeFile(manifest,JSON.stringify({version:'1.1.0',files:[{file,bytes:bytes.length,sha256:'0'.repeat(64)}]}));
    await writeFile(join(dir,file),bytes);
    assert.deepEqual(await readPackages(new URL('./',pathToFileURL(manifest))),[]);
  }finally{await unlink(manifest);await unlink(join(dir,file));await rmdir(dir);}
});
test('Windows setup must be a PE executable even when a ZIP digest matches',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'mp-setup-check-'));
  const file='Silent-MultiProfile-Setup-1.1.0.exe';
  const manifest=join(dir,'manifest.json');
  const source=(await readPackages()).find(item=>item.meta.kind==='windows-source');
  try{
    await writeFile(join(dir,file),source.data);
    await writeFile(manifest,JSON.stringify({version:'1.1.0',files:[{file,bytes:source.meta.bytes,sha256:source.meta.sha256}]}));
    assert.deepEqual(await readPackages(new URL('./',pathToFileURL(manifest))),[]);
  }finally{await unlink(manifest);await unlink(join(dir,file));await rmdir(dir);}
});
test('downloads display setup first with source, portable copy and per-file checksums',async()=>{
  const release=await getRelease();
  const render=files=>view('downloadPanel('+JSON.stringify({...release,files})+')');
  const page=render(release.files.slice().reverse());
  assert.match(page,/Download setup[\s\S]*Portable ZIP[\s\S]*Download source/);
  assert.match(page,/unsigned/);
  assert.match(page,/Start menu/);
  for(const file of release.files){
    assert.ok(page.includes('download href="'+file.url+'"'));
    assert.ok(page.includes(file.sha256));
  }
  const portableOnly=render(release.files.filter(x=>x.kind==='windows-preview'));
  assert.match(portableOnly,/Portable ZIP/);
  assert.doesNotMatch(portableOnly,/Download setup|Start menu|Download source/);
  assert.doesNotMatch(render([]),/download href=|Download setup|Portable ZIP/);
});
test('empty device and profile selections cannot trigger an installation or launch',()=>{
  const markup=view('setupPage()');
  assert.ok(markup.includes('Create a profile'));
  assert.ok(!markup.includes('data-form="assign"'));
  assert.doesNotMatch(markup,/file:\/\/|javascript:|\/api\/system\//);
});
