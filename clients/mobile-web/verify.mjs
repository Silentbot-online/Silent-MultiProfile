import assert from 'node:assert/strict';
import {readFile,mkdtemp} from 'node:fs/promises';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const manifestUrl = '/mp-install/manifest.webmanifest';
const root = new URL('./public', import.meta.url);
const read = pathname => readFile(new URL('./public' + pathname, import.meta.url));
const manifest = JSON.parse(await read(manifestUrl));
assert.deepEqual([manifest.id,manifest.start_url,manifest.scope,manifest.display],['/','/','/','standalone']);
assert.equal(manifest.serviceworker, undefined);
for (const [path,width] of [...manifest.icons.map(icon=>[icon.src,+icon.sizes.split('x')[0]]),['/mp-install/touch-180.png',180]]) {
  assert.match(path,/^\/mp-install\/icon-(192|512)\.png$|^\/mp-install\/touch-180\.png$/);
  const png = await read(path);
  assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16),width);
  assert.equal(png.readUInt32BE(20),width);
}
const head = await readFile(new URL('./head.fragment.html',import.meta.url),'utf8');
assert.equal(head.match(/<link(?:\s|>)/g).length,2);
assert.ok(!/script|iframe|http:|https:/.test(head));
const allowed = new Set([manifestUrl,'/mp-install/touch-180.png',...manifest.icons.map(icon => icon.src)]);
const server = createServer(async(req,res) => {
  if(req.url === '/') {
    res.writeHead(200,{'Content-Type':'text/html'});
    return res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">'+head+'</head><body>Isolated manifest fixture</body></html>');
  }
  if (!allowed.has(req.url)) return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':req.url===manifestUrl?'application/manifest+json':'image/png'});
  res.end(await read(req.url));
});
server.listen(0,'127.0.0.1'); await once(server,'listening');
try {
  const origin = 'http://127.0.0.1:'+server.address().port;
  assert.match(await (await fetch(origin)).text(),/rel="manifest"/);
  for (const url of allowed) {
    const response = await fetch(origin+url);
    assert.equal(response.status,200);
    assert.equal(response.headers.get('content-type'),url===manifestUrl?'application/manifest+json':'image/png');
  }
  assert.equal((await fetch(origin+'/sw.js')).status,404);
  console.log('PASS fixture manifest, icon dimensions, static HTTP types, and no service worker');
  if(process.env.PLAYWRIGHT_MODULE && process.env.CHROME_BINARY) {
    const {chromium,devices}=await import(process.env.PLAYWRIGHT_MODULE);
    const profile=await mkdtemp(join(tmpdir(),'mp-pwa-fixture-'));
    const context=await chromium.launchPersistentContext(profile,{...devices['Pixel 7'],executablePath:process.env.CHROME_BINARY,headless:true});
    try {
      const page=await context.newPage();
      const cdp=await context.newCDPSession(page);
      await page.goto(origin);
      const observed=await cdp.send('Page.getAppManifest');
      assert.equal(observed.url,origin+manifestUrl);
      assert.equal(observed.errors.length,0,JSON.stringify(observed.errors));
      assert.deepEqual(await page.evaluate(async()=> (await navigator.serviceWorker.getRegistrations()).map(r=>r.scope)),[]);
      const install=await cdp.send('Page.getInstallabilityErrors');
      console.log('PASS Chromium mobile emulation: recognized manifest, no registered service workers');
      console.log('Chromium installability diagnostics: '+JSON.stringify(install.installabilityErrors));
    } finally {await context.close();}
  }
} finally {server.close();}
