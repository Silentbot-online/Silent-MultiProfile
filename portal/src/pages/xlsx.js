// A deliberately narrow XLSX reader. Only the declarative values in one visible
// worksheet are read. No uploaded archive copies, HTML rendering or remote I/O.
const mpBook = (() => {
  const spreadsheet='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const relBase='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const relNS='http://schemas.openxmlformats.org/package/2006/relationships';
  const typesNS='http://schemas.openxmlformats.org/package/2006/content-types';
  const bookType='application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const workbook='xl/workbook.xml',sheet='xl/worksheets/sheet1.xml',strings='xl/sharedStrings.xml';
  const content='[Content_Types].xml',rels='_rels/.rels',bookRels='xl/_rels/workbook.xml.rels';
  const required=[content,rels,workbook,bookRels,sheet];
  const permitted=new Set([...required,strings,'xl/styles.xml','xl/theme/theme1.xml','docProps/core.xml','docProps/app.xml']);
  const invalid='Use a valid, unencrypted XLSX file with one worksheet. Try the XLSX template.';
  const unsafe='Use one visible, plain-text sheet. Remove formulas, macros, hyperlinks and other embedded content.';
  function check(valid,message=invalid){if(!valid)throw Error(message);}
  function crc32(bytes){
    let sum=0xffffffff;
    for(const byte of bytes){
      sum^=byte;
      for(let j=0;j<8;j++)sum=(sum>>>1)^((sum&1)?0xedb88320:0);
    }
    return (sum^0xffffffff)>>>0;
  }
  async function inflate(packed,size){
    const unsupported='This browser cannot unpack XLSX files. Use CSV or JSON instead.';
    check(typeof DecompressionStream==='function'&&typeof ReadableStream==='function',unsupported);
    let decoder;
    try{decoder=new DecompressionStream('deflate-raw');}catch{throw Error(unsupported);}
    // Bound each input chunk as well as the output. Never buffer the full
    // decompressed stream on the strength of an untrusted size declaration.
    let offset=0,used=0;
    const stream=new ReadableStream({pull(controller){
      if(offset===packed.length)return controller.close();
      const end=Math.min(offset+1024,packed.length);
      controller.enqueue(packed.subarray(offset,end));offset=end;
    }});
    const reader=stream.pipeThrough(decoder).getReader(),output=new Uint8Array(size);
    try{
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        check(used+value.length<=size);
        output.set(value,used);used+=value.length;
      }
      check(used===size);
      return output;
    }catch{
      await reader.cancel().catch(()=>{});
      throw Error(invalid);
    }finally{reader.releaseLock();}
  }
  // Only ordinary, single-volume ZIPs. Cross-check the central directory and
  // local records, and reject duplicate/overlapping records and unknown parts.
  async function unpack(bytes){
    const end=bytes.length-22;
    check(end>0&&bytes.length<=2000000);
    const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const u16=n=>data.getUint16(n,true),u32=n=>data.getUint32(n,true);
    function nameAt(pos,len){
      check(len>0&&len<=64&&pos+len<=end);
      const name=String.fromCharCode(...bytes.subarray(pos,pos+len));
      check(permitted.has(name),unsafe);
      return name;
    }
    function extras(pos,len){
      const limit=pos+len;
      check(len<=4096&&limit<=end);
      while(pos<limit){
        check(pos+4<=limit && [0x000a,0x5455,0xa220,0x7875].includes(u16(pos)));
        pos+=4+u16(pos+2);
      }
      check(pos===limit);
    }
    check(u32(end)===0x06054b50&&!u32(end+4)&&!u16(end+20));
    const count=u16(end+10),directory=u32(end+16);
    check(count===u16(end+8)&&count>=required.length&&count<=permitted.size&&directory+u32(end+12)===end);
    const records=[],names=new Set();
    let pos=directory,total=0;
    for(let i=0;i<count;i++){
      check(pos+46<=end&&u32(pos)===0x02014b50&&u16(pos+6)<=20);
      const flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16),packed=u32(pos+20),size=u32(pos+24);
      const n=u16(pos+28),extra=u16(pos+30),local=u32(pos+42),name=nameAt(pos+46,n);
      check(!names.has(name)&&!u16(pos+32)&&!u16(pos+34)&&!(flags&~0x80e));
      check(((method===0&&packed===size&&!(flags&6))||method===8)&&packed&&size);
      total+=size;
      check(size<=3000000&&total<=4000000,'The workbook expands beyond the safe size limit. Split it into smaller files.');
      names.add(name);extras(pos+46+n,extra);
      check(local+30<=directory&&u32(local)===0x04034b50&&u16(local+4)===u16(pos+6));
      check(u16(local+6)===flags&&u16(local+8)===method&&nameAt(local+30,u16(local+26))===name);
      const localExtra=u16(local+28),start=local+30+n+localExtra;
      extras(local+30+n,localExtra);
      let stop=start+packed;
      check(stop<=directory);
      const descriptor=Boolean(flags&8);
      for(const [delta,value] of [[0,crc],[4,packed],[8,size]]){
        const actual=u32(local+14+delta);
        check(actual===value||(descriptor&&actual===0));
      }
      if(descriptor){
        if(u32(stop)===0x08074b50)stop+=4;
        check(stop+12<=directory&&u32(stop)===crc&&u32(stop+4)===packed&&u32(stop+8)===size);
        stop+=12;
      }
      records.push({local,start,stop,method,name,packed,size,crc});
      pos+=46+n+extra;
    }
    check(pos===end&&required.every(key=>names.has(key)));
    records.sort((a,b)=>a.local-b.local);
    check(records[0].local===0&&records.every((r,i)=>r.stop===(records[i+1]?.local??directory)));
    const parts=new Map();
    for(const r of records){
      const bytesIn=bytes.subarray(r.start,r.start+r.packed);
      const xml=r.method===8?await inflate(bytesIn,r.size):bytesIn;
      check(crc32(xml)===r.crc);
      let text;
      try{text=new TextDecoder('utf-8',{fatal:true}).decode(xml);}catch{throw Error(invalid);}
      check(!/<!|<\?|\0/.test(text.replace(/^\s*<\?xml\s+[^<>?]*\?>/i,'')),unsafe);
      parts.set(r.name,text);
    }
    return parts;
  }

  function documentRoot(text){
    check(typeof DOMParser==='function','Use CSV or JSON in this browser.');
    check((text.match(/</g)||[]).length<=30000);
    const doc=new DOMParser().parseFromString(text,'application/xml');
    const root=doc.documentElement;
    check(root&&root.localName!=='parsererror'&&!doc.getElementsByTagName('parsererror').length);
    for(const el of doc.getElementsByTagName('*')){
      check(!/^(?:f|formula\d*|hyperlinks?|definedName|externalReferences?|externalLink|connection|oleObjects?|mergeCells|dataValidations|conditionalFormatting|drawing|controls?|macrosheet|tableParts|sheetProtection)$/i.test(el.localName),unsafe);
      check(!el.hasAttribute('href')&&!el.hasAttributeNS('http://www.w3.org/1999/xlink','href'),unsafe);
      if(el.hasAttribute('hidden'))check(['0','false'].includes(el.getAttribute('hidden')),unsafe);
    }
    return root;
  }
  function partsOf(el,name){return [...el.getElementsByTagNameNS(spreadsheet,name)];}
  function is(el,name){return el&&el.namespaceURI===spreadsheet&&el.localName===name;}
  function verifyRelationships(root,allowed){
    check(root.localName==='Relationships'&&root.namespaceURI===relNS);
    const byPath=new Map(),ids=new Set();
    for(const rel of root.children){
      const id=rel.getAttribute('Id'),mode=rel.getAttribute('TargetMode'),target=rel.getAttribute('Target');
      const path=target?.startsWith('/')?target.slice(1):(allowed.has(workbook)?'':'xl/')+target;
      check(rel.namespaceURI===relNS&&rel.localName==='Relationship'&&id&&!ids.has(id)&&
        (!mode||mode==='Internal')&&allowed.has(path)&&!byPath.has(path)&&rel.getAttribute('Type')===allowed.get(path),unsafe);
      ids.add(id);byPath.set(path,id);
    }
    return byPath;
  }
  function workbookParts(texts){
    const docs=new Map();
    for(const [key,xml] of texts)docs.set(key,documentRoot(xml));
    const types=docs.get(content);
    check(types.localName==='Types'&&types.namespaceURI===typesNS);
    const mimes=new Map();
    for(const item of types.children){
      const mime=item.getAttribute('ContentType');
      check(item.namespaceURI===typesNS&&mime&&!/macro|vba|external|activex|oleobject/i.test(mime),unsafe);
      if(item.localName==='Default'){
        check(['xml','rels'].includes(item.getAttribute('Extension')),unsafe);
      }else{
        const path=item.getAttribute('PartName');
        check(item.localName==='Override'&&path?.startsWith('/')&&permitted.has(path.slice(1))&&!mimes.has(path),unsafe);
        mimes.set(path,mime);
      }
    }
    check(mimes.get('/'+workbook)===bookType+'sheet.main+xml'&&mimes.get('/'+sheet)===bookType+'worksheet+xml');
    const rootLinks=verifyRelationships(docs.get(rels),new Map([
      [workbook,relBase+'/officeDocument'],['docProps/app.xml',relBase+'/extended-properties'],
      ['docProps/core.xml',relNS+'/metadata/core-properties']
    ]));
    const links=verifyRelationships(docs.get(bookRels),new Map([
      [sheet,relBase+'/worksheet'],[strings,relBase+'/sharedStrings'],['xl/styles.xml',relBase+'/styles'],
      ['xl/theme/theme1.xml',relBase+'/theme']
    ]));
    check(rootLinks.has(workbook)&&links.has(sheet)&&links.has(strings)===texts.has(strings));
    check([...rootLinks.keys(),...links.keys()].every(key=>texts.has(key)));
    const main=docs.get(workbook),sheets=partsOf(main,'sheet');
    check(is(main,'workbook')&&sheets.length===1&&sheets[0].getAttributeNS(relBase,'id')===links.get(sheet),unsafe);
    check(!sheets[0].hasAttribute('state')||sheets[0].getAttribute('state')==='visible',unsafe);
    const source=docs.get(sheet),body=partsOf(source,'sheetData');
    check(is(source,'worksheet')&&body.length===1&&body[0].parentElement===source);
    const table=docs.get(strings);
    check(!table||(is(table,'sst')&&table.children.length<=1206));
    return {body:body[0],shared:table?[...table.children].map(si=>{check(is(si,'si'));return textOf(si);}):[]};
  }
  function textOf(container){
    if(!container.children.length&&!container.textContent)return '';
    const t=container.firstElementChild;
    check(container.children.length===1&&is(t,'t')&&!t.children.length,'Use plain text cells without rich formatting.');
    const text=t.textContent;
    check(text.length<=2000&&!/_x[0-9a-f]{4}_/i.test(text),'Use plain text up to 2,000 characters per cell.');
    return text;
  }
  function readCell(cell,shared){
    const kind=cell.getAttribute('t'),item=cell.firstElementChild;
    if(!item&&!cell.textContent)return '';
    check(cell.children.length===1);
    if(kind==='inlineStr'&&is(item,'is'))return textOf(item);
    check(is(item,'v')&&!item.children.length);
    if(kind==='s'){
      check(/^(0|[1-9]\d{0,3})$/.test(item.textContent)&&Number(item.textContent)<shared.length);
      return shared[Number(item.textContent)];
    }
    check(!item.textContent,'Choose Text format for all XLSX values, including numbers. Or use CSV.');
    return '';
  }
  async function read(bytes,keys){
    const {body,shared}=workbookParts(await unpack(bytes));
    const rows=[],lines=[];
    let header,last=0;
    for(const row of body.children){
      const number=Number(row.getAttribute('r'));
      check(is(row,'row')&&Number.isInteger(number)&&number>last&&number<=10000&&row.children.length<=6);
      last=number;
      const values=[];
      for(const cell of row.children){
        const ref=cell.getAttribute('r')||'';
        check(is(cell,'c')&&/^[A-F]\d+$/.test(ref)&&ref.slice(1)===String(number));
        const index=ref.charCodeAt(0)-65;
        check(index>=values.length);
        const value=readCell(cell,shared);
        check(!/^[\s\p{Cf}\p{Cc}]*[=+\-@\uff1d\uff0b\uff0d\uff20]/u.test(value),'XLSX row '+number+' — Remove spreadsheet commands.');
        values[index]=value;
      }
      if(!values.some(v=>v.trim()))continue;
      if(!header){
        header=Array.from(values,v=>v?.trim().toLowerCase());
        check(header.includes('name')&&new Set(header).size===header.length&&header.every(k=>keys.includes(k)),
          'Use the XLSX template columns. Include name and remove duplicate or extra columns.');
      }else{
        check(values.length<=header.length,'XLSX row '+number+' — Remove values outside the header.');
        check(rows.length<200,'Import at most 200 profiles at a time.');
        rows.push(Object.fromEntries(header.map((key,index)=>[key,values[index]||''])));
        lines.push(number);
      }
    }
    check(rows.length,'Add one or more profiles after the header in your XLSX template.');
    return {rows,lines};
  }

  // Store a small fixed template without executable parts or remote links.
  function pack(parts){
    const encoder=new TextEncoder();
    const files=parts.map(([path,xml])=>[encoder.encode(path),encoder.encode(xml)]);
    const directory=files.reduce((n,[path,xml])=>n+30+path.length+xml.length,0);
    const end=directory+files.reduce((n,[path])=>n+46+path.length,0);
    const bytes=new Uint8Array(end+22),view=new DataView(bytes.buffer);
    const u16=(n,v)=>view.setUint16(n,v,true),u32=(n,v)=>view.setUint32(n,v,true);
    let local=0,central=directory;
    for(const [path,xml] of files){
      const crc=crc32(xml);
      u32(local,0x04034b50);u32(central,0x02014b50);u16(central+4,20);
      for(const n of [local+4,central+6]){
        u16(n,20);u16(n+8,0x21);u32(n+10,crc);
        u32(n+14,xml.length);u32(n+18,xml.length);u16(n+22,path.length);
      }
      u32(central+42,local);bytes.set(path,central+46);
      bytes.set(path,local+30);bytes.set(xml,local+30+path.length);
      local+=30+path.length+xml.length;
      central+=46+path.length;
    }
    u32(end,0x06054b50);u16(end+8,files.length);u16(end+10,files.length);
    u32(end+12,end-directory);u32(end+16,directory);
    return bytes;
  }
  function template(){
    const example=[
      ['name','homepage','device_type','os','browser','notes'],
      ['Project Alpha','','desktop','Windows','Chrome','#Design'],
      ['Project Beta','','phone','iOS','Safari','#Mobile']
    ];
    const data=example.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((value,j)=>
      '<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="inlineStr"><is><t>'+value+'</t></is></c>').join('')+'</row>').join('');
    return pack([
      [content,'<Types xmlns="'+typesNS+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/'+workbook+'" ContentType="'+bookType+'sheet.main+xml"/><Override PartName="/'+sheet+'" ContentType="'+bookType+'worksheet+xml"/></Types>'],
      [rels,'<Relationships xmlns="'+relNS+'"><Relationship Id="rId1" Type="'+relBase+'/officeDocument" Target="'+workbook+'"/></Relationships>'],
      [workbook,'<workbook xmlns="'+spreadsheet+'" xmlns:r="'+relBase+'"><sheets><sheet name="Profiles" sheetId="1" r:id="rId1"/></sheets></workbook>'],
      [bookRels,'<Relationships xmlns="'+relNS+'"><Relationship Id="rId1" Type="'+relBase+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
      [sheet,'<worksheet xmlns="'+spreadsheet+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="24" customWidth="1"/><col min="2" max="2" width="36" customWidth="1"/><col min="3" max="5" width="20" customWidth="1"/><col min="6" max="6" width="36" customWidth="1"/></cols><sheetData>'+data+'</sheetData></worksheet>']
    ]);
  }
  return {read,template,unpack};
})();
