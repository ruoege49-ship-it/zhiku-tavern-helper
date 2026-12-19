import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const s=fs.readFileSync(new URL('../runtime.js',import.meta.url),'utf8');
const cut=(a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i,a);return s.slice(i,j)};
const i=s.indexOf('const __mod_model ='),j=s.indexOf('// ───── store.js',i);
const M=vm.runInNewContext(s.slice(i,j)+'\n__mod_model',{structuredClone});
const data=M.emptyData();
const entries=['blur','watermark'].map(neg=>M.createFromString(data,{text:'artist:rain',neg}));
const target=M.emptyData();
let pack;
const ctx={M, TextEncoder, getData:()=>target, commit(){},render(){}, toastr:{info(){},success(){},error:assert.fail},
 ui:{batch:{state:{jobs:entries.map(ref=>({ref,image:'data:image/png;base64,AA=='}))}}},
 batchLayout:()=>({rows:[],cols:[],cell:new Map()}),batchRowName:()=> 'rain',batchColName:()=> 'test',
 batchRowKey:j=>j.ref.id,dataUrlBytes:()=>new Uint8Array(),makeZip:files=>files,
 saveBlob:files=>{pack=JSON.parse(new TextDecoder().decode(files.find(f=>f.name.endsWith('.json')).data))},
 E:{saveImageTo:async ref=>{const item=M.resolveTicket(target,ref).item;item.images.push({id:'img'});return 'img'},
 composeStudio:({pos,neg})=>({positive:pos,negative:neg})}};
const api=vm.runInNewContext(cut('async function batchExport(d)', 'function batchBanWarn(')+cut('function buildChatPrompt(', 'function namesOf(')+';({batchExport,importPacks,buildChatPrompt})',ctx);
await api.batchExport(data);
assert.deepEqual(pack.items.map(i=>i.neg),['blur','watermark']);
const file={text:async()=>JSON.stringify(pack)};
await api.importPacks([file,file]);
assert.equal(Object.keys(target.groups).length,2);
target.options.chatNegative='common';
target.options.chatNoSplit=true;
target.options.frameKeep=true;
for(const g of Object.values(target.groups)){
 assert.equal(g.images.length,1);
 target.active={type:'group',id:g.id};
 const sent=api.buildChatPrompt('no humans, beach',[],{nsfw:false});
 assert.equal(sent.negative,g.neg+', common');
 assert(!sent.positive.includes(g.neg));
}
assert.equal(M.createFromString(target,{text:'artist:rain'}).type,'artist');
