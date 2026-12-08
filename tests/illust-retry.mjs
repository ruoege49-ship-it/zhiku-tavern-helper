import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
// 0.9.24：正文插图失败了点楼层 🖼 能重来
const src=fs.readFileSync(process.env.RT||new URL('../runtime.js',import.meta.url),'utf8');
const between=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i,a);return src.slice(i,j);};
assert.ok(src.includes("(!manual && (msg.is_user || (!force && (getData().options.illustMode !== 'after' || id !== c.chat.length - 1))))"));
assert.ok(src.includes("if (!manual && !force && !more && seen.get(msg) === signature) return;"));
assert.ok(src.includes("globalThis.__zkIllustRetry = id => illustrationPlanner.after(id, null, { force: true });"));
assert.ok(src.includes("重试：点这一楼的 🖼 按钮"));
const code=between('const genning = new Set();','function onChatClick(ev) {');
const calls=[];const chat=[{mes:'你好',is_user:true},{mes:'她笑了。'},{mes:'她笑了。<img>1girl</img>'}];
const G={SillyTavern:{getContext:()=>({chat})},__mod_marker:{settings:()=>({start:'<img>',end:'</img>'}),process:async(id,o)=>(calls.push(['process',id]),o?.floor?0:0)},
  parseImageMarkers:(t,a,b)=>t.includes(a)?[{index:t.indexOf(a)}]:[],toastr:{info(){},error(m){calls.push(['err',m]);}},globalThis:{__zkIllustRetry:async id=>calls.push(['retry',id])}};
G.globalThis.__zkIllustRetry=async id=>calls.push(['retry',id]);
const X=vm.runInNewContext(code+';({genFor})',G);
await X.genFor(1);await X.genFor(2);await X.genFor(0);
assert.deepEqual(JSON.parse(JSON.stringify(calls)),[['retry',1],['process',2],['process',0]]);
console.log('illust-retry ok');
