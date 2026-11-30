import assert from 'node:assert/strict';
// 0.9.25：夜间模式下「提示卡」（比如氛围页「现在的连接方式用不了氛围」）和「禁用卡」还是浅色底，字却换成了浅色，看不见。
// 夜间时这两种卡的底色换成主题色淡淡地混进纸色。
export function applyNightWarnCompatibility(s) {
    const patch = (a, b) => { assert.equal(s.split(a).length, 2, 'anchor: ' + a.slice(0, 90)); s = s.replace(a, () => b); };
    patch("    const themeVars = t => `",
        "    /** 两个 #rrggbb 按比例混：k 是 a 占多少 */\n"
        + "    const pcMix = (a, b, k) => { const p = h => String(h).replace('#', '').match(/../g).map(x => parseInt(x, 16)); try { const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v * k + y[i] * (1 - k)).toString(16).padStart(2, '0')).join(''); } catch { return b; } };\n"
        + "    const themeVars = t => `--pcn-warn-bg:${pcMix(t.gold, t.paper, .16)};--pcn-ban-bg:${pcMix(t.danger, t.paper, .16)};");
    patch("            .replace(/#7a3a32|rgb\\(122, 58, 50\\)/gi, 'var(--pcn-warn)')",
        "            .replace(/#7a3a32|rgb\\(122, 58, 50\\)/gi, 'var(--pcn-warn)')\n"
        + "            .replace(/#f6e3cf|rgb\\(246, 227, 207\\)/gi, 'var(--pcn-warn-bg)')\n"
        + "            .replace(/#f3dcd6|rgb\\(243, 220, 214\\)/gi, 'var(--pcn-ban-bg)')");
    return s;
}
