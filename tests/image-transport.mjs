// Copyright if love. SPDX-License-Identifier: LicenseRef-NoClaude-Noncommercial-1.0
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createNaiGate} from '../src/nai-gate.js';
const src=fs.readFileSync(new URL('../runtime.js',import.meta.url),'utf8');
const part=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i,a);return src.slice(i,j)};
const imageTransport=vm.runInNewContext(part('function imageTransport(', 'const http = imageTransport(')+';imageTransport',{Date,AbortController,setTimeout,clearTimeout});
for(const stage of ['headers','body','stop']){
 let calls=0,signal;
 const forever=new Promise(()=>{});
 const http=imageTransport(async (url,init)=>{
    if(++calls>1)return new Response('next');
    signal=init.signal;
    if(stage==='body')return {arrayBuffer:()=>forever};
    if(stage==='stop')queueMicrotask(http.stop);
    return forever;
 },30);
 const queue=createNaiGate({gap:0});
 const first=queue.run(async()=>(await http('first')).arrayBuffer());
 const next=queue.run(async()=>(await http('second')).text());
 await assert.rejects(first,stage==='stop'?/停止/:/超时/);
 assert(signal.aborted);
 assert.equal(await next,'next');
 assert.equal(calls,2);
}
const groups={a:{refs:[{path:'first'}]},b:{refs:[{path:'second'}]}};
const ctx={getData:()=>({charRefGroups:groups}),N:{charRefSupported:()=>true},crypto:{randomUUID:()=> 'mock'},urlToDataUrl:async path=>'data:image/png;base64,'+path};
const refs=vm.runInNewContext(part('function studioCastRefs(picks)', 'return { studioCastPrompt')+part('async function charRefs(groupIds)', 'const CHIBI_WORD')+';({studioCastRefs,charRefs})',ctx);
const ids=refs.studioCastRefs(['a','b','a'].map(charRef=>({char:{charRef}})));
assert.deepEqual(Array.from(await refs.charRefs(ids),r=>r.data),['/first','/second']);
console.log('PASS timeout, abort, next job and multiple reference groups');
