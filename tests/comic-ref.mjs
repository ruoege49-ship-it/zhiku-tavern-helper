import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
// 0.9.30：双击弹窗「整楼生图」；漫画带角色参考
const src=fs.readFileSync(process.env.RT||new URL('../runtime.js',import.meta.url),'utf8');
assert.ok(src.includes('data-floor>整楼生图</button><button type="button" class="pc-c-btn" data-generate>生成这段</button>'));
assert.ok(src.includes('globalThis.__zkFloorGen = id => genFor(id);'));
assert.ok(src.includes('try { director = await pcComicRefs(req); }'));
// 漫画认人
const k=src.indexOf('async function pcComicRefs(req) {'),l=src.indexOf('async function start() {',k);
let asked=null;
const C=vm.runInNewContext(src.slice(k,l)+';pcComicRefs',{__mod_store:{getData:()=>({charRefGroups:{g1:{refs:[{}]},g2:{refs:[{}]}}})},__mod_nai:{charRefSupported:()=>true},
  __mod_chars:{currentCast:()=>[{on:true,char:{name:'A',charRef:'g1',t:'1girl, red hair, blue eyes, twintails'}},{on:true,char:{name:'B',charRef:'g2',t:'1boy, black hair, glasses'}}],fixedTags:c=>c.t},
  E:{charRefs:async ids=>{asked=ids;return ids;}}});
await C({positive:'comic page',chars:[{prompt:'girl, red hair, twintails, smiling'},{prompt:'boy, brown hair'}]});
assert.deepEqual(JSON.parse(JSON.stringify(asked)),['g1'],'只带画到了的人');
asked=null;assert.equal(await C({positive:'x',chars:[{prompt:'girl, green hair'}]}),null);
console.log('comic-ref ok');
