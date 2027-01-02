"""Run the bundled backup path on two isolated Chromium origins, with a tiny volume threshold."""
from pathlib import Path
from playwright.sync_api import sync_playwright

src=Path(__file__).resolve().parents[1].joinpath('runtime.js').read_text('utf8')
src=src.replace('export function createRuntime()', 'function createRuntime()').replace('const pcVolumeLimit = 192 * 1024 * 1024;', 'const pcVolumeLimit = 150;')
src=src.replace('function pcImageRefs(d) {','window.back={pcLocal,exportData,pcImportBackup,pcUnzip,pcIdbAll:(...args)=>pcIdbAll(...args)};function pcImageRefs(d) {')
src=src.replace('function saveBlob(blob, name) {','function saveBlob(blob, name) {window.files.push(blob);return;')
src=src.replace('const box = modal(`<p class="pc-confirm">','return resolve(true);const box = modal(`<p class="pc-confirm">')
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',timeout=60000)
 def initialize(p):
  p.set_default_timeout(60000)
  p.route('**/*',lambda r:r.fulfill(status=200,content_type='text/html',body='<body></body>'))
  p.goto('http://localhost/',timeout=60000)
  p.evaluate("""async()=>{
  window.showDirectoryPicker=undefined;window.files=[];window.errors=[];
  window.cfg={extensionSettings:{},chat:[],characters:[],getCurrentChatId:()=>'test',getRequestHeaders:()=>({}),saveSettingsDebounced(){}};
  window.SillyTavern={getContext:()=>cfg};window.toastr={error:e=>errors.push(e),warning:console.warn,info:console.log,success:console.log};
  """+src+"""
  window.r=createRuntime();
  }""")
 a=b.new_page();initialize(a)
 ids=a.evaluate("""async()=>{const ids=[];for(let n=0;n<5;n++)ids.push(await back.pcLocal.put('data:image/png;base64,'+btoa(String(n).repeat(70))));await back.exportData('full');return ids}""")
 assert not a.evaluate('errors'),a.evaluate('errors')
 assert a.evaluate('files.length')==4,a.evaluate('files.length')
 blobs=a.evaluate("""()=>Promise.all(files.map(async f=>btoa(String.fromCharCode(...new Uint8Array(await f.arrayBuffer())))))""")
 t=b.new_page();initialize(t)
 for blob in blobs+blobs[:1]:
  assert t.evaluate("""s=>back.pcImportBackup(new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))]))""",blob)
 initialize(t)
 assert t.evaluate("""ids=>Promise.all(ids.map(async id=>(await back.pcIdbAll('readonly',st=>st.get(id))).text()))""",ids)==[str(n)*70 for n in range(5)]
 assert t.evaluate("back.pcIdbAll('readonly',s=>s.count())")==5
 a.evaluate("""async()=>{files.length=0;back.pcLocal.transaction=()=>Promise.reject(Error('IDB unavailable'));await back.exportData('full')}""")
 assert a.evaluate('files.length===0 && errors.length>0')
 assert t.evaluate('''async s=>{
 const raw=Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 const start=new TextDecoder().decode(raw).indexOf('piaoce');raw[start]^=1;
 try{await back.pcImportBackup(new Blob([raw]));return false}catch(e){return e.message.includes('损坏')}
 }''',blobs[0])
 # Force a real ZIP64 central directory and ZIP64 per-entry offsets.
 import io, zipfile, json
 from unittest.mock import patch
 def manifest(key):
  return json.dumps(dict(app='piaoce',kind='local-volume',part=1,local=[dict(id=key,file='local/a.png',type='image/png')])).encode()
 z64=io.BytesIO()
 with patch.object(zipfile,'ZIP64_LIMIT',1),zipfile.ZipFile(z64,'w',compression=zipfile.ZIP_DEFLATED) as z:
  z.writestr('data.json',manifest('idb:wide'))
  z.writestr('local/a.png',b'zip64')
 assert t.evaluate("data=>back.pcImportBackup(new Blob([Uint8Array.from(data)]))",list(z64.getvalue()))
 assert t.evaluate("back.pcIdbAll('readonly',s=>s.get('idb:wide')).then(b=>b.text())")=='zip64'
 # Sparse legacy ZIP32: wrap twice. Only data.json and the final image are referenced.
 import struct,zlib
 chunks=[];entries=[];pos=0
 for name,data in [('data.json',manifest('idb:wrapped')),('pad1',2**32-50),('pad2',2**32-50),('local/a.png',b'past8GiB')]:
  name=name.encode()
  length=data if isinstance(data,int) else len(data)
  content=b'' if isinstance(data,int) else data
  crc=zlib.crc32(content)
  common=struct.pack('<5H3I2H',20,2048,0,0,0,crc,length,length,len(name),0)
  header=b'PK\x03\x04'+common+name
  chunks.append([pos,list(header+content)])
  entries.append(b'PK\x01\x02'+struct.pack('<H',20)+common+struct.pack('<3H2I',0,0,0,0,pos%2**32)+name)
  pos+=len(header)+length
 directory=b''.join(entries)
 tail=directory+struct.pack('<I4H2IH',0x06054b50,0,0,4,4,len(directory),pos%2**32,0)
 chunks.append([pos,list(tail)])
 assert pos>2**33
 assert t.evaluate("""async ([size,chunks])=>{
    const file={size,slice(a,b){
      if(b-a>65557)throw Error('unexpected large read');
      const bytes=new Uint8Array(b-a);
      for(const [pos,block] of chunks){
        const start=Math.max(pos,a),end=Math.min(b,pos+block.length);
        if(end>start)bytes.set(block.slice(start-pos,end-pos),start-a);
      }
      return new Blob([bytes]);
    }};
    return back.pcImportBackup(file)
 }""",[pos+len(tail),chunks])
 assert t.evaluate("back.pcIdbAll('readonly',s=>s.get('idb:wrapped')).then(b=>b.text())")=='past8GiB'
 print('PASS: ZIP64 and simulated legacy offsets past 8 GiB -> IndexedDB')
 # Use the production threshold with the isolated browser's temporary filesystem.
 import sys
 if '--large' in sys.argv:
  src=src.replace('const pcVolumeLimit = 150;', 'const pcVolumeLimit = 192 * 1024 * 1024;')
  x=b.new_page();initialize(x)
  result=x.evaluate('''async()=>{
   const root=await navigator.storage.getDirectory();
   window.showDirectoryPicker=async()=>root;
   for(let i=0;i<4;i++){
    const buf=new Uint8Array(49*1024*1024);buf[0]=i;
    const blob=new Blob([buf],{type:'image/png'});
    await back.pcIdbAll('readwrite',s=>s.put(blob,'idb:large'+i));
   }
   await back.exportData('full');
   const parts=[];
   for await(const h of root.values()){
    const file=await h.getFile();
    const zip=await back.pcUnzip(new Uint8Array(await file.arrayBuffer()));
    const meta=JSON.parse(new TextDecoder().decode(await zip.get('data.json')()));
    parts.push([meta.local.length,meta.volume||0]);
   }
   return [parts.sort(),errors]
  }''')
  assert result==[[[0,2],[1,0],[3,0]],[]],result
  print('PASS: 196 MiB -> 2 local archives + main, browser filesystem')
 b.close()
 print('PASS: 3 image ZIPs + main, duplicate restore, reopen, IDB errors')
