import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const version='1.1.0';
const root=new URL('../../downloads/',import.meta.url);
const catalogue=[
  {kind:'windows-setup',title:'Windows setup (unsigned preview)',file:'Silent-MultiProfile-Setup-'+version+'.exe'},
  {kind:'windows-preview',title:'Windows portable launcher (unsigned preview)',file:'portal-windows-preview-'+version+'.zip'},
  {kind:'windows-source',title:'Windows source code',file:'portal-windows-source-'+version+'.zip'}
];
function validFormat(data,kind){
  if(kind!=='windows-setup')return data.readUInt32LE(0)===0x04034b50;
  if(data.length<64||data.readUInt16LE(0)!==0x5a4d)return false;
  const pe=data.readUInt32LE(60);
  return pe>=64&&pe<=data.length-4&&data.readUInt32LE(pe)===0x00004550;
}
// Only serve known names and bytes matching the manifest. A digest does not authenticate the publisher.
export async function readPackages(dir=root,requestedPath){
  const files=requestedPath===undefined?catalogue:catalogue.filter(x=>'/downloads/'+x.file===requestedPath);
  if(!files.length)return [];
  let manifest;
  try {manifest=JSON.parse(await readFile(new URL('manifest.json',dir),'utf8'));}
  catch {return [];}
  if(manifest?.version!==version||!Array.isArray(manifest.files))return [];
  const out=[];
  for(const {kind,title,file} of files){
    const matches=manifest.files.filter(x=>x?.file===file);
    if(matches.length!==1)continue;
    const [record]=matches;
    if(!Number.isSafeInteger(record.bytes)||record.bytes<4||record.bytes>5*1024*1024)continue;
    let data;try{data=await readFile(new URL(file,dir));}catch{continue;}
    if(data.length!==record.bytes||!validFormat(data,kind))continue;
    const sha256=createHash('sha256').update(data).digest('hex');
    if(sha256!==record.sha256)continue;
    out.push({data,meta:{title,kind,version,file,bytes:data.length,sha256,url:'/downloads/'+file}});
  }
  return out;
}
export async function getRelease(){
  return {version,channel:'web',files:(await readPackages()).map(p=>p.meta)};
}
export async function sendDownload(req,res,p){
  const [item]=await readPackages(root,p);
  if(!item){
    res.writeHead(404,{'Content-Type':'application/json','Cache-Control':'no-store'});
    return res.end(JSON.stringify({error:'Release file unavailable'}));
  }
  const type=item.meta.kind==='windows-setup'?'application/octet-stream':'application/zip';
  res.writeHead(200,{'Content-Type':type,'Content-Length':item.meta.bytes,
    'Content-Disposition':'attachment; filename="'+item.meta.file+'"',
    'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache, must-revalidate, no-transform','ETag':'"'+item.meta.sha256+'"',
    'Content-Security-Policy':"default-src 'none'; sandbox"});
  res.end(req.method==='HEAD'?undefined:item.data);
}
