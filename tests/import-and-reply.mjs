// Copyright if love. SPDX-License-Identifier: LicenseRef-NoClaude-Noncommercial-1.0
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const rt=fs.readFileSync(new URL('../runtime.js',import.meta.url),'utf8');
const part=(a,b)=>{const i=rt.indexOf(a),j=rt.indexOf(b,i);assert(i>=0&&j>i,a);return rt.slice(i,j)};
const M=vm.runInNewContext(part('const __mod_model =','// ───── store.js')+';__mod_model',{structuredClone});
let d=M.emptyData(),saved;
const presets=Object.fromEntries(Array.from({length:125},(_,i)=>[String(i+1),{fixedPrompt:i%2?'artist:rain':'watercolor',fixedPrompt_end:i%3?'best quality':'artist:cloud',negativePrompt:'blur'+i}]));
presets.none={fixedPrompt:'',negativePrompt:'bad'};
presets.solo={fixedPrompt:'artist:rain'};
presets.end={fixedPrompt_end:'artist:sky'};
const old=M.createFromString(d,{text:'artist:rain, artist:cloud',name:'4',note:'从固定提示词预设导入'});
presets['4'].fixedPrompt='artist:rain, artist:cloud, watercolor';
presets['4'].fixedPrompt_end='best quality';
d.active=old;d.groups[old.id].images.push({id:'cover'});
const custom=M.createFromString(d,{text:'artist:other, charcoal',name:'2',forceGroup:true});
const run=vm.runInNewContext(part('function importArtistsFromPresets()', '/** 打包给 AI 看')+';importArtistsFromPresets',{M,zSettings:()=>({yushe:presets}),getData:()=>d,commit(){saved=JSON.stringify(d)}});
assert.deepEqual({...run()},{added:126,restored:1,kept:0,empty:1});
d=M.normalizeData(JSON.parse(saved));
assert.equal(Object.keys(d.groups).length,128);
assert.equal(d.active.id,old.id);assert.equal(d.groups[old.id].images[0].id,'cover');
assert.equal(M.ticketNeg(d,old),'blur3');
assert.equal(M.ticketString(d,old),'artist:rain, artist:cloud, watercolor, best quality');
assert.equal(M.ticketString(d,custom),'artist:other, charcoal');
assert.deepEqual({...run()},{added:0,restored:0,kept:127,empty:1});
const refs=vm.runInNewContext(part('    const refsNow = () => {','    const listHtml = refs =>')+';refsNow()',{M,d,query:'',sheetFilter:'groups'});
assert.equal(refs.length,128);
const context={chatId:'a',chat:[{mes:'...'}]};
let stream=null;
const create=vm.runInNewContext(part('function createReplyGuard(', '    let pcHost;')+';createReplyGuard');
const guard=create(()=>context,()=>stream);
let jobs=[],calls=0;
const handler=vm.runInNewContext(part('    const onCharMsg = (id, source) => {','    for (const [ev, fn]')+';onCharMsg',{
 replyGuard:guard,setTimeout:f=>jobs.push(f),onRendered(){},comic:{render(){},process(){calls++}},addMesButtons(){},
 getData:()=>({options:{illustMode:'after'}}),__mod_marker:{process(){calls++}},illustAfter:async()=>{calls++},__mod_chars:{autoStoryLook(){calls++}},console
});
function flush(){for(const f of jobs)f();jobs=[]}
for(const t of ['...','…','502 Bad Gateway','HTTP 503 Service Unavailable','503','Bad Gateway','<html><head><title>502 Bad Gateway</title>', '{"error":{"code":503}}','']){context.chat[0].mes=t;handler(0)}
stream={messageId:0,isStopped:true};context.chat[0].mes='半截回复';handler(0);flush();assert.equal(calls,0);
stream=null;
for(let i=0;i<40;i++){context.chat[0]={mes:'第一次完整回复'};handler(0);flush()}
assert.equal(calls,4);
context.chat[0].swipe_id=1;handler(0);flush();assert.equal(calls,8);
context.chat[0].mes='新的回复';handler(0);context.chatId='b';flush();assert.equal(calls,8);
handler(0);flush();assert.equal(calls,12);
for (const flags of [{name:'私人信息'},{extra:{model:'私人信息'}},{extra:{xiaobai_private_messages:[]}}, {extra:{xiaobai_private_messages:null,xb_summary_hidden:true}}]){
 context.chat[0]={mes:'hidden payload',...flags};handler(0);flush();assert.equal(calls,12);
}
context.chat[0]={mes:'command payload'};handler(0,'command');flush();assert.equal(calls,12);
handler(0);context.chat[0].extra={xiaobai_private_messages:true};flush();assert.equal(calls,12);
guard.stop();handler(0);flush();assert.equal(calls,12);
console.log('PASS preset recovery, reload, picker and reply events');


const after=part('    async function after(', '        if (!current()) {');
for (const status of [502,503]) {
    let attempts=0;
    const ctx={chatId:'room',chat:[{mes:'一段正常的正文'}]};
    const fire=vm.runInNewContext('(()=>{const seen=new WeakMap(),stopped=false;'+after+'}return after})()',{
        getContext:()=>ctx,settings:()=>({start:'image###',end:'###'}),getData:()=>({options:{illustMode:'after'}}),
        parseImageMarkers:()=>[],imageStoryText:t=>t,chatKey:c=>c.chatId,request:()=>({user:'{"imageLimit":1}',system:'s'}),
        onRequest(){},pickJson:JSON.parse,askLLM:async()=>{attempts++;throw Error(String(status))},pcIllustFail(){},warn(){}
    });
    for(let i=0;i<10;i++)await fire(0);
    assert.equal(attempts,1);
    await fire(0,null,{force:true});assert.equal(attempts,2);
    ctx.chat[0].mes='新的正文';await fire(0);assert.equal(attempts,3);
}
