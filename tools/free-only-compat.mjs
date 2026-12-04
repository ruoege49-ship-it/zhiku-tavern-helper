import assert from 'node:assert/strict';
// 0.9.28：「只出不花 Anlas 的图」（默认开）：发给 NovelAI 前把这张图压回 Opus 免费范围——
//   步数 ≤ 28、尺寸 ≤ 1024×1024 的像素数（按比例缩，64 的倍数）、一次一张、氛围最多 4 张（第 5 张起每张 +2）、
//   角色参考（每张 +5）、垫图、局部重绘是你自己开的，照发，第一次提醒一下要扣点。
// 另外 NovelAI 在 Anlas 用完时会把要扣点的图报成「Recaptcha token is required for trial generation」，翻成人话。
export function applyFreeOnlyCompatibility(s) {
    const patch = (a, b) => { assert.equal(s.split(a).length, 2, 'anchor: ' + a.slice(0, 90)); s = s.replace(a, () => b); };
    patch("        refs = null;\n    }\n    if (refs?.images?.length) {",
        "        refs = null;\n    }\n"
        + "    // 0.9.28：只出不花 Anlas 的图\n"
        + "    if (String(s.naiFreeOnly) !== 'false' && s.naiMode !== 'site') {\n"
        + "        const cut = [];\n"
        + "        if (p.steps > 28) { cut.push(`步数 ${p.steps}→28`); p.steps = 28; }\n"
        + "        if (p.width * p.height > 1024 * 1024) {\n"
        + "            const f = Math.sqrt(1024 * 1024 / (p.width * p.height)), ow = p.width, oh = p.height;\n"
        + "            p.width = Math.max(64, Math.floor(p.width * f / 64) * 64); p.height = Math.max(64, Math.floor(p.height * f / 64) * 64);\n"
        + "            if ('skip_cfg_above_sigma' in p && p.skip_cfg_above_sigma != null) p.skip_cfg_above_sigma = skipSigma(p.width, p.height, model);\n"
        + "            cut.push(`尺寸 ${ow}×${oh}→${p.width}×${p.height}`);\n"
        + "        }\n"
        + "        p.n_samples = 1;\n"
        + "        if (p.director_reference_images_cached?.length && !globalThis.__zkRefCostTold) { globalThis.__zkRefCostTold = 1; try { toastr.info(`角色参考是你自己开的，照发；NovelAI 每张图多扣 ${5 * p.director_reference_images_cached.length} 点 Anlas，Anlas 用完会出不了图。想完全不花就把角色参考关掉。`, '智库 · 不花 Anlas', { timeOut: 8000 }); } catch {} }\n"
        + "        if (refs?.images?.length > 4) { refs = { ...refs, images: refs.images.slice(0, 4), strengths: refs.strengths?.slice(0, 4), infos: refs.infos?.slice(0, 4) }; cut.push('氛围只带前 4 张（第 5 张起每张多扣 2 点）'); }\n"
        + "        if (cut.length) { const key = cut.join('；'); if (globalThis.__zkFreeToast !== key) { globalThis.__zkFreeToast = key; try { toastr.info(`为了不花 Anlas，这次：${key}。想用满就去「设置 → 生图参数」关掉「只出不花 Anlas 的图」。`, '智库 · 不花 Anlas', { timeOut: 7000 }); } catch {} } }\n"
        + "    }\n"
        + "    if (refs?.images?.length) {");
    patch("    if (status === 402) return 'NovelAI 点数不够，或者订阅不支持这个尺寸/步数';",
        "    if (/recaptcha|trial generation/i.test(msg)) return '这张图要扣 Anlas，你的 Anlas 用完了（NovelAI 把它当成试用、要人机验证，所以报这个）。Opus 只有这样才不扣：一次一张、28 步以内、1024×1024 以内、不带垫图和角色参考、氛围不超过 4 张；用 V5 超了每周额度也会扣。打开「设置 → 生图参数」里的「只出不花 Anlas 的图」，或者先换成 4.5。';\n"
        + "    if (status === 402) return 'NovelAI 点数不够，或者订阅不支持这个尺寸/步数（打开「只出不花 Anlas 的图」会自动压回免费范围）';");
    patch("      <label class=\"pc-switch\"><input type=\"checkbox\" data-st-check=\"nai3Variety\"",
        "      <label class=\"pc-switch\"><input type=\"checkbox\" data-st-check=\"naiFreeOnly\" ${String(s.naiFreeOnly) !== 'false' ? 'checked' : ''}><span></span>只出不花 Anlas 的图（Opus）<small>发出去前自动压回免费范围：28 步以内、1024×1024 以内、一次一张、氛围最多 4 张。角色参考（每张多扣 5 点）、垫图、局部重绘是你自己开的，照发、会扣点。V5 超了每周额度也会扣，换 4.5 就不会。</small></label>\n"
        + "      <label class=\"pc-switch\"><input type=\"checkbox\" data-st-check=\"nai3Variety\"");
    return s;
}
