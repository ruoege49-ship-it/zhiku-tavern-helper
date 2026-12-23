import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parseImageMarkers, shiftImageRecords } from '../src/marker-generation.js';
import { imageStoryText, imageInsertionPoint } from '../src/image-characters.js';
const rt=fs.readFileSync('runtime.js','utf8');
function part(a,b){const i=rt.indexOf(a),j=rt.indexOf(b,i);assert(i>=0&&j>i,a);return rt.slice(i,j)}
const M=vm.runInNewContext(part('const __mod_model =','// ───── store.js')+'\n__mod_model',{structuredClone});
const data=M.emptyData(), story='街边摊主递来一把雨伞。';
const ctx={name1:'阿青',chatId:'one',characterId:0,characters:[{name:'林川',avatar:'a',data:{scenario:'南宋',extensions:{world:'杭州'},character_book:{entries:[{comment:'背景',content:'宋代临安'},{comment:'时代',content:'失效',enabled:false}]}}}],
 powerUserSettings:{personas:{p:'阿青'},persona_descriptions:{p:{description:'黑发'}}},chatMetadata:{world_info:'杭州'},
 loadWorldInfo:async()=>({entries:{a:{comment:'服饰',content:'宋制衣冠'},b:{comment:'时代',content:'失效',disable:true}}}),
 chat:[{mes:story}],saveChat:async()=>{},setExtensionPrompt:(k,t)=>ctx.injection=t};
const box={pcGuardScroll(){},parseImageMarkers,shiftImageRecords,imageStoryText,imageInsertionPoint,__mod_store:{getData:()=>data,commit(){}},__mod_model:M,__mod_nai:{settings:()=>({})},__mod_engine:{composeStudio:({pos,neg})=>({positive:pos,negative:neg})},__mod_translate:{},SillyTavern:{getContext:()=>ctx},structuredClone,console};
const {C,planner,compile,marker}=vm.runInNewContext(part('async function illustrationWorld(', 'function renderIllustrationEditor(')+part('function imageCharacterNames(', 'function imageStoryText(')+part('const __mod_chars =','// Marker-triggered generation')+'\n({C:__mod_chars,planner:createIllustrationPlanner,compile:compileIllustrationPlan,marker:illustrationMarkerText})',box);
data.characters['char:a']={key:'char:a',kind:'char',name:'林川',appearance:[{en:'brown eyes'}],outfits:[]};
assert(!C.currentCast().find(r=>r.group==='user').on);
Object.assign(data.options,{illustWorld:true,illustMode:'after',illustSceneChars:100,illustPersona:true});
let request;
const plan={source:story,scene:'market, '+Array.from({length:70},(_,i)=>'object '+i).join(', '),rating:'nsfw',characters:[{name:'{{user}}',registered:false,appearance:'black hair'},{name:'林川',registered:false}]};
const p=planner({getContext:()=>ctx,getData:()=>data,settings:()=>({start:'image###',end:'###'}),roster:C.currentCast,pickJson:JSON.parse,warn:m=>{throw Error(m)},askLLM:async(s,u)=>{request=JSON.parse(u);return JSON.stringify({images:[plan]})}});
await p.after(0);
assert.deepEqual(request.world.excerpts,['宋代临安','宋制衣冠']);
assert.equal(request.candidates.find(r=>r.role==='user').persona,'黑发');
assert.match(request.sceneBudget,/100/);
const prompt=ctx.chat[0].mes.split('image###')[1].split('###')[0];
assert(prompt.split(';')[0].slice('Scene Composition: '.length).length<=100);
assert.match(prompt,/\$阿青-nsfw-upperbody\$/);
const built=C.markerPrompt(prompt);
assert.match(built.positive,/^nsfw,/);assert.equal(built.chars.length,2);
assert.match(built.chars[0].prompt,/black hair/);assert.match(built.chars[1].prompt,/brown eyes/);
data.characters['user:p']={key:'user:p',kind:'user',name:'阿青',appearance:[{en:'silver hair'}],outfits:[]};
for(const name of ['玩家','user','<user>','{{user}}','阿青']){
 const shot=compile({...plan,rating:'sfw',characters:[{name,registered:false}]},C.currentCast(),story);
 assert.match(C.markerPrompt(marker(shot)).chars[0].prompt,/silver hair/);
}
for(const count of [2,6]){
 const characters=Array.from({length:count},(_,i)=>({name:'guest'+i,pose:'standing',gender:'boy'}));
 characters.push({role:'user',pose:'reading',gender:'girl'});
 const shot=compile({...plan,rating:'sfw',characters},C.currentCast(),story);
 const request=C.markerPrompt(marker(shot));
 assert.equal(request.chars.length,count+1);
 assert.equal(request.chars.slice(0,6).filter(c=>c.prompt.includes('silver hair')).length,1);
}
data.options.illustPlayer=false;
assert(C.currentCast().find(r=>r.group==='user').on);
assert(!C.currentCast(true).find(r=>r.group==='user').on);
for(const name of ['玩家','user','<user>','{{user}}','阿青']){
 const old=C.markerPrompt('Scene Composition: market, 2girls; Character 1 Prompt: $'+name+'-sfw-upperbody$, reading; Character 2 Prompt: $林川-sfw-upperbody$, standing');
 assert.equal(old.chars.length,1);assert.doesNotMatch(old.positive,/2girls|silver hair/);
}
assert.equal(compile(plan,C.currentCast(true),story).picks.length,1);
data.options.illustMode='inline';await p.sync();assert.match(ctx.injection,/玩家禁止入镜/);assert.doesNotMatch(ctx.injection,/silver hair/);
data.options.illustPlayer=true;
assert.equal(compile({...plan,characters:[{name:'林川'}]},C.currentCast(true),story).picks.length,1);
C.setCastOn('user:p',false);
assert.equal(compile(plan,C.currentCast(),story).picks.length,1);
data.options.illustMode='inline';await p.sync();assert.match(ctx.injection,/宋制衣冠/);
data.options.illustWorld=false;await p.sync();assert(!ctx.injection.includes('宋制衣冠'));
data.options.illustWorld=true;let resume;ctx.loadWorldInfo=()=>new Promise(r=>resume=r);
const pending=p.sync();ctx.chatId='other';resume({entries:{}});await pending;assert.equal(ctx.injection,'');
console.log('PASS illustration context, persona, rating, scene budget and chat changes');

ctx.chatId='private-test';
let calls=0,saves=0;
ctx.saveChat=async()=>{saves++};
Object.assign(data.options,{illustMode:'after',illustWorld:false});
const guarded=planner({getContext:()=>ctx,getData:()=>data,settings:()=>({start:'image###',end:'###'}),roster:C.currentCast,pickJson:JSON.parse,warn(){},askLLM:async()=>{calls++;ctx.chat[0].extra={xiaobai_private_messages:[]};return JSON.stringify({images:[plan]})}});
for(const flags of [{name:'私人信息'},{extra:{model:'私人信息'}},{extra:{xiaobai_private_messages:false,xb_summary_hidden:true}},{is_system:true}]){
 ctx.chat=[{mes:story,...flags}];const prior=JSON.stringify(ctx.chat);
 await guarded.after(0);await guarded.after(0,null,{force:true});
 assert.equal(JSON.stringify(ctx.chat),prior);
}
assert.equal(calls,0);
ctx.chat=[{mes:story}];
await guarded.after(0);
assert.equal(calls,1);assert.equal(saves,0);assert.equal(ctx.chat[0].mes,story);assert(!ctx.chat[0].extra.zhikuIllustrations);
