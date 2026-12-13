import assert from 'node:assert/strict';import fs from 'node:fs';
// 0.9.30：双击生图，定位句对不上选段也不跳过
const src=fs.readFileSync(process.env.RT||new URL('../runtime.js',import.meta.url),'utf8');
assert.ok(!src.includes("throw new Error('画面定位句不在点选段落中')"),'不再因为定位句不在选段里跳过');
assert.ok(src.includes("anchor=String(selection.text||'').trim().slice(-80)||anchor;"));
assert.ok(src.includes("if (!manual || !/画面定位句/.test(e?.message || '')) throw e; compiled = compileIllustrationPlan(item,roster());"));
console.log('sel-anchor ok');
