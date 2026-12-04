import assert from 'node:assert/strict';import fs from 'node:fs';
// 0.9.28：小白X 摘要藏起来的楼照常算正文；双击失败分原因；看订阅档
const src=fs.readFileSync(process.env.RT||new URL('../runtime.js',import.meta.url),'utf8');
assert.ok(!/[\w\]]\.is_system\b(?!&&)/.test(src.replace(/\(([\w$\[\]]+)\.is_system&&\1\.xb_summary_hidden!==true&&\1\.extra\?\.xb_summary_hidden!==true\)/g,'')),'还有没换掉的 is_system 判断');
const sys=m=>(m.is_system&&m.xb_summary_hidden!==true&&m.extra?.xb_summary_hidden!==true);
assert.equal(!!sys({is_system:true}),true,'真的系统消息照旧跳过');
assert.equal(!!sys({is_system:true,xb_summary_hidden:true}),false,'小白X 摘要藏的算正文');
assert.equal(!!sys({is_system:true,extra:{xb_summary_hidden:true}}),false);
assert.equal(!!sys({is_system:false}),false);
assert.ok(src.includes("remember.why=!floor||!Number.isInteger(id)?'floor'"));
assert.ok(src.includes("system:'这一楼是系统消息，不能生图'"));
assert.ok(src.includes("这个 key 对应的 NovelAI 账号现在没有订阅（或者订阅过期了）"));
assert.ok(src.includes("const tier = { 0: '没订阅', 1: 'Tablet', 2: 'Scroll', 3: 'Opus' }[Number(j?.tier)];"));
console.log('lwb ok');
