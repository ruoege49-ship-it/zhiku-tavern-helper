import assert from 'node:assert/strict';
// 0.9.24：「写完再请求」的正文插图失败了（比如 AI 拒绝 / 没破开）能重来：
// 点这楼的 🖼 按钮——这楼还没有生图标记时，让 AI 重新读这楼选画面（不限最后一楼、不管现在是哪种插图模式）；
// 已经有标记的照旧在标记旁生成。自动插图失败的提示里写明可以这样重试。
export function applyIllustRetryCompatibility(s) {
    const patch = (a, b) => { assert.equal(s.split(a).length, 2, 'anchor: ' + a.slice(0, 90)); s = s.replace(a, () => b); };
    patch("    async function after(id, selection = null) {\n        const c = getContext(), cfg = settings(), msg = c.chat?.[id];\n        const manual=!!selection;\n        if (stopped || !cfg.start || !cfg.end || !msg || msg.is_system || (!manual && (getData().options.illustMode !== 'after' || msg.is_user || id !== c.chat.length - 1))) return;",
        "    async function after(id, selection = null, pcOpt = {}) {\n        const c = getContext(), cfg = settings(), msg = c.chat?.[id];\n        const manual=!!selection, force=!!pcOpt?.force;\n        if (stopped || !cfg.start || !cfg.end || !msg || msg.is_system || (!manual && (msg.is_user || (!force && (getData().options.illustMode !== 'after' || id !== c.chat.length - 1))))) return;");
    patch("        if (!manual && seen.get(msg) === signature) return;",
        "        if (!manual && !force && seen.get(msg) === signature) return;");
    patch("        catch(e) { if (current()) warn('自动插图没写出来：'+e.message);forget();return; }",
        "        catch(e) { if (current()) warn('自动插图没写出来：'+e.message+'\\n重试：点这一楼的 🖼 按钮');forget();return; }");
    patch("        if (!selected.length) { warn('没有可用的画面方案；请检查提示词输出格式或重新生成正文');forget();return; }",
        "        if (!selected.length) { warn('没有可用的画面方案（AI 可能拒绝了或没按格式写）\\n重试：点这一楼的 🖼 按钮');forget();return; }");
    patch("    const illustAfter = id => illustrationPlanner.after(id);",
        "    const illustAfter = id => illustrationPlanner.after(id);\n    globalThis.__zkIllustRetry = id => illustrationPlanner.after(id, null, { force: true });\n    cleanups.push(() => { delete globalThis.__zkIllustRetry; });");
    patch("async function genFor(mesId) { await __mod_marker.process(mesId, { manual: true }); }",
        "async function genFor(mesId) {\n"
        + "    // 这楼还没有生图标记（自动插图失败了、或者没开）：让 AI 重新读这楼选画面\n"
        + "    try {\n"
        + "        const msg = SillyTavern.getContext().chat?.[mesId], cfg = __mod_marker.settings();\n"
        + "        const has = msg && cfg?.start && cfg?.end && parseImageMarkers(String(msg.mes || ''), cfg.start, cfg.end).length;\n"
        + "        if (msg && !msg.is_user && !msg.is_system && !has && globalThis.__zkIllustRetry) {\n"
        + "            if (genning.has(mesId)) return;\n"
        + "            genning.add(mesId);\n"
        + "            toastr.info('这楼还没有图，让 AI 重新读这楼选画面…', '智库 · 正文插图', { timeOut: 3000 });\n"
        + "            try { await globalThis.__zkIllustRetry(mesId); } finally { genning.delete(mesId); }\n"
        + "            return;\n"
        + "        }\n"
        + "    } catch (e) { toastr.error(String(e?.message || e), '智库 · 正文插图'); return; }\n"
        + "    await __mod_marker.process(mesId, { manual: true });\n"
        + "}");
    patch("        b.title = '智库：请在对应提示词旁点击生成';",
        "        b.title = '智库：生成这一楼的图（还没有图时让 AI 重新选画面）';");
    return s;
}
