import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync(new URL('../runtime.js',import.meta.url),'utf8');
function part(a,b){const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i);return src.slice(i,j);}
const calls=[],config={naiMode:'key',naiKey:'',novelai_seed:'0'};
let foreign=0, saves=0;
const env={__shim:{extension_settings:{piaoce_nai:config},saveSettingsDebounced(){saves++}},setTimeout,clearTimeout,TextDecoder,TextEncoder,Uint8Array,fetch(){foreign++;throw Error('fallback')}};
const N=vm.runInNewContext(part('const __mod_nai =','const __mod_engine =')+'\n__mod_nai',env);
const E=vm.runInNewContext(part('const __mod_engine =','// ───── translate.js')+'\n__mod_engine',{__mod_nai:N,__mod_model:{},__mod_store:{getData:()=>({options:{}}),urlToDataUrl:assert.fail}});
const set=vm.runInNewContext('((scope,v)=>{const el={dataset:{scope,v}};switch(1){case 1:'+part("case 'image-channel': {","case 'illmode':").split("case 'image-channel':")[1]+'}})',{N,ui:{setOpen:{}},render(){}});
const generatePage=vm.runInNewContext('('+part('generatePage: async (req, o = {})',', naiSize: () =>').slice('generatePage: '.length)+')',{N,pcComicRefs:assert.fail});
try{
 set('chat','baibai');set('studio','comfy');
 assert.equal(N.chatBackend(JSON.parse(JSON.stringify(config))),'baibai');assert.equal(config.studioBackend,'comfy');assert(saves>=2);
 const task={backend:N.chatBackend(),positive:'cafe',negative:'blur',chars:[{name:'A',prompt:'red hair'},{name:'B',prompt:'hat'}]};
 await assert.rejects(E.generateFull(task),/未检测/);
 const status={backend:'nai',configured:false,reason:'未连接',supportsCharacters:true};
 const result={seed:123,charactersApplied:true,dataUrl:'data:image/png;base64,iVBORw0KGgo='};
 const api=env.STBaiBaiImage={apiVersion:2,getBackendStatus:()=>status,async generate(req){calls.push(req);return result}};
 await assert.rejects(E.generateFull(task),/版本/);api.apiVersion=1;
 await assert.rejects(E.generateFull(task),/未连接/);status.configured=true;
 await assert.rejects(E.generateFull({...task,i2i:{image:'a'}}),/垫图/);assert.equal(calls.length,0);
 assert.equal(await E.generateFull(task),result.dataUrl);
 assert.deepEqual(JSON.parse(JSON.stringify(calls[0])),{prompt:'cafe',save:false,size:'portrait',characters:[{name:'A',tag:'red hair'},{name:'B',tag:'hat'}]});
 assert.equal(E.runtime.lastSent.seed,123);
 config.novelai_seed=24;
 const page=await generatePage({...task,width:1216,height:832},{backend:'baibai'});
 assert.equal(calls[1].size,'landscape');assert.equal(calls[1].seed,24);assert.equal(page.image,result.dataUrl);
 status.backend='comfyui';status.supportsCharacters=false;
 await assert.rejects(E.generateFull(task),/不支持分角色/);assert.equal(calls.length,2);
 await E.generateFull({...task,chars:task.chars.slice(0,1)});
 assert.equal(calls[2].prompt,'cafe, red hair');assert.equal(calls[2].negative,'blur');
 result.dataUrl='';await assert.rejects(E.generateFull({...task,chars:[]}),/有效图片/);
 api.generate=async()=>{throw Error('停止')};await assert.rejects(E.generateFull({...task,chars:[]}),/停止/);
 assert.equal(foreign,0);assert.equal(E.runtime.busy,0);
 set('chat','comfy');assert.equal(N.chatBackend(),'comfy');set('chat','nai');assert.equal(N.chatBackend(),'nai');
 console.log('PASS 柏宝绘 v1: channel settings, requests, comic, missing plugin, unsupported inputs, no fallback');
}finally{N.stopQueue()}
