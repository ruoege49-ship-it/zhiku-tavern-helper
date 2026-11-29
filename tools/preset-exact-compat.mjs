import assert from 'node:assert/strict';
// 0.9.22：AI 功能套酒馆预设时照酒馆自己的发法来（IDE 这类伪装预设也能用）
//   ① 预设里「聊天中 @ 深度 N」的条目插进上下文里对应的深度（以前是按列表位置排，结构就变了），同深度按 order 从大到小、同 order 按 system / user / assistant 合并，和酒馆一样
//   ② 智库的指令和内容合成一条 user 消息放在「上下文」那一格（以前是一条 system + 一条 user，聊天记录中间突然多出 system 容易被认出来）
//   ③ 预设里的 {{lastUserMessage}} / {{lastChatMessage}} / {{lastMessage}} 换成智库这次要 AI 处理的内容，不再是聊天里最后一楼
//   ④ 预设设了「新聊天」提示就放在上下文最前面；开了「合并系统消息」就把连着的 system 合并
//   只对酒馆预设（含从文件导入的）生效；不套预设、智库自建预设照旧
export function applyPresetExactCompatibility(s) {
    const patch = (a, b) => { assert.equal(s.split(a).length, 2, a.slice(0, 90)); s = s.replace(a, () => b); };
    patch("        if (pr.identifier === 'chatHistory') { out.push({ id: 'ctx', n: '上下文', r: 'user', on: true, ctx: true }); continue; }",
        "        if (pr.identifier === 'chatHistory') { out.push({ id: 'ctx', n: '上下文', r: 'user', on: true, ctx: true, st: true, newChat: String(p.new_chat_prompt || ''), squash: !!p.squash_system_messages }); continue; }");
    patch("        out.push({ id: pr.identifier, n: pr.name || pr.identifier, r: pr.role || 'system', on: o.enabled !== false, t: String(pr.content || '') });\n    }\n    if (!out.some(e => e.ctx)) out.push({ id: 'ctx', n: '上下文', r: 'user', on: true, ctx: true });",
        "        const inChat = Number(pr.injection_position) === 1;\n"
        + "        out.push({ id: pr.identifier, n: pr.name || pr.identifier, r: pr.role || 'system', on: o.enabled !== false, t: String(pr.content || ''), ...(inChat ? { depth: Math.max(0, Number(pr.injection_depth) || 0), order: Number.isFinite(Number(pr.injection_order)) ? Number(pr.injection_order) : 100 } : {}) });\n"
        + "    }\n"
        + "    if (!out.some(e => e.ctx)) out.push({ id: 'ctx', n: '上下文', r: 'user', on: true, ctx: true, st: true, newChat: String(p?.new_chat_prompt || ''), squash: !!p?.squash_system_messages });");
    patch("    const ctx = SillyTavern.getContext(), sp = s => (ctx.substituteParams ? ctx.substituteParams(s) : s);\n    const out = [];\n    for (const e of ents) {\n        if (e.ctx) { out.push(...core); continue; }",
        "    const ctx = SillyTavern.getContext(), sp = s => (ctx.substituteParams ? ctx.substituteParams(s) : s);\n"
        + "    if (ents.some(e => e.ctx && e.st)) return pcStPresetMessages(ents, core, sp);\n"
        + "    const out = [];\n    for (const e of ents) {\n        if (e.ctx) { out.push(...core); continue; }");
    patch("/** 按选中的预设拼出要发的消息；智库的指令和内容放在「上下文」那一格 */",
        "/** 酒馆预设照酒馆的发法拼：深度注入、上下文里只有一条 user（智库的指令＋内容）、宏指向这次的内容 */\n"
        + "function pcStPresetMessages(ents, core, sp) {\n"
        + "    const ROLES = ['system', 'user', 'assistant'], role = r => ROLES.includes(r) ? r : 'system';\n"
        + "    const task = core[0].content, body = core[1].content;\n"
        + "    const bodyText = typeof body === 'string' ? body : (Array.isArray(body) ? body.filter(x => x?.type === 'text').map(x => x.text).join('\\n') : '');\n"
        + "    const input = [task, bodyText].filter(x => String(x || '').trim()).join('\\n\\n');\n"
        + "    const msg = typeof body === 'string' ? input : [{ type: 'text', text: input }, ...(Array.isArray(body) ? body.filter(x => x?.type !== 'text') : [])];\n"
        + "    const fill = t => sp(String(t || '').replace(/\\{\\{\\s*(?:lastUserMessage|lastChatMessage|lastMessage)\\s*\\}\\}/gi, () => input));\n"
        + "    const ctxE = ents.find(e => e.ctx);\n"
        + "    // 上下文：倒着排（最新在前），按深度把条目插进去，再倒回来——和酒馆一样\n"
        + "    let hist = [{ role: 'user', content: msg }];\n"
        + "    const inj = ents.filter(e => !e.ctx && e.on && Number.isFinite(e.depth));\n"
        + "    if (inj.length) {\n"
        + "        const rev = [...hist].reverse();\n"
        + "        let added = 0;\n"
        + "        const maxD = Math.max(...inj.map(e => e.depth));\n"
        + "        for (let d = 0; d <= maxD; d++) {\n"
        + "            const here = inj.filter(e => e.depth === d);\n"
        + "            if (!here.length) continue;\n"
        + "            const orders = [...new Set(here.map(e => e.order ?? 100))].sort((a, b) => b - a);\n"
        + "            for (const o of orders) {\n"
        + "                const group = here.filter(e => (e.order ?? 100) === o), msgs = [];\n"
        + "                for (const r of ROLES) {\n"
        + "                    const text = group.filter(e => role(e.r) === r).map(e => fill(e.t)).join('\\n').trim();\n"
        + "                    if (text) msgs.push({ role: r, content: text });\n"
        + "                }\n"
        + "                rev.splice(d + added, 0, ...msgs); added += msgs.length;\n"
        + "            }\n"
        + "        }\n"
        + "        hist = rev.reverse();\n"
        + "    }\n"
        + "    const nc = fill(ctxE?.newChat || '').trim();\n"
        + "    if (nc) hist.unshift({ role: 'system', content: nc, pcKeep: true });\n"
        + "    let out = [];\n"
        + "    for (const e of ents) {\n"
        + "        if (e.ctx) { out.push(...hist); continue; }\n"
        + "        if (!e.on || Number.isFinite(e.depth)) continue;\n"
        + "        const text = e.mark ? markText(e.mark) : fill(e.t);\n"
        + "        if (text.trim()) out.push({ role: role(e.r), content: text });\n"
        + "    }\n"
        + "    if (ctxE?.squash) {\n"
        + "        const sq = [];\n"
        + "        for (const m of out) {\n"
        + "            const last = sq.at(-1);\n"
        + "            if (m.role === 'system' && last?.role === 'system' && !m.pcKeep && !last.pcKeep && typeof last.content === 'string') last.content += '\\n' + m.content;\n"
        + "            else sq.push({ ...m });\n"
        + "        }\n"
        + "        out = sq;\n"
        + "    }\n"
        + "    return out.map(({ pcKeep, ...m }) => m);\n"
        + "}\n"
        + "/** 按选中的预设拼出要发的消息；智库的指令和内容放在「上下文」那一格 */");
    return s;
}
