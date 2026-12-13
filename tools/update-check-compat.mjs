import assert from 'node:assert/strict';
// 0.9.30：版本提醒——
// ① 扩展文件已经更新了、页面还在跑旧的（浏览器缓存）：一打开就提醒「彻底关掉重开 / 清缓存」，不关不消失
// ② GitHub 上有新版：提醒去「扩展 → 管理扩展」更新（6 小时查一次，同一个新版一天最多提醒一次；连不上 GitHub 就不提醒）
// ③ 智库自己弹的报错标题后面带上版本号（比如「生成失败 · v0.9.30」），截图一看就知道是不是旧版
export function applyUpdateCheckCompatibility(s) {
    const patch = (a, b) => { assert.equal(s.split(a).length, 2, 'anchor: ' + a.slice(0, 90)); s = s.replace(a, () => b); };
    patch("                toastr[lv] = (msg, title, ...rest) => { try { if (mine(new Error().stack)) globalThis.__zkLog?.(lv === 'error' ? '报错' : '提醒', `${title ? title + '：' : ''}${msg}`); } catch { /* 不管 */ } return orig(msg, title, ...rest); };",
        "                toastr[lv] = (msg, title, ...rest) => { let me = false; try { me = mine(new Error().stack); if (me) globalThis.__zkLog?.(lv === 'error' ? '报错' : '提醒', `${title ? title + '：' : ''}${msg}`); } catch { /* 不管 */ } if (me && lv === 'error' && typeof title === 'string' && title && !title.includes(' · v')) title = `${title} · v${globalThis.__PC_VERSION || ''}`; return orig(msg, title, ...rest); };");
    patch("    E.applyBindingOnChatChange();\n",
        "    E.applyBindingOnChatChange();\n    setTimeout(() => { void pcUpdateCheck(); }, 4000);\n");
    patch("async function start() {",
        "/** 0.9.30：版本号比大小（0.9.10 > 0.9.9） */\n"
        + "function pcNewer(a, b) { const x = String(a || '').split('.').map(Number), y = String(b || '').split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; } return false; }\n"
        + "/** 0.9.30：还在用旧缓存 / GitHub 上有新版 时提醒 */\n"
        + "async function pcUpdateCheck() {\n"
        + "    const cur = String(globalThis.__PC_VERSION || '');\n"
        + "    if (!cur) return;\n"
        + "    const self = (new Error().stack || '').match(/((?:https?|file):\\/\\/[^\\s)]+?runtime\\.js)/)?.[1];\n"
        + "    try {\n"
        + "        if (self) {\n"
        + "            const r = await fetch(new URL('manifest.json', self), { cache: 'no-store' });\n"
        + "            const v = r.ok ? (await r.json())?.version : '';\n"
        + "            if (v && pcNewer(v, cur)) { toastr.warning(`智库已经更新到 ${v}，但页面还在用旧的 ${cur}（浏览器缓存）。把酒馆页面彻底关掉再打开；手机上最好再清一下浏览器缓存。`, '智库 · 还在用旧版', { timeOut: 0, extendedTimeOut: 0, closeButton: true }); return; }\n"
        + "        }\n"
        + "    } catch { /* 查不到就算了 */ }\n"
        + "    try {\n"
        + "        const KEY = 'zk_update_check';\n"
        + "        let last = {}; try { last = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { last = {}; }\n"
        + "        if (!last.at || Date.now() - last.at > 6 * 3600e3) {\n"
        + "            const r = await fetch('https://raw.githubusercontent.com/ruoege49-ship-it/zhiku-tavern-helper/main/manifest.json', { cache: 'no-store' });\n"
        + "            if (r.ok) { last = { ...last, at: Date.now(), v: (await r.json())?.version || last.v }; try { localStorage.setItem(KEY, JSON.stringify(last)); } catch {} }\n"
        + "        }\n"
        + "        if (last.v && pcNewer(last.v, cur) && !(last.told === last.v && Date.now() - (last.toldAt || 0) < 24 * 3600e3)) {\n"
        + "            toastr.info(`智库有新版 ${last.v}（你现在是 ${cur}）。去酒馆「扩展 → 管理扩展」更新智库，更新完把酒馆页面关掉重开。`, '智库 · 有新版', { timeOut: 15000, closeButton: true });\n"
        + "            try { localStorage.setItem(KEY, JSON.stringify({ ...last, told: last.v, toldAt: Date.now() })); } catch {}\n"
        + "        }\n"
        + "    } catch { /* 连不上 GitHub 就不提醒 */ }\n"
        + "}\n"
        + "async function start() {");
    return s;
}
