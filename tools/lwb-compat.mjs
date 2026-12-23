import assert from 'node:assert/strict';
// 0.9.28：
// ① 和 LittleWhiteBox（小白X）的上下文摘要一起用（雷报的）：小白X 把摘要过的旧楼标成 is_system=true + xb_summary_hidden=true，
//    智库把它们当系统消息跳过了——双击生图说「对不上」、这一楼生图 / 画成漫画 / 楼层列表都没有这些楼。
//    现在小白X 摘要藏起来的正文照常算正文，真正的系统消息照旧跳过。
// ② 双击生图失败的提示分清原因，不再一律说「被显示正则改得太多」。
// ③ Recaptcha / 试用报错：看这个 key 对应的账号有没有订阅，分开说（没订阅 / 是 Opus 但这张图超了免费范围）。点数后面也写上订阅档。
export function applyLwbCompatibility(s) {
    const patch = (a, b) => { assert.equal(s.split(a).length, 2, 'anchor: ' + a.slice(0, 90)); s = s.replace(a, () => b); };
    // ① 所有 X.is_system 改成 pcSys(X)
    const re = /([A-Za-z_$][\w$]*(?:\[[^\]]+\])?)\.is_system\b/g;
    const n = (s.match(re) || []).length;
    assert.ok(n >= 20, 'is_system 用处 ' + n);
    // 写成内联判断（不加新函数，免得各处单独拆出来跑的代码找不到）：真的系统消息 = is_system 且不是小白X 摘要藏起来的
    const sys = x => `(${x}.name==="私人信息"||${x}.extra?.model==="私人信息"||Object.hasOwn(${x}.extra??{},"xiaobai_private_messages")||${x}.is_system&&${x}.xb_summary_hidden!==true&&${x}.extra?.xb_summary_hidden!==true)`;
    s = s.replace(re, (m0, x) => sys(x));
    // ② 双击失败原因
    patch(`        if(!floor||text.length<4||!Number.isInteger(id)||!msg||${sys('msg')}){button.hidden=true;snapshot=null;return false;}`,
        "        remember.why='';\n"
        + `        if(!floor||text.length<4||!Number.isInteger(id)||!msg||${sys('msg')}){remember.why=!floor||!Number.isInteger(id)?'floor':!msg?'nomsg':${sys('msg')}?'system':'short';button.hidden=true;snapshot=null;return false;}`);
    patch("        if(!location){button.hidden=true;snapshot=null;return false;}",
        "        if(!location){remember.why='nomatch';button.hidden=true;snapshot=null;return false;}");
    patch("        else if(selectionTextMap(text).normalized.length>=4)notify('这段在聊天原文里对不上（可能被显示正则改得太多），换一段试试');",
        "        else if(selectionTextMap(text).normalized.length>=4)notify({floor:'没认出这段在哪一楼（可能是别的插件画的界面），换一段试试',nomsg:'这一楼在聊天记录里找不到了，刷新一下再试',system:'这一楼是系统消息，不能生图',short:'这段太短了，换一段长一点的'}[remember.why]||'这段在聊天原文里对不上（可能被显示正则或别的插件改得太多），换一段试试');");
    // ③ 订阅档
    patch("    if (/recaptcha|trial generation/i.test(msg)) return '这张图要扣 Anlas，",
        "    if (/recaptcha|trial generation/i.test(msg) && pcAnlas?.raw && (Number(pcAnlas.raw.tier) === 0 || pcAnlas.raw.active === false)) return '这个 key 对应的 NovelAI 账号现在没有订阅（或者订阅过期了），NovelAI 把它当成试用，试用要在官网过人机验证，插件用不了。检查一下：key 是不是从订阅了的那个账号生成的（官网「账号设置」→「Get Persistent API Token」），订阅有没有到期。';\n"
        + "    if (/recaptcha|trial generation/i.test(msg)) return (Number(pcAnlas?.raw?.tier) >= 3 ? '账号是 Opus，但' : '') + '这张图要扣 Anlas，");
    patch("    return ` · 剩 ${n.toLocaleString()} 点`;",
        "    const tier = { 0: '没订阅', 1: 'Tablet', 2: 'Scroll', 3: 'Opus' }[Number(j?.tier)];\n"
        + "    return `${tier ? ' · ' + tier + (j?.active === false ? '（已过期）' : '') : ''} · 剩 ${n.toLocaleString()} 点`;");
    patch("    return `剩 <b>${a.anlas.toLocaleString()}</b> 点 Anlas${used}${q ? ` · <span class=\"pc-dim\">${q}</span>` : ''}`;",
        "    const tier = a.raw ? { 0: '没订阅', 1: 'Tablet', 2: 'Scroll', 3: 'Opus' }[Number(a.raw.tier)] : '';\n"
        + "    const tierTxt = tier ? (Number(a.raw.tier) === 0 || a.raw.active === false ? `<b style=\"color:var(--pc-danger,#9a3b2f)\">${tier === '没订阅' ? '这个 key 的账号没订阅' : tier + ' 已过期'}</b> · ` : `${tier} · `) : '';\n"
        + "    return `${tierTxt}剩 <b>${a.anlas.toLocaleString()}</b> 点 Anlas${used}${q ? ` · <span class=\"pc-dim\">${q}</span>` : ''}`;");
    return s;
}
