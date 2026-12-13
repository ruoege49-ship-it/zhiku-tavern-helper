import assert from 'node:assert/strict';
// 0.9.30：双击段落生图，AI 写的「画面定位句」对不上选中的段落时（改了几个字、写成了别的句子），
// 以前整张跳过、弹「没有可用的画面方案」。双击时图本来就插在选中段落的末尾，定位句只是参考，对不上就照样插在段尾。
export function applySelAnchorCompatibility(s) {
    const patch = (a, b) => { assert.equal(s.split(a).length, 2, 'anchor: ' + a.slice(0, 90)); s = s.replace(a, () => b); };
    patch("                    const compiled = compileIllustrationPlan(item,roster(),story);",
        "                    let compiled; try { compiled = compileIllustrationPlan(item,roster(),story); } catch (e) { if (!manual || !/画面定位句/.test(e?.message || '')) throw e; compiled = compileIllustrationPlan(item,roster()); }");
    patch("                    if(anchor.length<4 || !story.includes(anchor))throw new Error('画面定位句不在正文中');",
        "                    if(!manual&&(anchor.length<4 || !story.includes(anchor)))throw new Error('画面定位句不在正文中');");
    patch("                if(manual&&!selectionTextMap(selection.text).normalized.includes(selectionTextMap(anchor).normalized))throw new Error('画面定位句不在点选段落中');",
        "                if(manual&&(!anchor||!selectionTextMap(selection.text).normalized.includes(selectionTextMap(anchor).normalized)))anchor=String(selection.text||'').trim().slice(-80)||anchor; // 双击：图插在段尾，定位句对不上也不跳过");
    return s;
}
