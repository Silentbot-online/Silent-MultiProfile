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
  const file='Silent-MultiProfile-1.1.0.apk';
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
  const source=(await readPackages()).find(item=>item.meta.kind==='android-apk');
  try{
    await writeFile(join(dir,file),source.data);
    await writeFile(manifest,JSON.stringify({version:'1.1.0',files:[{file,bytes:source.meta.bytes,sha256:source.meta.sha256}]}));
    assert.deepEqual(await readPackages(new URL('./',pathToFileURL(manifest))),[]);
  }finally{await unlink(manifest);await unlink(join(dir,file));await rmdir(dir);}
});
test('installer page shows EXE and APK only and rejects older catalog entries',async()=>{
  const release=await getRelease();
  const render=files=>view('downloadPanel('+JSON.stringify({...release,files})+')');
  const obsolete=[{kind:'windows-preview',file:'portal.zip',url:'/downloads/portal.zip'},{kind:'windows-source',file:'source.zip',url:'/downloads/source.zip'}];
  const page=render([...obsolete,...release.files.slice().reverse()]);
  assert.match(page,/Download for Windows[\s\S]*Download for Android/);
  assert.match(page,/unsigned/);
  assert.match(page,/Start menu/);
  assert.equal((page.match(/download href=/g)||[]).length,2);
  assert.doesNotMatch(page,/Portable ZIP|\.zip|Download source|SHA-256/i);
  for(const file of release.files)assert.ok(page.includes('download href="'+file.url+'"'));
  assert.doesNotMatch(render(obsolete),/download href=|Start menu/);
  assert.doesNotMatch(render(release.files.map(x=>({...x,url:'https:\/\/example.org/'}))),/download href=/);
  assert.doesNotMatch(render([]),/download href=/);
  assert.doesNotMatch(view("location.pathname='/downloads';catalog('Windows')"),/href="https:/);
});
test('empty device and profile selections cannot trigger an installation or launch',()=>{
  const markup=view('setupPage()');
  assert.ok(markup.includes('Create a profile'));
  assert.ok(!markup.includes('data-form="assign"'));
  assert.doesNotMatch(markup,/file:\/\/|javascript:|\/api\/system\//);
});

test('official directory covers publisher platforms with per-browser update guidance',()=>{
  const expected={Windows:6,MacOS:6,Linux:5,Android:6,iOS:6,ChromeOS:1};
  for(const [system,count] of Object.entries(expected)){
    const markup=view('catalog('+JSON.stringify(system)+')');
    for(const id of ['browser-search','system-filter','vendor-grid','browser-count'])assert.ok(markup.includes('id="'+id+'"'));
    assert.equal((markup.match(/data-browser=/g)||[]).length,count,system);
    assert.equal((markup.match(/class="vendor-link browser-get" href="https:\/\//g)||[]).length,count,system);
    assert.equal((markup.match(/class="vendor-link browser-help" href="https:\/\//g)||[]).length,count,system);
    assert.equal((markup.match(/class="browser-update"/g)||[]).length,count,system);
    assert.equal((markup.match(/class="setup-link browser-launcher"/g)||[]).length,system==='Windows'?5:0,system);
    assert.doesNotMatch(markup,/undefined|javascript:|file:\/\//i);
    assert.doesNotMatch(markup,/target="_blank"/);
    for(const match of markup.matchAll(/<a [^>]*href="https:[^>]+>/g))assert.match(match[0],/rel="noopener noreferrer"/);
  }
  assert.match(view('catalogRows("Windows","Opera")'),/href="\/downloads#launcher"/);
  assert.doesNotMatch(view('catalogRows("Windows","Samsung")'),/browser-launcher/);
  assert.match(view('catalogRows("ChromeOS")'),/Check ChromeOS updates/);
  assert.match(view('catalogRows("Linux","brave")'),/https:\/\/brave\.com\/linux\//);
  assert.equal(view('browserSource("Samsung Internet","iOS")'),null);
});
test('Android and iOS use the correct store IDs and Safari uses Apple software updates',()=>{
  const stores={
    Chrome:['com.android.chrome','535886823'],Edge:['com.microsoft.emmx','1288723196'],
    Firefox:['org.mozilla.firefox','989804926'],Brave:['com.brave.browser','1052879175'],
    Opera:['com.opera.browser','1411869974'],'Samsung Internet':['com.sec.android.app.sbrowser',null]
  };
  for(const [name,[android,ios]] of Object.entries(stores)){
    const call='browserSource('+JSON.stringify(name)+',';
    const play=view(call+'"Android").url');
    assert.equal(play,'https://play.google.com/store/apps/details?id='+android);
    if(!ios)continue;
    const appStore=new URL(view(call+'"iOS").url'));
    assert.equal(appStore.origin,'https://apps.apple.com');
    assert.ok(appStore.pathname.endsWith('/id'+ios));
  }
  assert.equal(view('browserSource("Safari","iOS").url'),'https://support.apple.com/en-us/102665');
  assert.equal(view('browserSource("Safari","Android")'),null);
  assert.equal(view('catalogMatches().length'),7);
  assert.equal(view('catalogMatches("","  miCROsoft ")[0]'),'Edge');
  assert.equal(view('catalogMatches("Android","samsung internet")[0]'),'Samsung Internet');
  const noMatch=view('catalogRows("Android","<img>")');
  assert.match(noMatch,/No browsers found/);
  assert.match(noMatch,/id="browser-clear"/);
  assert.doesNotMatch(noMatch,/<img>|data-browser=/);
});

test('portal links keep one window and desktop guides only expose supported installation choices',()=>{
  assert.doesNotMatch(bundle,/target=["']_blank|window\.open\s*\(/);
  const p='({id:12,name:"Alpha",homepage:"https://example.org/"})';
  assert.match(view('openLink('+p+')'),/data-profile-web="12"/);assert.doesNotMatch(view('openLink('+p+')'),/href=|https:\/\//);
  const desktop=code=>view("globalThis.window={__SMP_DESKTOP__:true};location.origin='https://multiprofile.silentbot.online';"+code);
  assert.match(desktop('openLink('+p+')'),/data-open-profile="12"/);
  assert.doesNotMatch(desktop('openLink('+p+')'),/href=|https:\/\//);
  const cards=desktop('catalog("Windows")');
  assert.doesNotMatch(cards,/href="https:|data-native-setup=/);
  for(const browser of ['Chrome','Edge','Opera','Brave','Firefox']){
    assert.ok(cards.includes('data-install-guide="'+browser+'"'));
    const steps=desktop('publisherGuide("'+browser+'","Windows")[1]');
    assert.ok(steps.includes('data-native-setup="'+browser+'"'));
    assert.match(steps,/WebView2/);
  }
  for(const args of ['"Safari","iOS"','"Samsung Internet","Windows"','"Chrome","Android"']){
    assert.doesNotMatch(desktop('publisherGuide('+args+')[1]'),/data-native-setup|href=/);
  }
  assert.equal(view("globalThis.window={__SMP_DESKTOP__:true};location.origin='https://example.org';desktopPortal()"),false);
});
test('desktop profile messages identify a saved account and profile without passing private fields',()=>{
  const encode=(homepage,id=12,owner=7)=>view('desktopProfileMessage('+JSON.stringify(owner)+','+
    JSON.stringify({id,homepage,notes:'private note',name:'Private name'})+')');
  assert.equal(encode('https://example.org'),'profile:7:12:https://example.org/');
  assert.equal(encode(''),'profile:7:12:https://multiprofile.silentbot.online/start');
  assert.equal(encode('',0),'');
  assert.equal(encode('',4,-5),'');
  for(const url of ['javascript:alert(1)','file:///tmp/test','https://x:y@example.org','https://example.org/?token=example','https://example.org/#reset=example']){
    assert.equal(encode(url),'');
  }
});
const nativeView=code=>view(`globalThis.window={__SMP_DESKTOP__:true,__SMP_NATIVE_LAUNCH__:true};
  location.origin='https://multiprofile.silentbot.online';
  const savedProfile={id:12,name:'<Alpha>',homepage:'https://example.org/a:b',device_type:'desktop',os:'Windows',browser:'Chrome'};
  `+code);
test('Windows profile actions identify the selected browser and retain the explicit embedded option',()=>{
  for(const browser of ['Chrome','Edge','Firefox','Brave','Opera']){
    const render=code=>nativeView('savedProfile.browser='+JSON.stringify(browser)+';'+code);
    const html=render('launchInstructions(savedProfile)');
    assert.ok(html.includes('aria-label="Open in '+browser+': &lt;Alpha&gt;"'));
    assert.match(html,/data-embedded="true" aria-label="Open in app:/);
    assert.match(render('profileRecord(savedProfile)'),/data-embedded="true"/);
    assert.ok(render("chooseLaunchMode('installed');profileRecord(savedProfile)").includes('title="Open in '+browser+' on this PC'));
    assert.equal(render("me={id:7};chooseLaunchMode('installed');me={id:8};preferEmbedded()"),true);
    assert.equal(render('desktopProfileMessage(7,savedProfile)'),'open:7:12:'+browser+':https://example.org/a:b');
    assert.equal(render('desktopProfileMessage(7,{...savedProfile,homepage:""})'),'open:7:12:'+browser+':https://multiprofile.silentbot.online/start');
    assert.equal(render('desktopProfileMessage(7,savedProfile,true)'),'profile:7:12:https://example.org/a:b');
  }
  for(const setup of ['window.__SMP_NATIVE_LAUNCH__=1','window.__SMP_DESKTOP__=false','location.origin="https://example.org"',
    'savedProfile.browser="Safari"','savedProfile.browser="Chrome:invalid"','savedProfile.browser="Samsung Internet"']){
    assert.equal(nativeView(setup+';desktopProfileMessage(7,savedProfile)'),'profile:7:12:https://example.org/a:b');
  }
  assert.equal(nativeView('desktopProfileMessage(7,{...savedProfile,homepage:"https://example.org/?token=secret"})'),'');
});
test('desktop launch refreshes the account and rejects changed or archived profiles before dispatch',async()=>{
  const run=(changes={},user=7,embedded=false)=>nativeView(`
    me={id:7};profiles=[savedProfile];
    const messages=[];
    window.chrome={webview:{postMessage:value=>messages.push(value)}};
    api=async url=>url==='/api/me'?{user:{id:${user}}}:{profiles:[{...savedProfile,...${JSON.stringify(changes)}}]};
    openDesktopProfile(12,${embedded}).then(()=>[messages.join(','),pending,error].join('|'))
  `);
  assert.equal(await run(),'open:7:12:Chrome:https://example.org/a:b|false|false');
  assert.equal(await run({},7,true),'profile:7:12:https://example.org/a:b|false|false');
  assert.equal(await run({},8),'|false|true');
  for(const change of [{id:99},{name:'Changed'},{homepage:''},{os:'Linux'},{device_type:'phone'},{browser:'Firefox'}]){
    assert.equal(await run(change),'|false|true');
  }
});

test('blank web homepages preserve dashboard with installed-app handoff and no private URL',()=>{
  const html=view('openLink({name:"Personal",homepage:"",id:71,notes:"secret"})');
  assert.match(html,/data-profile-web="71"/); assert.doesNotMatch(html,/href=|\/start/);
  assert.doesNotMatch(html,/secret|\?id=/);
  assert.equal(view('profileHome("https://example.org/path?q=one")'),'https://example.org/path?q=one');
  assert.equal(view('profileHome("javascript:alert(1)")'),'');
  assert.equal(view('openLink(null)'),'');
  assert.equal(view('profileHome(null)'),'/start');
});
test('browser labels use the reported engine and device family',()=>{
  for(const [ua,browser] of [['Chrome/123 Edg/123','Microsoft Edge'],['Chrome/123 OPR/123','Opera'],['Firefox/123','Firefox'],['Android; wv) Chrome/123','Android WebView'],['iPhone Mobile Safari/18','Safari']]){
    assert.equal(view('startEnvironment('+JSON.stringify(ua)+').browser'),browser);
  }
  assert.equal(view('startEnvironment("Chrome/123",[{brand:"Brave"}]).browser'),'Brave');
  assert.equal(view('startEnvironment("Windows Chrome/123",[{brand:"Google Chrome"}]).browser'),'Google Chrome');
  assert.equal(view('startEnvironment("Android Mobile").kind'),'Mobile');
});
test('public dashboard samples and the installer allowlist contain no account data or remote downloads',async()=>{
  const release=await getRelease();
  const markup=view('me={name:"private-name",email:"private-email"};showcaseMarkup()');
  assert.doesNotMatch(markup,/private-name|private-email/);
  assert.equal((markup.match(/data-showcase-view=/g)||[]).length,8);
  const links=view('showcaseDownloads('+JSON.stringify(release)+')');
  assert.equal((links.match(/<a download/g)||[]).length,2);
  assert.doesNotMatch(links,/\.zip|SHA-256|https?:/i);
  for(const f of release.files)f.url='https://example.org/file.exe';
  assert.equal(view('showcaseDownloads('+JSON.stringify(release)+')'),'');
});

test('the six workflow illustrations are static and link only to first-party destinations',async()=>{
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  const section=html.split('<section id="features"')[1].split('</section>')[0];
  assert.equal((section.match(/class="domain-art"/g)||[]).length,6);
  assert.equal((section.match(/<summary>How it works<\/summary>/g)||[]).length,6);
  assert.deepEqual([...section.matchAll(/href="(\/[^"]+)"/g)].map(m=>m[1]),[
    '/login','/verify-email','/dashboard/profiles','/resend','/dashboard/activity','/start'
  ]);
  assert.doesNotMatch(section,/<script|<iframe|<image|<form|<input|<foreignObject|onload=|onclick=/i);
});

test('branded sections, accessible illustration titles and structured homepage details agree',async()=>{
  const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
  const graph=JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1])['@graph'];
  const sections=graph.find(node=>node['@type']==='WebPage').hasPart;
  assert.equal(new Set(sections.map(part=>part.url)).size,6);
  for(const part of sections){
    const id=new URL(part.url).hash.slice(1);
    assert.equal(part['@type'],'WebPageElement');
    assert.match(part.name,/^Silent MultiProfile /);
    assert.ok(html.includes('id="'+id+'" aria-labelledby="'+id+'-title"'));
    assert.ok(html.includes('<title id="'+id+'-art">'+part.name.replace('&','&amp;')+' preview.'));
    assert.ok(html.includes('<p>'+part.description+'</p>'));
  }
});

test('the five target dimensions use real viewport measurements in either orientation',()=>{
  for(const [i,[width,height]] of [[320,640],[390,844],[430,932],[768,1024],[1366,768]].entries()){
    assert.match(view('compareScreen('+[i,false,width,height].join(',')+')'),/Exact match/);
    assert.match(view('compareScreen('+[i,true,height,width].join(',')+')'),/Exact match/);
  }
  assert.match(view('compareScreen(1,false,400,840)'),/Width 10 px over · Height 4 px under/);
});
