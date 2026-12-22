// Only the isolated Hostinger stage uses this entry. No HTTP test endpoint.
import {openSync,closeSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
if(process.env.SMP_STAGE!=='mpqa1222'||!/^u\d+_mpqa1222$/.test(process.env.DB_NAME))throw Error('Staging database required');
await import('../src/backend/index.mjs');
try{
  closeSync(openSync(new URL('../.qa-running',import.meta.url),'wx'));
  const test=spawn(process.execPath,[fileURLToPath(new URL('./staging.mjs',import.meta.url))],{env:{...process.env,NODE_OPTIONS:'',FORCE_COLOR:'0',PORT:'0'},stdio:['ignore','pipe','pipe'],timeout:105000});
  for(const stream of [test.stdout,test.stderr])stream.on('data',bytes=>{
    for(const line of bytes.toString().split('\n')){
      const item=line.match(/QA (?:PASS|FAIL) [a-zA-Z0-9_ -]+|ERR_[A-Z_]+|EACCES|ENOENT|ReferenceError|TypeError|SyntaxError/);
      if(item)console.log('Stage result '+item[0]);
    }
  });
  test.on('error',()=>console.error('QA FAIL spawn'));
  test.on('exit',code=>console.log('QA exit '+code));
}catch(e){if(e.code!=='EEXIST')console.error('QA FAIL stage lock');}
