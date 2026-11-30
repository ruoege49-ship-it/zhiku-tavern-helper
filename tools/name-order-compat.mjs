import assert from 'node:assert/strict';
// 0.9.25：同人角色标签的名字顺序照 danbooru：姓在前、名在后（博丽灵梦 → hakurei reimu，雾雨魔理沙 → kirisame marisa），
// 写成英文也不调换。所有让 AI 写角色标签的地方都加上这条；正文自己写标记时，没登记的同人角色也先写角色标签。
const RULE = '英文小写、空格代替下划线；名字顺序照 danbooru：姓在前、名在后（博丽灵梦 → hakurei reimu，雾雨魔理沙 → kirisame marisa），写成英文也是姓在前，不要按英文习惯把名和姓调过来';
export function applyNameOrderCompatibility(s) {
    const a = '英文小写、空格代替下划线';
    assert.equal(s.split(a).length, 6, '角色标签说明应该有 5 处');
    s = s.split(a).join(RULE);
    const patch = (x, y) => { assert.equal(s.split(x).length, 2, 'anchor: ' + x.slice(0, 90)); s = s.replace(x, () => y); };
    patch('登记角色用候选名字，未登记角色直接写英文外貌标签，不用角色标记；',
        '登记角色用候选名字；未登记角色不用角色标记：现有作品里的角色（同人）先写 danbooru 英文角色标签，姓在前、名在后（博丽灵梦写 hakurei reimu），再写英文外貌标签，原创角色直接写英文外貌标签；');
    patch("    if (!names.length) return '未登记的角色直接写完整英文外貌标签。';",
        "    if (!names.length) return '未登记的角色直接写完整英文外貌标签；现有作品里的角色（同人）先写 danbooru 英文角色标签，姓在前、名在后（博丽灵梦写 hakurei reimu）。';");
    patch("未入画的人不要写标记。空镜不写角色标记。`;",
        "未入画的人不要写标记。空镜不写角色标记。名单里没有的同人角色不写标记，先写 danbooru 英文角色标签（姓在前、名在后，博丽灵梦写 hakurei reimu），再写英文外貌标签。`;");
    return s;
}
