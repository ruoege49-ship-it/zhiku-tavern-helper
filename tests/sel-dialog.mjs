import assert from 'node:assert/strict';import fs from 'node:fs';
// 0.9.24：双击生图的弹窗用纸页样子（和「修改提示词」一样）
const rt=fs.readFileSync(process.env.RT||new URL('../runtime.js',import.meta.url),'utf8');
assert.ok(rt.includes(`box=modal('<button type="button" class="pc-sel-close" data-close>收起</button><div class="pc-c-head">为这段生成图片</div>`));
assert.ok(rt.includes("box.classList.add('pc-sel-c');"));
assert.equal(rt.split('data-close>').length-1>=1,true);
const i=rt.indexOf("box.classList.add('pc-sel-c');"),blk=rt.slice(rt.lastIndexOf("box=modal(",i),i);
assert.equal((blk.match(/data-close/g)||[]).length,1,'只有一个关闭');assert.equal((blk.match(/data-generate/g)||[]).length,1);assert.ok(blk.includes('role="status"')&&blk.includes('<textarea'));
assert.ok(rt.includes('.pc-modal.pc-sel-c{'),'样式加上了');
console.log('sel-dialog ok');
