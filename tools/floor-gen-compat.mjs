import assert from 'node:assert/strict';
// 0.9.29：整楼生图（大兔：断流 / 网络不稳，图没生成，只能一段一段双击）
// - 点这一楼的 🖼：这楼有好几个生图标记、其中没出图的，一次全生成（以前会说「请点具体提示词旁的按钮」）
// - 这楼的图都有了：弹一个小框，问要不要让 AI 在这楼再选几张新画面（避开已有的）
// - 酒馆左下魔棒菜单多一个「智库 · 最后一楼整楼生图」（手机上 🖼 藏在「…」里）
// 另：Alien 报的人设认错——两个人设同名时，以前按名字找第一个，现在先看酒馆当前选中的人设，再看锁定到这张卡的人设
export function applyFloorGenCompatibility(s) {
    const patch = (a, b) => { assert.equal(s.split(a).length, 2, 'anchor: ' + a.slice(0, 90)); s = s.replace(a, () => b); };

    // ── 1. 标记生成：整楼模式只挑没出图的，都有图返回 -1 ──
    patch("    async function process(id,{manual=false,tokenIndex=null,tokenIndices=null,promptOverride=null}={}) {",
        "    async function process(id,{manual=false,tokenIndex=null,tokenIndices=null,promptOverride=null,floor=false}={}) {");
    patch("        if(manual&&tokenIndex===null&&!Array.isArray(tokenIndices)&&all.length>1){notify(",
        "        if(floor&&manual&&tokenIndex===null&&!Array.isArray(tokenIndices)&&all.length){const miss=all.map((t,i)=>findRecord(msg,t)||pending.get(msg)?.has(recordKey(msg,t))?-1:i).filter(i=>i>=0);if(!miss.length)return -1;tokenIndices=miss;if(all.length>1)notify(miss.length===all.length?`这楼 ${miss.length} 张一起生成`:`这楼还有 ${miss.length} 张没出图，一起生成`,'info');}\n"
        + "        if(manual&&tokenIndex===null&&!Array.isArray(tokenIndices)&&all.length>1){notify(");

    // ── 2. 选画面：more 模式（这楼已经有图，再加几张） ──
    patch("        const manual=!!selection, force=!!pcOpt?.force;",
        "        const manual=!!selection, force=!!pcOpt?.force, more=!manual&&!!pcOpt?.more;");
    patch("        if (!source.trim() || (!manual && parseImageMarkers(source,cfg.start,cfg.end).length)) return;\n        let story = manual?selectedImageStory(source,cfg):imageStoryText(source);",
        "        if (!source.trim() || (!manual && !more && parseImageMarkers(source,cfg.start,cfg.end).length)) return;\n        let story = manual?selectedImageStory(source,cfg):imageStoryText(source);\n"
        + "        const pcHave = more ? parseImageMarkers(source,cfg.start,cfg.end) : [];\n"
        + "        if (more && story) { for (const t of [...parseImageMarkers(story,cfg.start,cfg.end)].reverse()) story = story.slice(0,t.index)+story.slice(t.index+t.raw.length); story = story.replace(/\\n{3,}/g,'\\n\\n').trim(); }");
    patch("        const signature = String(msg.swipe_id) + source + req.system + req.user;",
        "        if (more) { try { const u = JSON.parse(req.user); u.imageLimit = Math.max(1, Math.min(6, Number(pcOpt.count) || 1)); u.existingImages = { note: '这一楼已经有下面这些图了。新写的必须是正文里别的瞬间、别的位置，不要和这些重复', images: pcHave.map(t => String(t.prompt || '').slice(0, 400)) }; req.user = JSON.stringify(u); } catch {} }\n"
        + "        const signature = String(msg.swipe_id) + source + req.system + req.user;");
    patch("        if (!manual && !force && seen.get(msg) === signature) return;",
        "        if (!manual && !force && !more && seen.get(msg) === signature) return;");
    // 插的位置不能落在已有标记中间
    patch("for(const shot of selected){const at=manual?",
        "const pcInMark=at=>{if(!more)return at;const t=pcHave.find(t=>at>t.index&&at<t.index+t.raw.length);return t?t.index+t.raw.length:at;};for(const shot of selected){const at=pcInMark(manual?");
    patch(":imageInsertionPoint(source,shot.anchor));if(!Number.isInteger(at)",
        ":imageInsertionPoint(source,shot.anchor)));if(!Number.isInteger(at)");
    // 已有的图和画面方案留着，图的记录跟着挪位置
    patch("        if(manual&&oldImages)msg.extra.zhikuImages=shiftImageRecords(",
        "        if((manual||more)&&oldImages)msg.extra.zhikuImages=shiftImageRecords(");
    patch("msg.extra.zhikuIllustrations=[...(manual&&Array.isArray(oldPlans)?",
        "msg.extra.zhikuIllustrations=[...((manual||more)&&Array.isArray(oldPlans)?");
    patch("        await afterSave(id,{manual,tokenIndices});",
        "        await afterSave(id,{manual:manual||more,tokenIndices});");
    patch("    globalThis.__zkIllustRetry = id => illustrationPlanner.after(id, null, { force: true });",
        "    globalThis.__zkIllustRetry = id => illustrationPlanner.after(id, null, { force: true });\n"
        + "    globalThis.__zkIllustMore = (id, count) => illustrationPlanner.after(id, null, { force: true, more: true, count });");
    patch("cleanups.push(() => { delete globalThis.__zkIllustRetry; });",
        "cleanups.push(() => { delete globalThis.__zkIllustRetry; delete globalThis.__zkIllustMore; });");

    // ── 3. 🖼 按钮：整楼 ──
    patch("    } catch (e) { toastr.error(String(e?.message || e), '智库 · 正文插图'); return; }\n    await __mod_marker.process(mesId, { manual: true });\n}",
        "    } catch (e) { toastr.error(String(e?.message || e), '智库 · 正文插图'); return; }\n"
        + "    const done = await __mod_marker.process(mesId, { manual: true, floor: true });\n"
        + "    if (done === -1) pcAskMore(mesId);\n"
        + "}\n"
        + "/** 0.9.29：这楼的图都有了——问要不要让 AI 再选几张新画面 */\n"
        + "function pcAskMore(mesId) {\n"
        + "    if (!globalThis.__zkIllustMore) { toastr.info('这楼的图都生成好了', '智库 · 正文插图'); return; }\n"
        + "    const msg = SillyTavern.getContext().chat?.[mesId], cfg = __mod_marker.settings();\n"
        + "    const have = parseImageMarkers(String(msg?.mes || ''), cfg.start, cfg.end).length;\n"
        + "    let n = Math.max(1, Math.min(4, Number(getData().options?.illustMax) || 1));\n"
        + "    const box = UI.modal(`<button type=\"button\" class=\"pc-sel-close\" data-close>收起</button><div class=\"pc-c-head\">这楼的 ${have} 张图都有了</div><div class=\"pc-c-headsub\">让 AI 再读一遍这楼，挑别的瞬间加几张</div><div class=\"pc-c-label\">再加几张</div><div class=\"pc-more-n\" role=\"group\" aria-label=\"再加几张\">${[1,2,3,4].map(k => `<button type=\"button\" data-n=\"${k}\">${k}</button>`).join('')}</div><div class=\"pc-c-actions\"><button type=\"button\" class=\"pc-c-btn\" data-go>加图</button></div>`);\n"
        + "    box.classList.add('pc-sel-c');\n"
        + "    const sync = () => { box.querySelectorAll('[data-n]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.n) === n))); box.querySelector('[data-go]').textContent = `加 ${n} 张`; };\n"
        + "    sync();\n"
        + "    box.querySelectorAll('[data-n]').forEach(b => b.addEventListener('click', () => { n = Number(b.dataset.n); sync(); }));\n"
        + "    box.querySelector('[data-close]').addEventListener('click', () => box.closeModal());\n"
        + "    box.querySelector('[data-go]').addEventListener('click', async () => {\n"
        + "        box.closeModal();\n"
        + "        if (genning.has(mesId)) return;\n"
        + "        genning.add(mesId);\n"
        + "        toastr.info(`AI 在这楼再选 ${n} 张画面…`, '智库 · 正文插图', { timeOut: 3000 });\n"
        + "        try { await globalThis.__zkIllustMore(mesId, n); } catch (e) { toastr.error(String(e?.message || e), '智库 · 正文插图'); } finally { genning.delete(mesId); }\n"
        + "    });\n"
        + "}\n"
        + "/** 0.9.29：最后一条 AI 回复（魔棒菜单「整楼生图」用） */\n"
        + "function pcLastAiFloor() {\n"
        + "    const chat = SillyTavern.getContext().chat || [];\n"
        + "    for (let i = chat.length - 1; i >= 0; i--) { const m = chat[i]; if (m && !m.is_user && !(m.is_system&&m.xb_summary_hidden!==true&&m.extra?.xb_summary_hidden!==true)) return i; }\n"
        + "    return -1;\n"
        + "}");
    patch("        b.title = '智库：生成这一楼的图（还没有图时让 AI 重新选画面）';",
        "        b.title = '智库：整楼生图（没出的图一起生成；还没有图时让 AI 选画面；都有了可以再加几张）';");

    // ── 4. 魔棒菜单 ──
    patch("    item.after(look);\n    cleanups.push(() => look.remove());",
        "    item.after(look);\n    cleanups.push(() => look.remove());\n"
        + "    DOC.getElementById('pc-menu-floor')?.remove();\n"
        + "    const floor = DOC.createElement('div');\n"
        + "    floor.id = 'pc-menu-floor';\n"
        + "    floor.className = 'list-group-item flex-container flexGap5 interactable';\n"
        + "    floor.tabIndex = 0;\n"
        + "    floor.innerHTML = '<i class=\"fa-solid fa-images fa-fw\" aria-hidden=\"true\"></i><span>智库 · 最后一楼整楼生图</span>';\n"
        + "    floor.addEventListener('click', () => { const id = pcLastAiFloor(); if (id < 0) { toastr.info('还没有 AI 的回复', '智库 · 正文插图'); return; } void genFor(id); });\n"
        + "    item.after(floor);\n"
        + "    cleanups.push(() => floor.remove());");

    // 选张数的一排按钮（和纸页框一个样子）
    const CSS = '.pc-sel-c .pc-more-n{display:flex;margin-top:8px}'
        + '.pc-sel-c .pc-more-n button{flex:1;min-height:44px;margin:0;padding:0;border:1px solid var(--pc-ink-soft,#6e5a4d);border-left-width:0;border-radius:0;background:transparent;color:var(--pc-ink,#3a2a22);font:500 15px/1 var(--pc-font,serif);cursor:pointer;box-shadow:none;transition:background .15s,color .15s}'
        + '.pc-sel-c .pc-more-n button:first-child{border-left-width:1px;border-radius:6px 0 0 6px}'
        + '.pc-sel-c .pc-more-n button:last-child{border-radius:0 6px 6px 0}'
        + '.pc-sel-c .pc-more-n button[aria-pressed=true]{background:var(--pc-ink,#3a2a22);color:var(--pc-paper,#f4efe4)}';
    patch("    DOC.head.appendChild(markerStyle);cleanups.push(()=>markerStyle.remove());",
        "    markerStyle.textContent += " + JSON.stringify(CSS) + ";\n    DOC.head.appendChild(markerStyle);cleanups.push(()=>markerStyle.remove());");

    // ── 5. 人设：同名时按酒馆当前选中的 / 锁到这张卡的 ──
    patch("    if (locked && pu.personas?.[locked]) return 'user:' + locked;\n    const hit = Object.entries(pu.personas || {}).find(([, n]) => n === c.name1);",
        "    if (locked && pu.personas?.[locked]) return 'user:' + locked;\n"
        + "    // 酒馆当前选中的人设（打开锁到这张卡的聊天时酒馆会自动切过去）\n"
        + "    try { const sel = globalThis.document?.querySelector('#user_avatar_block .avatar-container.selected')?.getAttribute('data-avatar-id'); if (sel && pu.personas?.[sel]) return 'user:' + sel; } catch { /* 没有人设列表就往下找 */ }\n"
        + "    const same = Object.entries(pu.personas || {}).filter(([, n]) => n === c.name1);\n"
        + "    if (same.length > 1) {\n"
        + "        const card = c.groupId || c.characters?.[Number(c.characterId)]?.avatar;\n"
        + "        const tied = card && same.find(([id]) => pu.persona_descriptions?.[id]?.connections?.some(x => x?.id === card));\n"
        + "        if (tied) return 'user:' + tied[0];\n"
        + "        if (pu.default_persona && same.some(([id]) => id === pu.default_persona)) return 'user:' + pu.default_persona;\n"
        + "    }\n"
        + "    const hit = same[0];");
    return s;
}
