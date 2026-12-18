import assert from 'node:assert/strict';
// 0.9.25：
// ① 正文插图「写完再请求」失败时，楼里直接出一个「插图没生成 · 重试」小按钮，失败提示也能点了重试
//    （花花世界：更新了还是找不到重试——楼层的 🖼 在手机上藏在「…」里）
// ② 同人卡：没登记的角色也带上作品里的角色标签（xwdca：名字 tag 都有了，没登记就不给用，画出来和原作不一样）
//    - 选画面的 AI 给没登记的人多写一个 canon（danbooru 角色标签），插件放在这个人标签最前面
//    - 正文自己写标记时 $名字$ 写的是英文角色标签（比如 $hatsune miku$），没登记也当标签用
export function applyCanonRetryCompatibility(s) {
    const patch = (a, b) => { assert.equal(s.split(a).length, 2, 'anchor: ' + a.slice(0, 90)); s = s.replace(a, () => b); };

    // ───── ① 重试 ─────
    patch("function compileIllustrationPlan(plan, roster, story) {",
        "/** 0.9.25：自动插图失败：提示能点了重试，楼里也放一个重试小按钮（只在页面上，不写进聊天） */\n"
        + "function pcIllustFail(id, message, warn) {\n"
        + "    const retry = () => { try { globalThis.document?.querySelectorAll(`.mes[mesid=\"${Number(id)}\"] .pc-illust-retry`).forEach(x => x.remove()); } catch {} return globalThis.__zkIllustRetry?.(id); };\n"
        + "    try {\n"
        + "        if (!globalThis.toastr || !globalThis.__zkIllustRetry) throw 0;\n"
        + "        globalThis.toastr.warning(message + '\\n点这条提示重试，或者点这一楼下面的「重试」', '智库 · 自动插图', { timeOut: 20000, extendedTimeOut: 8000, closeButton: true, onclick: () => { void retry(); } });\n"
        + "    } catch { warn(message + '\\n重试：点这一楼的 🖼 按钮'); }\n"
        + "    try {\n"
        + "        const mes = globalThis.document?.querySelector(`#chat .mes[mesid=\"${Number(id)}\"]`), text = mes?.querySelector('.mes_text');\n"
        + "        if (!text || mes.querySelector('.pc-illust-retry') || !globalThis.__zkIllustRetry) return;\n"
        + "        const b = globalThis.document.createElement('button');\n"
        + "        b.type = 'button'; b.className = 'pc-illust-retry';\n"
        + "        b.textContent = '插图没生成 · 重试';\n"
        + "        b.style.cssText = 'display:inline-block;margin:8px 0 2px;padding:4px 14px;border:1px solid currentColor;border-radius:999px;background:transparent;color:inherit;opacity:.75;font:inherit;font-size:.85em;cursor:pointer';\n"
        + "        b.addEventListener('click', ev => { ev.stopPropagation(); b.textContent = 'AI 在重新选画面…'; b.disabled = true; Promise.resolve(retry()).catch(e => globalThis.toastr?.error?.(String(e?.message || e), '智库 · 自动插图')); });\n"
        + "        text.after(b);\n"
        + "    } catch { /* 放不了按钮就算了，提示里也能重试 */ }\n"
        + "}\n"
        + "/** 看起来是英文的 danbooru 角色标签（同人角色名） */\n"
        + "const PC_CANON_LINE = 'characters 里没登记（candidates 里没有）的人物多写一个字段 canon：如果是现有动画、漫画、游戏、小说里的角色（同人），写 danbooru 上这个角色的标签，英文小写、空格代替下划线，可以带作品标签，比如 \\\"hatsune miku, vocaloid\\\"、\\\"saber (fate), fate/stay night\\\"；原创角色或者拿不准就留空。';\n"
        + "function pcCanonLike(name) { const n = String(name || '').trim(); return n.length >= 3 && /^[a-z0-9][a-z0-9 _()'.:\\-\\/!&]*$/i.test(n) && /[a-z]/i.test(n); }\n"
        + "function compileIllustrationPlan(plan, roster, story) {");
    patch("        catch(e) { if (current()) warn('自动插图没写出来：'+e.message+'\\n重试：点这一楼的 🖼 按钮');forget();return; }",
        "        catch(e) { if (current()) { if (manual) warn('自动插图没写出来：'+e.message); else pcIllustFail(id, '自动插图没写出来：'+e.message, warn); } forget();return; }");
    patch("        if (!selected.length) { warn('没有可用的画面方案（AI 可能拒绝了或没按格式写）\\n重试：点这一楼的 🖼 按钮');forget();return; }",
        "        if (!selected.length) { if (manual) warn('没有可用的画面方案（AI 可能拒绝了或没按格式写）'); else pcIllustFail(id, '没有可用的画面方案（AI 可能拒绝了或没按格式写）', warn); forget();return; }");

    // ───── ② 同人角色标签 ─────
    patch("        const tags = [person.registered && !roster.some(r=>r.char===char && r.persona) ? '' : person.appearance, person.pose,",
        "        const pcCanon = person.registered ? '' : (clean(person.canon).replace(/_/g, ' ') || (pcCanonLike(person.name) ? person.name.replace(/_/g, ' ') : ''));\n"
        + "        const tags = [pcCanon, person.registered && !roster.some(r=>r.char===char && r.persona) ? '' : person.appearance, person.pose,");
    patch("            const tags = [token.angle, clean(text.slice(tokens[i].index + tokens[i][0].length, tokens[i + 1]?.index ?? text.length))].filter(Boolean).join(', ');",
        "            const tags = [char.unregistered && pcCanonLike(token.name) ? token.name.replace(/_/g, ' ') : '', token.angle, clean(text.slice(tokens[i].index + tokens[i][0].length, tokens[i + 1]?.index ?? text.length))].filter(Boolean).join(', ');");
    // 选画面时告诉 AI 没登记的人写 canon（放在请求内容里，不动玩家自己改过的提示词）
    patch("    const data = { mode, imageLimit: selectedPassage ? 1 : illustrationCount(options.illustMax ?? 1), markers, candidates, ...(mode === 'after' ? { story, ...(selectedPassage ? { selectedPassage } : {}) } : {}) };",
        "    const data = { mode, imageLimit: selectedPassage ? 1 : illustrationCount(options.illustMax ?? 1), markers, candidates, ...(mode === 'after' ? { story, ...(selectedPassage ? { selectedPassage } : {}), canonRule: PC_CANON_LINE } : {}) };");
    return s;
}
