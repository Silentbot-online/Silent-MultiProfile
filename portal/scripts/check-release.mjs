import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const manifest=JSON.parse(await readFile(new URL('../package.json',import.meta.url)));
const lock=JSON.parse(await readFile(new URL('../package-lock.json',import.meta.url)));
assert.deepEqual(lock.packages[''].dependencies,manifest.dependencies);
assert.equal(lock.version,manifest.version);
for(const [name,dep] of Object.entries(lock.packages)){
  if(!name)continue;
  assert.match(dep.resolved,/^https:\/\/registry\.npmjs\.org\//);
  assert.match(dep.integrity,/^sha512-[a-zA-Z0-9+/]+=*$/);
  if(dep.optional&&dep.libc&&process.platform==='linux'&&!dep.libc.includes(process.report.getReport().header.glibcVersionRuntime?'glibc':'musl'))continue;
  if(dep.optional&&((dep.os&&!dep.os.includes(process.platform))||(dep.cpu&&!dep.cpu.includes(process.arch))))continue;
  const installed=JSON.parse(await readFile(new URL('../'+name+'/package.json',import.meta.url)));
  assert.equal(installed.version,dep.version,name);
}
require('mysql2/promise');
require('nodemailer');
console.log('Locked runtime packages loaded');
require('bcryptjs');
