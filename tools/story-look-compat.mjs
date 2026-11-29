import assert from 'node:assert/strict';
// 0.9.23：
// ① 角色「按剧情记住样子」：每个聊天单独记角色现在的发型、妆、衣服、身上的变化，正文插图 / 漫画 / 聊天生图都带上
// ② 正文模型自己写的生图标记里没用 $名字$（被别的预设要求写成纯标签）：Character 段里提到了登记的名字，也认成那个角色，带上角色页的外貌
// ③ 漫画人物数照剧情来（告诉 AI 在场的都画、整页最多 6 个），超出 6 个的不再丢掉，写进画面描述
export function applyStoryLookCompatibility(s) {
    const patch = (a, b, n = 1) => { assert.equal(s.split(a).length, n + 1, a.slice(0, 90)); s = s.split(a).join(b); };

    // ───── ① 按剧情记住样子 ─────
    patch("        chatCast: {},     // 聊天 id -> { 角色 key: 开/关 }",
        "        chatCast: {},     // 聊天 id -> { 角色 key: 开/关 }\n        chatLook: {},     // 0.9.23：聊天 id -> { 角色 key: 按剧情记下的样子 { add:[{en,zh,k}], drop:[en], note, at } }\n        chatLookAt: {},   // 0.9.23：聊天 id -> 上次按剧情记样子时聊天有几楼");
    patch("    if (c.outfitMode === 'fixed' && !nude) parts.push(tagText(currentOutfit(c)?.tags));\n    return parts.filter(Boolean).join(', ');",
        "    if (c.outfitMode === 'fixed' && !nude) parts.push(tagText(currentOutfit(c)?.tags));\n    return applyStoryLook(c, parts.filter(Boolean).join(', '), { nude });");
    patch("// ───────────── 提示词 ─────────────",
        "// ───────────── 0.9.23：按剧情记住样子 ─────────────\n"
        + "const LOOK_NORM = t => String(t || '').trim().toLowerCase().replace(/_/g, ' ').replace(/\\s+/g, ' ');\n"
        + "/** 这次聊天里这个角色按剧情记下的样子 */\n"
        + "function storyLook(c) {\n"
        + "    try { const id = chatId(), l = id && c?.key ? getData().chatLook?.[id]?.[c.key] : null; return l && ((l.add || []).length || (l.drop || []).length) ? l : null; } catch { return null; }\n"
        + "}\n"
        + "/** 把记下的样子盖到外貌上：去掉 drop 里的，加上 add 里的。衣服固定的角色不加剧情里的衣服；这张图是裸的也不加衣服 */\n"
        + "function applyStoryLook(c, text, { nude = false } = {}) {\n"
        + "    const l = storyLook(c);\n"
        + "    if (!l) return text;\n"
        + "    const drop = new Set((l.drop || []).map(LOOK_NORM));\n"
        + "    const kept = String(text || '').split(',').map(x => x.trim()).filter(x => x && !drop.has(LOOK_NORM(x)));\n"
        + "    const have = new Set(kept.map(LOOK_NORM));\n"
        + "    for (const t of l.add || []) {\n"
        + "        const en = String(t?.en || '').trim();\n"
        + "        if (!en || have.has(LOOK_NORM(en))) continue;\n"
        + "        if (t.k === 'outfit' && (nude || c.outfitMode === 'fixed')) continue;\n"
        + "        kept.push(en); have.add(LOOK_NORM(en));\n"
        + "    }\n"
        + "    return kept.join(', ');\n"
        + "}\n"
        + "/** 角色页上显示的一句话 */\n"
        + "function storyLookText(c) {\n"
        + "    const l = storyLook(c);\n"
        + "    if (!l) return '';\n"
        + "    return String(l.note || '').trim() || [...(l.add || []).map(t => t.zh || t.en), ...(l.drop || []).map(t => '不再 ' + t)].filter(Boolean).join('、');\n"
        + "}\n"
        + "function clearStoryLook(key) {\n"
        + "    const d = getData(), id = chatId();\n"
        + "    if (!id || !d.chatLook?.[id]) return;\n"
        + "    if (key) delete d.chatLook[id][key]; else delete d.chatLook[id];\n"
        + "    commit();\n"
        + "}\n"
        + "let lookBusy = null;\n"
        + "/** 读最近的剧情，更新这次聊天里开着的角色现在的样子。一次请求管所有人 */\n"
        + "async function updateStoryLook({ floors = 12 } = {}) {\n"
        + "    if (lookBusy) return lookBusy;\n"
        + "    lookBusy = (async () => {\n"
        + "        const id = chatId();\n"
        + "        if (!id) throw new Error('现在没有打开聊天');\n"
        + "        const cast = currentCast().filter(x => x.on && x.group === 'char');\n"
        + "        if (!cast.length) throw new Error('这次聊天里没有开着的角色');\n"
        + "        const chat = ctx().chat || [];\n"
        + "        const story = chat.slice(Math.max(0, chat.length - floors)).filter(m => !m.is_system).map(m => `${m.name}: ${imageStoryText(m.mes) || String(m.mes || '').replace(/<[^>]+>/g, '')}`).join('\\n\\n').slice(-12000);\n"
        + "        if (!story.trim()) throw new Error('这次聊天还没有剧情');\n"
        + "        const d = getData(), mine = (d.chatLook ||= {})[id] ||= {};\n"
        + "        const who = cast.map(x => {\n"
        + "            const ch = x.char, old = mine[x.key];\n"
        + "            return `- ${ch.name}${ch.aliases ? '（也叫 ' + ch.aliases + '）' : ''}\\n  登记的外貌：${lookTags(ch) || '（没写）'}\\n  衣服：${ch.outfitMode === 'fixed' ? '固定 ' + (tagText(currentOutfit(ch)?.tags) || '') : '跟剧情'}`\n"
        + "                + (old ? `\\n  之前记下的变化：加 ${(old.add || []).map(t => t.en).join(', ') || '无'}；去掉 ${(old.drop || []).join(', ') || '无'}` : '');\n"
        + "        }).join('\\n');\n"
        + "        const system = '你在帮画图记住角色现在的样子。读下面的剧情，找出每个角色和「登记的外貌」比，现在有哪些会持续一段时间的变化：剪了 / 染了 / 扎起来的头发，妆容，换上的衣服鞋子和配饰，身上的伤、绷带、纹身，弄湿弄脏，怀孕、长高之类。'\n"
        + "            + '只记剧情里写明了的，没写的别编；一时的表情、动作、姿势、脸红不算。之前记下的变化如果剧情里还成立就接着写上，已经变回去或者换掉了就别写。'\n"
        + "            + '\\n\\n只输出 JSON：{\"characters\":[{\"name\":\"角色名（照给的写）\",\"add\":[{\"en\":\"英文 Danbooru 标签\",\"zh\":\"中文\",\"k\":\"outfit 或 look\"}],\"drop\":[\"登记的外貌里现在不对的英文标签，原样抄\"],\"note\":\"一句中文说明现在的样子\"}]}。'\n"
        + "            + '衣服鞋子配饰的 k 写 outfit，其他写 look。每个给出的角色都要写；没有变化的写空数组。';\n"
        + "        const user = `角色：\\n${who}\\n\\n剧情（最近 ${floors} 楼）：\\n${story}`;\n"
        + "        const raw = await T.askLLM(system, user, { fn: 'look', maxTokens: 2000 });\n"
        + "        const j = T.pickJson(raw);\n"
        + "        const list = Array.isArray(j?.characters) ? j.characters : [];\n"
        + "        if (!list.length) throw new Error('AI 没按格式回，这次没记下');\n"
        + "        let n = 0;\n"
        + "        for (const p of list) {\n"
        + "            const nm = String(p?.name || '').trim();\n"
        + "            const row = cast.find(x => x.char.name === nm) || cast.find(x => nm && (namesOf(x.char).some(a => nm.includes(a) || a.includes(nm))));\n"
        + "            if (!row) continue;\n"
        + "            const add = (Array.isArray(p.add) ? p.add : []).map(t => ({ en: String(t?.en || '').replace(/_/g, ' ').trim(), zh: String(t?.zh || '').trim(), k: t?.k === 'outfit' ? 'outfit' : 'look' })).filter(t => t.en && !T.hasChinese(t.en)).slice(0, 24);\n"
        + "            const base = new Set(String(lookTags(row.char) || '').split(',').map(LOOK_NORM));\n"
        + "            const drop = (Array.isArray(p.drop) ? p.drop : []).map(t => String(t || '').replace(/_/g, ' ').trim()).filter(t => base.has(LOOK_NORM(t))).slice(0, 12);\n"
        + "            if (add.length || drop.length) mine[row.key] = { add, drop, note: String(p.note || '').trim().slice(0, 80), at: chat.length };\n"
        + "            else delete mine[row.key];\n"
        + "            n++;\n"
        + "        }\n"
        + "        (d.chatLookAt ||= {})[id] = chat.length;\n"
        + "        commit();\n"
        + "        return n;\n"
        + "    })();\n"
        + "    try { return await lookBusy; } finally { lookBusy = null; }\n"
        + "}\n"
        + "/** 开了「每 5 楼自动记」：AI 回完一楼后看看要不要记。第一次打开某个聊天只记个起点，不去读以前的 */\n"
        + "async function autoStoryLook() {\n"
        + "    const d = getData(), o = d.options || {};\n"
        + "    if (!o.storyLookAuto) return;\n"
        + "    const id = chatId(), len = (ctx().chat || []).length;\n"
        + "    if (!id) return;\n"
        + "    const at = d.chatLookAt?.[id];\n"
        + "    if (at == null || at > len) { (d.chatLookAt ||= {})[id] = len; commit({ silent: true }); return; }\n"
        + "    if (len - at < Math.max(1, Number(o.storyLookEvery) || 5)) return;\n"
        + "    if (!currentCast().some(x => x.on && x.group === 'char')) return;\n"
        + "    try { const n = await updateStoryLook(); if (n) globalThis.__zkLog?.('按剧情记样子', `记了 ${n} 个角色`); }\n"
        + "    catch (e) { globalThis.__zkLog?.('按剧情记样子没成', String(e?.message || e)); }\n"
        + "}\n"
        + "\n// ───────────── 提示词 ─────────────");
    patch("findOutfit, giveOutfit, deleteOutfit };\n})();",
        "findOutfit, giveOutfit, deleteOutfit, storyLook, storyLookText, clearStoryLook, updateStoryLook, autoStoryLook };\n})();");
    patch("        setTimeout(() => { void illustAfter(Number(id)).catch(e => console.warn('[智库] 自动插图', e)); }, 0);",
        "        setTimeout(() => { void illustAfter(Number(id)).catch(e => console.warn('[智库] 自动插图', e)); }, 0);\n        setTimeout(() => { try { if (typeof __mod_chars !== 'undefined') void __mod_chars.autoStoryLook?.()?.catch?.(e => console.warn('[智库] 按剧情记样子', e)); } catch { /* 记不了就算了 */ } }, 1500);");
    // 角色页：每个人下面显示现在的样子；按钮
    patch("'还没写外貌，点这里写'}</small></span></button>",
        "'还没写外貌，点这里写'}</small>${(t => t ? `<small style=\"color:var(--pc-accent,#7a5)\">现在：${esc(t)}</small>` : '')(C.storyLookText(x.char))}</span></button>");
    patch("<button class=\"pc-pill dashed tiny\" data-act=\"castpreview\">查看候选角色外貌</button>\n      </div>",
        "<button class=\"pc-pill dashed tiny\" data-act=\"castpreview\">查看候选角色外貌</button>\n"
        + "        ${chars.length ? `<button class=\"pc-pill dashed tiny\" data-act=\"storylook\">按剧情更新样子</button><button class=\"pc-pill tiny ${d.options.storyLookAuto ? 'on' : 'dashed'}\" data-act=\"storylookauto\">${d.options.storyLookAuto ? '✓ ' : ''}每 ${Math.max(1, Number(d.options.storyLookEvery) || 5)} 楼自动记</button>${chars.some(x => C.storyLook(x.char)) ? '<button class=\"pc-pill dashed tiny\" data-act=\"storylookclear\">清掉记下的样子</button>' : ''}` : ''}\n"
        + "      </div>\n"
        + "      ${chars.length ? '<div class=\"pc-hint\">「按剧情更新样子」读最近 12 楼，记下角色现在的发型、妆、衣服、伤这些变化（只记这个聊天），之后正文插图、漫画、聊天生图都按现在的样子画。自动记每次花一次 AI 请求；衣服固定的角色不会被换衣服。</div>' : ''}");
    patch("        case 'castpreview': ui.castPreview = !ui.castPreview; render(); return true;",
        "        case 'castpreview': ui.castPreview = !ui.castPreview; render(); return true;\n"
        + "        case 'storylook': {\n"
        + "            if (el.disabled) return true;\n"
        + "            el.disabled = true; el.textContent = 'AI 在读剧情…';\n"
        + "            try { const n = await C.updateStoryLook(); toastr.success(`记好了（${n} 个角色）`, '角色', { timeOut: 2500 }); }\n"
        + "            catch (e) { toastr.error(String(e?.message || e), '按剧情更新样子', { timeOut: 7000 }); }\n"
        + "            render(); return true;\n"
        + "        }\n"
        + "        case 'storylookauto': d.options.storyLookAuto = !d.options.storyLookAuto; commit(); toastr.info(d.options.storyLookAuto ? `开了：AI 每回 ${Math.max(1, Number(d.options.storyLookEvery) || 5)} 楼就按剧情记一次样子（从现在开始算）` : '关了自动记样子', '角色', { timeOut: 3000 }); return true;\n"
        + "        case 'storylookclear': C.clearStoryLook(); toastr.info('清掉了，按登记的外貌画', '角色', { timeOut: 2000 }); return true;");

    // ───── ② 正文标记里没写 $名字$ 也认出登记的角色 ─────
    patch("function resolveImageCharacters(prompt, roster) {",
        "/** 0.9.23：Character 段里没写 $名字$，但提到了一个登记的（开着的）角色名字：当成 $名字$，外貌照角色页补 */\n"
        + "function pcNameToken(value, roster) {\n"
        + "    const v = String(value || '');\n"
        + "    if (v.includes('$') || !Array.isArray(roster)) return v;\n"
        + "    const reEsc = t => t.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&');\n"
        + "    const hits = [];\n"
        + "    for (const row of roster) {\n"
        + "        if (!row?.on || !row.char) continue;\n"
        + "        for (const n of imageCharacterNames(row.char)) {\n"
        + "            const name = String(n || '').trim(), latin = /^[\\x00-\\x7f]+$/.test(name);\n"
        + "            if (!name || name.includes('$') || (latin ? name.length < 3 : name.length < 2)) continue;\n"
        + "            const re = latin ? new RegExp('(^|[^A-Za-z0-9_])' + reEsc(name) + '(?![A-Za-z0-9_])', 'i') : new RegExp(reEsc(name));\n"
        + "            if (re.test(v)) { hits.push({ row, name, re }); break; }\n"
        + "        }\n"
        + "    }\n"
        + "    if (new Set(hits.map(h => h.row)).size !== 1) return v;\n"
        + "    const h = hits[0];\n"
        + "    const rest = v.split(',').map(t => t.trim()).filter(t => t && !h.re.test(t)).join(', ');\n"
        + "    return '$' + h.name + '-sfw-upperbody$' + (rest ? ', ' + rest : '');\n"
        + "}\n"
        + "function resolveImageCharacters(prompt, roster) {");
    patch("            const prefix = parsePart(value, uc, center);",
        "            const prefix = parsePart(pcNameToken(value, roster), uc, center);");

    // ───── ③ 漫画人物数照剧情来 ─────
    patch("        + `\\n分格：${COMIC_LAYOUT_HINT[layout] || COMIC_LAYOUT_HINT.vary}`",
        "        + `\\n人物：照剧情来，这一页剧情里在场、看得见的人都画进去，不在场的别硬加；整页所有格子里的 @character 加起来最多 6 个（NovelAI 一张图最多分 6 个人，同一个人出现在几格就算几个）。超出的（路人、背景里的人）不写 @character，直接写进那一格的 @panel 描述。`\n"
        + "        + `\\n分格：${COMIC_LAYOUT_HINT[layout] || COMIC_LAYOUT_HINT.vary}`");
    // 超过 6 个：多出来的写进画面描述，不丢
    patch("            chars.push({ panel: p.id, id: c.id, positive, negative: String(c.negative || '').trim(), ...(data.manual && c.center ? { center: c.center } : {}) });\n        }\n    }",
        "            chars.push({ panel: p.id, id: c.id, positive, negative: String(c.negative || '').trim(), ...(data.manual && c.center ? { center: c.center } : {}) });\n        }\n    }\n"
        + "    // 0.9.23：NovelAI 一张图最多分 6 个人，多出来的写进画面描述一起画（以前直接丢掉）\n"
        + "    if (chars.length > 6) for (const c of chars.splice(6)) pieces.push(splitText(c.positive));");
    return s;
}
