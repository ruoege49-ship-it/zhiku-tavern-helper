import assert from 'node:assert/strict';
// 0.9.26：「插图没生成 · 重试」不会再一刷新就没了：失败时在这条消息上记一笔（extra.zhikuIllustFail，跟着聊天存），
// 之后每次楼层重新渲染、重新打开聊天都会把重试按钮放回去；这楼有图了就不显示。
export function applyRetryChipCompatibility(s) {
    const a = s.indexOf('/** 0.9.25：自动插图失败：提示能点了重试，楼里也放一个重试小按钮（只在页面上，不写进聊天） */');
    const b = s.indexOf('/** 看起来是英文的 danbooru 角色标签（同人角色名） */', a);
    assert.ok(a > 0 && b > a, 'pcIllustFail 位置');
    const body = `/** 0.9.26：楼里放「插图没生成 · 重试」（点了清掉记号、重新让 AI 选画面） */
function pcPutRetryChip(mes, id) {
    const text = mes?.querySelector('.mes_text');
    if (!text || mes.querySelector('.pc-illust-retry') || !globalThis.__zkIllustRetry) return;
    const b = globalThis.document.createElement('button');
    b.type = 'button'; b.className = 'pc-illust-retry';
    b.textContent = '插图没生成 · 重试';
    b.style.cssText = 'display:inline-block;margin:8px 0 2px;padding:4px 14px;border:1px solid currentColor;border-radius:999px;background:transparent;color:inherit;opacity:.75;font:inherit;font-size:.85em;cursor:pointer';
    b.addEventListener('click', ev => {
        ev.stopPropagation();
        b.textContent = 'AI 在重新选画面…'; b.disabled = true;
        try { const msg = SillyTavern.getContext().chat?.[id]; if (msg?.extra) delete msg.extra.zhikuIllustFail; } catch {}
        Promise.resolve(globalThis.__zkIllustRetry(id)).catch(e => globalThis.toastr?.error?.(String(e?.message || e), '智库 · 自动插图')).finally(() => { try { b.remove(); } catch {} });
    });
    text.after(b);
}
/** 0.9.26：每次楼层渲染完，把记了失败、还没有图的楼放回重试按钮；有图了就拿掉 */
function pcRetryChips() {
    const c = SillyTavern.getContext(), chat = c.chat || [], cfg = __mod_marker.settings();
    if (!globalThis.__zkIllustRetry || !cfg?.start || !cfg?.end) return;
    globalThis.document.querySelectorAll('#chat .mes').forEach(mes => {
        const id = Number(mes.getAttribute('mesid')), msg = chat[id], chip = mes.querySelector('.pc-illust-retry');
        const want = !!msg?.extra?.zhikuIllustFail && !msg.is_user && !msg.is_system && !parseImageMarkers(String(msg.mes || ''), cfg.start, cfg.end).length;
        if (!want) { if (chip && !chip.disabled) chip.remove(); return; }
        pcPutRetryChip(mes, id);
    });
}
/** 0.9.25：自动插图失败：提示能点了重试；0.9.26：在消息上记一笔，楼里的重试按钮刷新后也还在 */
function pcIllustFail(id, message, warn) {
    try {
        const c = SillyTavern.getContext(), msg = c.chat?.[id];
        if (msg && !msg.is_user) { (msg.extra ||= {}).zhikuIllustFail = Date.now(); void Promise.resolve((c.saveChatConditional || c.saveChat)?.call(c)).catch(() => {}); }
    } catch { /* 记不下就只在这次页面上放按钮 */ }
    try {
        if (!globalThis.toastr || !globalThis.__zkIllustRetry) throw 0;
        globalThis.toastr.warning(message + '\\n点这条提示重试，或者点这一楼下面的「插图没生成 · 重试」', '智库 · 自动插图', { timeOut: 20000, extendedTimeOut: 8000, closeButton: true, onclick: () => { try { globalThis.document?.querySelectorAll(\`.mes[mesid="\${Number(id)}"] .pc-illust-retry\`).forEach(x => x.remove()); const m = SillyTavern.getContext().chat?.[id]; if (m?.extra) delete m.extra.zhikuIllustFail; } catch {} void globalThis.__zkIllustRetry?.(id); } });
    } catch { warn(message + '\\n重试：点这一楼的 🖼 按钮'); }
    try { pcPutRetryChip(globalThis.document?.querySelector(\`#chat .mes[mesid="\${Number(id)}"]\`), id); } catch { /* 放不了按钮就算了，提示里也能重试 */ }
}
`;
    s = s.slice(0, a) + body + s.slice(b);
    const patch = (x, y) => { assert.equal(s.split(x).length, 2, 'anchor: ' + x.slice(0, 90)); s = s.replace(x, () => y); };
    patch("function addMesButtons() {\n    __mod_marker.decorateAll();",
        "function addMesButtons() {\n    __mod_marker.decorateAll();\n    try { pcRetryChips(); } catch { /* 放不了重试按钮不影响别的 */ }");
    return s;
}
