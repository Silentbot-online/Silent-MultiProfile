import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const html=await readFile('dist/index.html','utf8');
const script=await readFile('dist/app.js','utf8');
if(!script.includes('Signed-in browsers')||!script.includes('Welcome back')||!html.includes('/style.css')||!html.includes('/app.js'))throw Error('Incomplete portal bundle');
const tag=async p=>createHash('sha256').update(await readFile('dist/'+p)).digest('hex').slice(0,12);
await writeFile('dist/index.html',html.replace('/app.js','/app.js?v='+await tag('app.js')).replace('/style.css','/style.css?v='+await tag('style.css')));
for(const file of ['icon-192.png','icon-512.png','touch-180.png','manifest.webmanifest','manifest.json','logo.svg','favicon.svg','robots.txt','sitemap.xml'])await readFile('dist/'+file);
console.log('Verified production assets');
