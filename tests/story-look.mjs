import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
// 0.9.23：按剧情记住样子；正文标记没写 $名字$ 也认人；漫画每页人物上限、超过 6 个不丢
const file=process.env.RT||new URL('../runtime.js',import.meta.url);
const src=fs.readFileSync(file,'utf8');
const between=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i,a);return src.slice(i,j);};
const J=x=>JSON.parse(JSON.stringify(x));

// ── ② pcNameToken ──
const fnSrc=between('function imageCharacterNames(character) {','/** 解析 $…$')+between('/** 0.9.23：Character 段里没写','function resolveImageCharacters(');
const X=vm.runInNewContext(fnSrc+';({pcNameToken})',{});
const alice={name:'爱丽丝',aliases:'Alice'},bob={name:'鲍勃',aliases:''};
const roster=[{on:true,char:alice},{on:true,char:bob},{on:false,char:{name:'路人甲'}}];
assert.equal(X.pcNameToken('girl, Alice, smiling, sitting',roster),'$Alice-sfw-upperbody$, girl, smiling, sitting');
assert.equal(X.pcNameToken('爱丽丝在笑, girl, smiling',roster),'$爱丽丝-sfw-upperbody$, girl, smiling');
assert.equal(X.pcNameToken('girl, smiling',roster),'girl, smiling','没提名字不动');
assert.equal(X.pcNameToken('爱丽丝, 鲍勃',roster),'爱丽丝, 鲍勃','提到两个人不猜');
assert.equal(X.pcNameToken('$爱丽丝$, girl',roster),'$爱丽丝$, girl','已经有 $ 的不动');
assert.equal(X.pcNameToken('malice, girl',roster),'malice, girl','英文名要整词');
assert.equal(X.pcNameToken('路人甲, boy',roster),'路人甲, boy','没开的不认');
assert.ok(src.includes('parsePart(pcNameToken(value, roster), uc, center)'));

// ── ① applyStoryLook ──
const lookSrc=between('const LOOK_NORM =','let lookBusy = null;');
let data={chatLook:{c1:{'char:a':{add:[{en:'short hair',zh:'短发',k:'look'},{en:'school uniform',zh:'校服',k:'outfit'}],drop:['long hair'],note:'剪了短发，换了校服'}}},options:{}};
const L=vm.runInNewContext(lookSrc+';({applyStoryLook,storyLookText,storyLook})',{chatId:()=>'c1',getData:()=>data,commit(){}});
const ch={key:'char:a',outfitMode:'story'};
assert.equal(L.applyStoryLook(ch,'1girl, long hair, blue eyes'),'1girl, blue eyes, short hair, school uniform');
assert.equal(L.applyStoryLook(ch,'1girl, long hair',{nude:true}),'1girl, short hair','裸的不加衣服');
assert.equal(L.applyStoryLook({...ch,outfitMode:'fixed'},'1girl, long hair'),'1girl, short hair','衣服固定不换衣服');
assert.equal(L.applyStoryLook({key:'char:b'},'1girl, long hair'),'1girl, long hair','没记的不动');
assert.equal(L.storyLookText(ch),'剪了短发，换了校服');
assert.ok(src.includes("return applyStoryLook(c, parts.filter(Boolean).join(', '), { nude });"),'fixedTags 接上了');

// ── ① updateStoryLook / autoStoryLook ──
const upSrc=between('const LOOK_NORM =','\n// ───────────── 提示词 ─────────────');
data={chatLook:{},chatLookAt:{},options:{storyLookAuto:true}};
const chat=Array.from({length:10},(_,i)=>({name:i%2?'爱丽丝':'我',mes:'第'+i+'楼'}));
let asked=null,reply=JSON.stringify({characters:[{name:'爱丽丝',add:[{en:'short_hair',zh:'短发',k:'look'},{en:'红色',zh:'x'}],drop:['long hair','not in base'],note:'剪了短发'}]});
const U=vm.runInNewContext(upSrc+';({updateStoryLook,autoStoryLook})',{chatId:()=>'c1',getData:()=>data,commit(){},ctx:()=>({chat}),
  currentCast:()=>[{key:'char:a',on:true,group:'char',char:{name:'爱丽丝',appearance:[],outfitMode:'story'}},{key:'user:x',on:true,group:'user',char:{name:'我'}}],
  lookTags:()=>'1girl, long hair, blue eyes',tagText:()=>'',currentOutfit:()=>null,namesOf:c=>[c.name],imageStoryText:t=>t,
  T:{askLLM:async(s,u,o)=>{asked={s,u,o};return reply;},pickJson:t=>JSON.parse(t),hasChinese:t=>/[一-鿿]/.test(t)},globalThis:{__zkLog(){}}});
// 第一次：只记起点，不调 AI
await U.autoStoryLook();assert.equal(asked,null);assert.equal(data.chatLookAt.c1,10);
chat.push({name:'爱丽丝',mes:'a'},{name:'我',mes:'b'},{name:'爱丽丝',mes:'c'},{name:'我',mes:'d'});
await U.autoStoryLook();assert.equal(asked,null,'不到 5 楼不记');
chat.push({name:'爱丽丝',mes:'她去剪了短发'});
await U.autoStoryLook();assert.ok(asked,'满 5 楼记一次');assert.equal(asked.o.fn,'look');assert.ok(asked.u.includes('她去剪了短发'));assert.ok(!asked.u.includes('- 我'),'只管 char');
assert.deepEqual(J(data.chatLook.c1['char:a']),{add:[{en:'short hair',zh:'短发',k:'look'}],drop:['long hair'],note:'剪了短发',at:15});
assert.equal(data.chatLookAt.c1,15);
// 没变化：删掉记录
reply=JSON.stringify({characters:[{name:'爱丽丝',add:[],drop:[]}]});await U.updateStoryLook();assert.equal(data.chatLook.c1['char:a'],undefined);
reply='{"x":1}';await assert.rejects(U.updateStoryLook(),/没按格式/);

// ── ③ 漫画：超过 6 个人不丢；人物上限写进要求 ──
const comicSrc=between('function pcComicClean(v) {','/** 按每格描述里的');
const Cm=vm.runInNewContext(comicSrc+';({parseComicPage})',{panelBoxes:()=>[]});
const page='@page\nrating:general, comic page, 7 panels\n'+Array.from({length:7},(_,i)=>`@panel P${i+1}\ntop, scene${i}\n@character C1\ngirl, person${i}`).join('\n');
const r=Cm.parseComicPage(page);assert.ok(r.ok,r.reason);assert.equal(r.chars.length,6);assert.ok(r.visual.includes('person6'),'第 7 个写进画面描述');
assert.ok(src.includes('人物：照剧情来，这一页剧情里在场、看得见的人都画进去'),'改编要求里写了人物照剧情来');
assert.ok(!src.includes('comicMaxChars'),'不再有人物上限设置');
assert.ok(src.includes("'自动记样子没成'"),'自动记失败有提示');
console.log('story-look ok');
