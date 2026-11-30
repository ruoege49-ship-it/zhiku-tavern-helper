import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
// 0.9.26：插图失败记在消息上，楼层重新渲染后重试按钮还在；有图了就拿掉
const src=fs.readFileSync(process.env.RT||new URL('../runtime.js',import.meta.url),'utf8');
const between=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i,a);return src.slice(i,j);};
const code=between('/** 0.9.26：楼里放「插图没生成 · 重试」','/** 看起来是英文的 danbooru 角色标签');
const mkEl=()=>{const el={children:[],style:{},listeners:{},addEventListener(t,f){this.listeners[t]=f;},remove(){el.removed=true;}};return el;};
const mkMes=id=>{const m={id,chip:null,getAttribute:()=>String(id),querySelector(sel){if(sel==='.mes_text')return{after:b=>{m.chip=b;b.remove=()=>{m.chip=null;};}};if(sel==='.pc-illust-retry')return m.chip;return null;}};return m;};
const mes=[mkMes(0),mkMes(1),mkMes(2)];
const chat=[{mes:'hi',is_user:true},{mes:'她笑了',extra:{}},{mes:'她哭了',extra:{}}];
let saved=0,retried=[];
const G={SillyTavern:{getContext:()=>({chat,saveChatConditional:async()=>{saved++;}})},__mod_marker:{settings:()=>({start:'<i>',end:'</i>'})},parseImageMarkers:(t,a)=>t.includes(a)?[1]:[]};
G.globalThis=G;G.document={createElement:()=>mkEl(),querySelectorAll:()=>mes,querySelector:sel=>mes[Number(sel.match(/mesid="(\d+)"/)[1])]};
G.__zkIllustRetry=async id=>{retried.push(id);};G.toastr={warning(){},error(){}};
const X=vm.runInNewContext(code+';({pcIllustFail,pcRetryChips})',G);
X.pcIllustFail(1,'坏了',()=>{});
assert.ok(chat[1].extra.zhikuIllustFail,'记在消息上');assert.equal(saved,1,'存了聊天');assert.ok(mes[1].chip,'放了按钮');
mes[1].chip=null; // 楼层重新渲染，按钮没了
X.pcRetryChips();assert.ok(mes[1].chip,'重新渲染后放回来');assert.equal(mes[2].chip,null,'没失败的楼不放');assert.equal(mes[0].chip,null);
chat[1].mes='她笑了<i>1girl</i>';X.pcRetryChips();assert.equal(mes[1].chip,null,'有图了拿掉');
chat[1].mes='她笑了';X.pcRetryChips();const chip=mes[1].chip;chip.listeners.click({stopPropagation(){}});
assert.equal(chat[1].extra.zhikuIllustFail,undefined,'点了清掉记号');assert.deepEqual(retried,[1]);
assert.ok(src.includes("__mod_marker.decorateAll();\n    try { pcRetryChips(); }"));
console.log('retry-chip ok');
