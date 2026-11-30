import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
// 0.9.25：同人角色没登记也带角色标签；自动插图失败楼里出重试；夜间提示卡底色
const src=fs.readFileSync(process.env.RT||new URL('../runtime.js',import.meta.url),'utf8');
const between=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i,a);return src.slice(i,j);};
// 只要 compileIllustrationPlan + pcCanonLike；resolveImageCharacters 单独测 parsePart
const X=vm.runInNewContext(between('function pcLooseAnchor(story, anchor) {','function applyIllustrationRating(')+between('function imageCharacterNames(character) {','function resolveImageCharacters(')+';({compileIllustrationPlan,pcCanonLike,illustrationMarkerText,pcIllustFail})',{resolveImageCharacters:()=>({picks:[]})});
const story='初音未来站在雨里，看着他。';
const plan={source:'初音未来站在雨里',title:'雨',moment:'雨',rating:'sfw',scene:'rain',characters:[
 {name:'初音未来',registered:false,gender:'girl',canon:'hatsune_miku, vocaloid',appearance:'long hair',pose:'standing'},
 {name:'gojou satoru',registered:false,gender:'boy',appearance:'white hair'},
 {name:'路人',registered:false,gender:'boy',appearance:'black hair'}]};
const c=X.compileIllustrationPlan(plan,[],story);
assert.ok(c.picks[0].tags.startsWith('hatsune miku, vocaloid, long hair'),c.picks[0].tags);
assert.ok(c.picks[1].tags.startsWith('gojou satoru, white hair'),c.picks[1].tags);
assert.ok(c.picks[2].tags.startsWith('black hair'),'中文名的原创角色不加名字');
assert.ok(X.pcCanonLike('saber (fate)')&&X.pcCanonLike('hatsune_miku')&&!X.pcCanonLike('初音')&&!X.pcCanonLike('ab'));
// 正文自己写标记：$hatsune miku$ 没登记也当标签
assert.ok(src.includes("const tags = [char.unregistered && pcCanonLike(token.name) ? token.name.replace(/_/g, ' ') : '', token.angle,"));
// 请求里告诉 AI 写 canon
assert.ok(src.includes("canonRule: PC_CANON_LINE"));
// 失败：手动的照旧，自动的走 pcIllustFail
assert.ok(src.includes("if (manual) warn('自动插图没写出来：'+e.message); else pcIllustFail(id,"));
let warned='';X.pcIllustFail(3,'坏了',m=>warned=m);assert.match(warned,/坏了[\s\S]*🖼/,'没有 toastr 时退回普通提示');
// 夜间：提示卡、禁用卡底色有夜间变量
assert.ok(src.includes(".replace(/#f6e3cf|rgb\\(246, 227, 207\\)/gi, 'var(--pcn-warn-bg)')"));
assert.ok(src.includes("const themeVars = t => `--pcn-warn-bg:${pcMix(t.gold, t.paper, .16)};"));
const mix=vm.runInNewContext(between('    const pcMix = ','    const themeVars')+';pcMix',{});assert.equal(mix('#ffffff','#000000',.5),'#808080');
console.log('canon-retry ok');
// 名字顺序：姓在前、名在后
{const n=(src.match(/名字顺序照 danbooru：姓在前、名在后（博丽灵梦 → hakurei reimu，雾雨魔理沙 → kirisame marisa）/g)||[]).length;assert.equal(n,5,'5 处角色标签说明都加了名字顺序');
assert.ok(src.includes('名单里没有的同人角色不写标记，先写 danbooru 英文角色标签（姓在前、名在后'));assert.ok(src.includes('未登记角色不用角色标记：现有作品里的角色（同人）先写 danbooru 英文角色标签'));console.log('name-order ok');}
