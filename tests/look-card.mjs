import assert from 'node:assert/strict';import fs from 'node:fs';
// 0.9.27：「角色现在的样子」单独一张卡；角色参考 / 氛围小图路径去掉多余斜杠
const src=fs.readFileSync(process.env.RT||new URL('../runtime.js',import.meta.url),'utf8');
assert.ok(src.includes('<h2 class="pc-h2" style="margin:0">角色现在的样子</h2>'));
assert.ok(src.includes('<button class="pc-btn dark pc-mt-s" data-act="storylook" style="width:100%"'));
assert.equal((src.match(/data-act="storylook"/g)||[]).length,1,'只有一个更新按钮');
assert.ok(src.includes('await C.updateStoryLook()'));
assert.ok(!src.includes('智库 · 按剧情更新角色样子'));
assert.ok(!src.includes("esc('/' + r.path)")&&!src.includes("esc('/' + g.refs[0].path)"),'小图不再直接拼斜杠');
assert.equal((src.match(/'\/' \+ String\(r\.path \|\| ''\)\.replace\(\/\^\\\/\+\/, ''\)/g)||[]).length,2);
const fix=p=>'/' + String(p || '').replace(/^\/+/, '');assert.equal(fix('/user/images/a.jpg'),'/user/images/a.jpg');assert.equal(fix('user/images/a.jpg'),'/user/images/a.jpg');
assert.equal((src.match(/data-storylookauto /g)||[]).length,2,'角色页和设置页各一个开关');assert.ok(src.includes("if (el.dataset.storylookauto !== undefined) {"));assert.ok(src.includes('>现在就记一次</button>'));
console.log('look-card ok');
