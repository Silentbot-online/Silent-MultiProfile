import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist');
const assets = path.join(out, 'portal-assets');
const html = await readFile(path.join(root, 'portal-shell.html'), 'utf8');
if (!html.includes('src="/portal-assets/app.js"') || !html.includes('href="/portal-assets/style.css"')) throw Error('Missing frontend entry');
await mkdir(assets, { recursive: true });
await Promise.all([
  writeFile(path.join(out, 'portal-shell.html'), html),
  cp(path.join(root, 'src', 'app.js'), path.join(assets, 'app.js')),
  cp(path.join(root, 'src', 'style.css'), path.join(assets, 'style.css')),
  ...['favicon.svg','portal.webmanifest','icon-192.png','icon-512.png','touch-180.png'].map(name=>cp(path.join(root,'public',name),path.join(assets,name)))
]);
console.log('Web production build passed: dist/portal-shell.html, dist/portal-assets/app.js, dist/portal-assets/style.css');
