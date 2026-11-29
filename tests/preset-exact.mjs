import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
// 0.9.22：套酒馆预设时照酒馆的发法：深度注入、上下文一条 user、宏指向这次内容、新聊天提示、合并系统消息
const file=process.env.RT||new URL('../runtime.js',import.meta.url);
const rt=fs.readFileSync(file,'utf8');
const a=rt.indexOf('function fnSystem(fn, sys)'),b=rt.indexOf('/** 这个功能用哪个 AI');assert(a>0&&b>a);
const preset={new_chat_prompt:'[Start a new Chat]',squash_system_messages:false,prompts:[
 {identifier:'main',role:'system',content:'IDE boot {{char}}'},
 {identifier:'chatHistory',marker:true},
 {identifier:'jb',role:'user',content:'<input>{{lastUserMessage}}</input>'},
 {identifier:'d0a',role:'system',content:'depth0 sys',injection_position:1,injection_depth:0},
 {identifier:'d0b',role:'assistant',content:'prefill',injection_position:1,injection_depth:0,injection_order:50},
 {identifier:'d1',role:'system',content:'depth1',injection_position:1,injection_depth:1},
 {identifier:'off',role:'system',content:'OFF',injection_position:1,injection_depth:0},
],prompt_order:[{character_id:100001,order:[{identifier:'main',enabled:true},{identifier:'chatHistory',enabled:true},{identifier:'jb',enabled:true},{identifier:'d0a',enabled:true},{identifier:'d0b',enabled:true},{identifier:'d1',enabled:true},{identifier:'off',enabled:false}]}]};
const cfg={active:'tavern:',fn:{},markOn:{},list:{}};
const ctx={chatCompletionSettings:preset,substituteParams:s=>s.replace(/\{\{char\}\}/g,'Alice').replace(/\{\{lastUserMessage\}\}/g,'CHAT-LAST')};
const X=vm.runInNewContext(rt.slice(a,b)+'\n({aiMessages,stToEntries})',{SillyTavern:{getContext:()=>ctx},aiCfg:()=>cfg,splitFormat:s=>[s,''],aiSeen:{},fetch:()=>{throw 0},getRequestHeaders:()=>({}),console});
let m=await X.aiMessages('translate','把中文翻成英文标签','红色头发');
const sh=[...m].map(x=>x.role+':'+(typeof x.content==='string'?x.content:'[parts]'));
assert.deepEqual(JSON.parse(JSON.stringify(sh)),[
 'system:IDE boot Alice',
 'system:[Start a new Chat]',
 'system:depth1',
 'user:把中文翻成英文标签\n\n红色头发',
 'assistant:prefill', // order 50 比 100 靠前，和酒馆一样
 'system:depth0 sys',
 'user:<input>把中文翻成英文标签\n\n红色头发</input>',
],JSON.stringify(sh,null,1));
// 合并系统消息
preset.squash_system_messages=true;
m=await X.aiMessages('translate','T','B');
assert.equal(m[0].content,'IDE boot Alice');assert.equal(m[1].content,'[Start a new Chat]');assert.equal(m[2].content,'depth1');
// 图片内容：文字合进第一段，图片留着
preset.squash_system_messages=false;
m=await X.aiMessages('vision','看图',[{type:'text',text:'这张'},{type:'image_url',image_url:{url:'data:x'}}]);
const u=m.find(x=>Array.isArray(x.content));assert.equal(u.content[0].text,'看图\n\n这张');assert.equal(u.content[1].type,'image_url');
// 不套预设、智库自建预设照旧
cfg.active='plain';m=await X.aiMessages('translate','T','B');assert.deepEqual([...m].map(x=>x.role),['system','user']);
cfg.active='own';cfg.list.own={ents:[{id:'x',r:'system',on:true,t:'own'},{id:'ctx',ctx:true,on:true,r:'user'}]};
m=await X.aiMessages('translate','T','B');assert.deepEqual([...m].map(x=>x.role+':'+x.content),['system:own','system:T','user:B']);
console.log('preset-exact ok');
