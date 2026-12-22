import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const version='1.1.0';
const root=new URL('../../downloads/',import.meta.url);
const catalogue=[
  {kind:'windows-setup',title:'Windows setup (unsigned preview)',file:'Silent-MultiProfile-Setup-'+version+'.exe'},
  {kind:'android-apk',title:'Android app',file:'Silent-MultiProfile-'+version+'.apk'}
];
// Check the APK container without unpacking it. Release CI verifies the APK signature.
function androidPackage(data){
  if(data.length<52||data.readUInt32LE(0)!==0x04034b50)return false;
  const end=data.lastIndexOf(Buffer.from([0x50,0x4b,0x05,0x06]));
  if(end<30||end+22>data.length||end+22+data.readUInt16LE(end+20)!==data.length)return false;
  const count=data.readUInt16LE(end+10),required=new Set(['AndroidManifest.xml','classes.dex']);
  let offset=data.readUInt32LE(end+16);
  if(offset+data.readUInt32LE(end+12)!==end)return false;
  for(let i=0;i<count;i++){
    if(offset+46>end||data.readUInt32LE(offset)!==0x02014b50)return false;
    const length=data.readUInt16LE(offset+28),local=data.readUInt32LE(offset+42);
    if(local+30+length>offset||data.readUInt32LE(local)!==0x04034b50||data.readUInt16LE(local+26)!==length)return false;
    const name=data.subarray(offset+46,offset+46+length);
    if(!name.equals(data.subarray(local+30,local+30+length)))return false;
    required.delete(name.toString('utf8'));
    offset+=46+length+data.readUInt16LE(offset+30)+data.readUInt16LE(offset+32);
  }
  return offset===end&&required.size===0;
}
function validFormat(data,kind){
  if(kind==='android-apk')return androidPackage(data);
  if(kind!=='windows-setup')return false;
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
  const type=item.meta.kind==='windows-setup'?'application/octet-stream':'application/vnd.android.package-archive';
  res.writeHead(200,{'Content-Type':type,'Content-Length':item.meta.bytes,
    'Content-Disposition':'attachment; filename="'+item.meta.file+'"',
    'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache, must-revalidate, no-transform','ETag':'"'+item.meta.sha256+'"',
    'Content-Security-Policy':"default-src 'none'; sandbox"});
  res.end(req.method==='HEAD'?undefined:item.data);
}
