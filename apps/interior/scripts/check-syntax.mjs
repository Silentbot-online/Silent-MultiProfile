import { spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
const paths=['server','scripts','tests','src'];
let checked=0;
for (const dir of paths){
  for(const entry of await readdir(dir,{withFileTypes:true})){
    if(!entry.isFile()||!entry.name.match(/\.(?:js|mjs|cjs)$/))continue;
    const file=path.join(dir,entry.name);
    const result=spawnSync(process.execPath,['--check',file],{stdio:'inherit'});
    if(result.status!==0)process.exit(result.status||1);
    checked++;
  }
}
console.log(`Syntax check passed for ${checked} JavaScript modules`);
