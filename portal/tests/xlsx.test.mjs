import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {crc32,deflateRawSync} from 'node:zlib';

const code=await readFile(new URL('../src/pages/xlsx.js',import.meta.url),'utf8');
const book=runInNewContext(code+'\n;mpBook',{TextEncoder,TextDecoder,ReadableStream,DecompressionStream});
const template=Buffer.from(book.template());
const parts=await book.unpack(template);
const sheet='xl/worksheets/sheet1.xml';

// Independent writer uses Node's zlib for DEFLATE and CRC. This also checks
// stream-based ZIP producers that put part sizes in data descriptors.
function zip(entries,{descriptor=false,wrongSize=false}={}){
  const files=[],directory=[];
  let offset=0;
  for(const [name,value] of entries){
    const path=Buffer.from(name),plain=Buffer.from(value),packed=deflateRawSync(plain);
    const h=Buffer.alloc(30),c=Buffer.alloc(46),d=Buffer.alloc(16);
    h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(descriptor?8:0,6);
    h.writeUInt16LE(8,8);h.writeUInt16LE(path.length,26);
    d.writeUInt32LE(0x08074b50);d.writeUInt32LE(crc32(plain),4);d.writeUInt32LE(packed.length,8);
    d.writeUInt32LE(wrongSize&&name===sheet?16:plain.length,12);
    if(!descriptor)d.copy(h,14,4);
    c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);h.copy(c,6,4);d.copy(c,16,4);c.writeUInt32LE(offset,42);
    files.push(h,path,packed);
    if(descriptor)files.push(d);
    directory.push(c,path);
    offset+=30+path.length+packed.length+(descriptor?16:0);
  }
  const end=Buffer.alloc(22),table=Buffer.concat(directory);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);
  end.writeUInt32LE(table.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...files,table,end]);
}

test('XLSX sample has six metadata fields, no credentials, and supports compressed and streaming ZIPs',async()=>{
  assert.equal(parts.size,5);
  const labels=[...parts.get(sheet).matchAll(/<t>(.*?)<\/t>/g)].map(m=>m[1]);
  assert.deepEqual(labels.slice(0,6),['name','homepage','device_type','os','browser','notes']);
  assert.equal(labels.length,18);
  assert.equal(labels[6],'Project Alpha');assert.equal(labels[12],'Project Beta');
  assert.doesNotMatch(parts.get(sheet),/<f>|password|token|cookie|session|href=/i);
  for(const descriptor of [false,true]){
    const extracted=await book.unpack(zip([...parts],{descriptor}));
    assert.deepEqual([...extracted],[...parts]);
  }
});

test('XLSX blocks altered bytes and directory confusion before parsing',async()=>{
  const end=template.length-22,directory=template.readUInt32LE(end+16);
  for(const index of [0,6,18,30,85,directory,directory+8,directory+42,end+16]){
    const damaged=Buffer.from(template);damaged[index]^=1;
    await assert.rejects(book.unpack(damaged),/XLSX|worksheet|plain-text/);
  }
  for(const path of [sheet,'../sheet1.xml','xl\\worksheets\\sheet1.xml','xl/vbaProject.bin','xl/externalLinks/link1.xml','xl/worksheets/sheet2.xml']){
    await assert.rejects(book.unpack(zip([...parts,[path,'<x/>']])),/XLSX|plain-text/);
  }
  await assert.rejects(book.unpack(template.subarray(0,-1)));
  await assert.rejects(book.unpack(Buffer.concat([template,Buffer.from('tail')])));
});

test('XLSX rejects disallowed declarations, non-UTF8 input, dishonest DEFLATE sizes and excessive expansion',async()=>{
  for(const value of ['<!DOCTYPE x><x/>','<?xml-stylesheet href="example"?><x/>',Buffer.from([0xff])]){
    const bad=new Map(parts);bad.set(sheet,value);
    await assert.rejects(book.unpack(zip([...bad])));
  }
  const misleading=new Map(parts);
  misleading.set(sheet,'Z'.repeat(200000));
  await assert.rejects(book.unpack(zip([...misleading],{wrongSize:true})),/valid.*XLSX/);
  const large=new Map(parts);large.set(sheet,'Z'.repeat(3000001));
  await assert.rejects(book.unpack(zip([...large])),/expands/);
  large.set(sheet,'Z'.repeat(2200000));large.set('xl/sharedStrings.xml','Y'.repeat(1900000));
  await assert.rejects(book.unpack(zip([...large])),/expands/);
  await assert.rejects(book.unpack(new Uint8Array(2000001)));
});
