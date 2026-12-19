import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
// 0.9.29：整楼生图——这楼都有图时让 AI 再加几张（避开已有的、已有的图和记录留着）；同名人设按酒馆选中的认
const src=fs.readFileSync(process.env.RT||new URL('../runtime.js',import.meta.url),'utf8');
const lines=src.split('\n');const modAt=lines.findIndex(l=>/^const __mod_model = \(\(\) => \{/.test(l));
const fnAt=n=>lines.findIndex(l=>l.startsWith(n));
const head=lines.slice(2,modAt).join('\n')+'\n'+lines.slice(fnAt('function escapeMarker('),fnAt('function createMarkerController(')).join('\n');
const G={console,structuredClone,URL,TextEncoder,TextDecoder,localStorage:{getItem(){return null},setItem(){}},document:{createElement:()=>({style:{}}),querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){},head:{appendChild(){}}},addEventListener(){},navigator:{userAgent:''}};G.globalThis=G;G.window=G;
vm.createContext(G);vm.runInContext(head+'\n;globalThis.__T={createIllustrationPlanner,parseImageMarkers};',G);
const {createIllustrationPlanner,parseImageMarkers}=G.__T;

// ── 1. 这楼已经有一张图：再加 2 张 ──
const story='小红推开门，雨水打进来。\n\n她在窗边坐下，翻开旧信。\n\n小蓝端着茶走过来。';
const oldRaw='image###sfw, 1girl, door, rain###';
const mes=story.replace('雨水打进来。','雨水打进来。\n'+oldRaw+'\n');
const msg={mes,swipe_id:0,swipes:[mes],extra:{zhikuIllustrations:[{raw:oldRaw,plan:{title:'开门'}}],zhikuImages:{}}};
const oldTok=parseImageMarkers(mes,'image###','###')[0];
msg.extra.zhikuImages[`0:${oldTok.index}:${oldRaw}`]={url:'/a.png',prompt:'x'};
const ctx={chatId:'c',chat:[msg],async saveChat(){},updateMessageBlock(){}};
let asked=null;const saved=[];
const planner=createIllustrationPlanner({getContext:()=>ctx,getData:()=>({options:{illustMode:'inline',illustMax:3}}),settings:()=>({start:'image###',end:'###'}),roster:()=>[],pickJson:JSON.parse,warn:t=>{throw new Error('warn '+t);},afterSave:(id,o)=>saved.push(o),
  async askLLM(system,user){asked=JSON.parse(user);return JSON.stringify({images:[{source:'她在窗边坐下，翻开旧信。',tags:'1girl, window, letter'},{source:'小蓝端着茶走过来。',tags:'1girl, tea'},{source:'小蓝端着茶走过来。',tags:'1girl, tea, smile'}]});}});
G.pcGuardScroll=()=>{};
await planner.after(0,null,{force:true,more:true,count:2});
assert.equal(asked.imageLimit,2,'按选的张数');
assert.ok(asked.existingImages?.images?.[0]?.includes('door'),'告诉 AI 已有的图');
assert.ok(!JSON.stringify(asked).includes(oldRaw),'正文里去掉了已有标记');
const toks=parseImageMarkers(msg.mes,'image###','###');
assert.equal(toks.length,3,'原来 1 张 + 新加 2 张');
assert.equal(toks[0].raw,oldRaw,'原来那张还在原处');
assert.equal(msg.extra.zhikuIllustrations[0].raw,oldRaw,'原来的画面方案留着');
const keys=Object.keys(msg.extra.zhikuImages);
assert.equal(keys.length,1);assert.equal(keys[0],`0:${toks[0].index}:${oldRaw}`,'原来的图记录跟着标记');
assert.deepEqual(JSON.parse(JSON.stringify(saved)),[{manual:true,tokenIndices:[1,2]}],'只生成新加的两张');

// 没开 more 时，有标记的楼照旧不动
const before=msg.mes;await planner.after(0,null,{force:true});assert.equal(msg.mes,before);

// ── 2. 标记生成：整楼只挑没出图的，都有图返回 -1 ──
assert.ok(src.includes('if(floor&&manual&&tokenIndex===null&&!Array.isArray(tokenIndices)&&all.length){'));
assert.ok(src.includes('const done = await __mod_marker.process(mesId, { manual: true, floor: true });\n    if (done === -1) pcAskMore(mesId);'));
assert.ok(src.includes("if (Number.isFinite(id)) genFor(id);"));
assert.ok(!src.includes("智库 · 最后一楼整楼生图"));

// ── 3. 同名人设：按酒馆选中的 / 锁到这张卡的 ──
const i=src.indexOf('function currentPersonaKey() {'),j=src.indexOf('\n}\n',i)+2;
const code=src.slice(i,j);
const run=(c,sel)=>vm.runInNewContext(code+';currentPersonaKey()',{ctx:()=>c,globalThis:{document:{querySelector:()=>sel?{getAttribute:()=>sel}:null}}});
const pu={personas:{'a.png':'林','b.png':'林'},persona_descriptions:{'b.png':{connections:[{type:'character',id:'card.png'}]}}};
assert.equal(run({powerUserSettings:pu,name1:'林',chatMetadata:{}},'b.png'),'user:b.png','酒馆选中的');
assert.equal(run({powerUserSettings:pu,name1:'林',chatMetadata:{},characterId:0,characters:[{avatar:'card.png'}]},null),'user:b.png','锁到这张卡的');
assert.equal(run({powerUserSettings:pu,name1:'林',chatMetadata:{persona:'a.png'}},'b.png'),'user:a.png','锁到这个聊天的最先');
assert.equal(run({powerUserSettings:{personas:{'c.png':'王'}},name1:'王',chatMetadata:{}},null),'user:c.png','不同名照旧');
console.log('floor-gen ok');

// ── 4. 🖼：都有图时弹框，选 3 张后让 AI 加 ──
{
const a=src.indexOf('const genning = new Set();'),b=src.indexOf('function onChatClick(ev) {');
const calls=[];let box;
const mk=()=>{const btns=[1,2,3,4].map(n=>({dataset:{n:String(n)},attrs:{},setAttribute(k,v){this.attrs[k]=v;},addEventListener(e,f){this.f=f;}}));const one=()=>({textContent:'',addEventListener(e,f){this.f=f;}});const close=one(),go=one();
  return box={btns,close,go,classList:{add(){}},closeModal(){calls.push('closed');},querySelectorAll:()=>btns,querySelector:q=>q==='[data-close]'?close:go};};
const chat=[{mes:'她笑了。<img>x</img>'}];
const X=vm.runInNewContext(src.slice(a,b)+';({genFor})',{SillyTavern:{getContext:()=>({chat})},__mod_marker:{settings:()=>({start:'<img>',end:'</img>'}),process:async(id,o)=>{calls.push(['process',o.floor]);return -1;}},
  parseImageMarkers:(t,s)=>t.includes(s)?[{index:t.indexOf(s)}]:[],getData:()=>({options:{illustMax:2}}),UI:{modal:html=>{calls.push(html.includes('1 张图都有了'));return mk();}},
  toastr:{info(){},error(m){calls.push(['err',m]);}},globalThis:{__zkIllustRetry(){},__zkIllustMore:async(id,n)=>calls.push(['more',id,n])}});
await X.genFor(0);
assert.equal(box.btns[1].attrs['aria-pressed'],'true','默认选设置里的张数');
box.btns[2].f();assert.equal(box.btns[2].attrs['aria-pressed'],'true');
await box.go.f();
assert.equal(box.go.textContent,'加 3 张');assert.deepEqual(JSON.parse(JSON.stringify(calls)),[['process',true],true,'closed',['more',0,3]]);
console.log('floor-gen dialog ok');
}
