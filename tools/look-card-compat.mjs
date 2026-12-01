import assert from 'node:assert/strict';
// 0.9.27：
// ① 「按剧情更新样子」挪到角色页「这次聊天」下面单独一张卡「角色现在的样子」：每个开着的角色现在记的样子、
//    深色大按钮「按剧情更新样子」、「每 5 楼自动记」开关都在这张卡上（以前是一排小虚线按钮里的一个，找不到）。
//    酒馆左下魔棒菜单里也多一项「智库 · 按剧情更新角色样子」，不用打开智库就能点。
// ② 角色参考 / 氛围的小图裂开：新版酒馆上传图片返回的路径前面带 /，拼出来变成 //user/images/…，浏览器当成别的网站。
//    显示的地方统一去掉多余的斜杠（生图时读图本来就去掉了，所以参考本身是生效的）。
export function applyLookCardCompatibility(s) {
    const patch = (a, b, n = 1) => { assert.equal(s.split(a).length, n + 1, 'anchor: ' + a.slice(0, 90)); s = s.split(a).join(b); };
    // ① 卡片
    patch("${(t => t ? `<small style=\"color:var(--pc-accent,#7a5)\">现在：${esc(t)}</small>` : '')(C.storyLookText(x.char))}", '');
    patch("        ${chars.length ? `<button class=\"pc-pill dashed tiny\" data-act=\"storylook\">按剧情更新样子</button><button class=\"pc-pill tiny ${d.options.storyLookAuto ? 'on' : 'dashed'}\" data-act=\"storylookauto\">${d.options.storyLookAuto ? '✓ ' : ''}每 ${Math.max(1, Number(d.options.storyLookEvery) || 5)} 楼自动记</button>${chars.some(x => C.storyLook(x.char)) ? '<button class=\"pc-pill dashed tiny\" data-act=\"storylookclear\">清掉记下的样子</button>' : ''}` : ''}\n", '');
    patch("      ${chars.length ? '<div class=\"pc-hint\">「按剧情更新样子」读最近 12 楼，记下角色现在的发型、妆、衣服、伤这些变化（只记这个聊天），之后正文插图、漫画、聊天生图都按现在的样子画。自动记每次花一次 AI 请求；衣服固定的角色不会被换衣服。</div>' : ''}\n", '');
    patch("    </section>\n    <div class=\"pc-seg three pc-mt\">\n      <button class=\"${ui.castTab === 'char' ? 'on' : ''}\" data-act=\"casttab\" data-tab=\"char\">",
        "    </section>\n"
        + "    ${chars.length ? (() => {\n"
        + "        const on = chars.filter(x => x.on), every = Math.max(1, Number(d.options.storyLookEvery) || 5);\n"
        + "        return `<section class=\"pc-card pc-pad pc-mt\">\n"
        + "      <h2 class=\"pc-h2\" style=\"margin:0\">角色现在的样子</h2>\n"
        + "      <label class=\"pc-switch pc-mt-s\"><input type=\"checkbox\" data-storylookauto ${d.options.storyLookAuto ? 'checked' : ''}><span></span>按剧情自动记<small>开着时 AI 每回 ${every} 楼，把所有角色现在的发型、衣服、妆、伤一起记一次，插图、漫画、聊天生图都照现在的样子画。只记这个聊天；衣服固定的角色不会被换衣服。</small></label>\n"
        + "      ${on.map(x => `<div class=\"pc-row-between pc-mt-s\" style=\"gap:10px;align-items:flex-start\"><b style=\"white-space:nowrap\">${esc(x.char.name)}</b><span class=\"small ${C.storyLook(x.char) ? '' : 'pc-dim'}\" style=\"text-align:right\">${esc(C.storyLookText(x.char) || '还没记，按登记的外貌画')}</span></div>`).join('') || '<div class=\"pc-dim small pc-mt-s\">上面没有开着的角色</div>'}\n"
        + "      <button class=\"pc-btn dark pc-mt-s\" data-act=\"storylook\" style=\"width:100%\" ${on.length ? '' : 'disabled'}>现在就记一次</button>\n"
        + "      <div class=\"pc-row-between pc-mt-s\"><span class=\"pc-dim small\">AI 读最近 12 楼，所有角色一起记；每次花一次 AI 请求</span>${on.some(x => C.storyLook(x.char)) ? '<button class=\"pc-pill dashed tiny\" data-act=\"storylookclear\">清掉记下的</button>' : ''}</div>\n"
        + "    </section>`;\n"
        + "    })() : ''}\n"
        + "    <div class=\"pc-seg three pc-mt\">\n      <button class=\"${ui.castTab === 'char' ? 'on' : ''}\" data-act=\"casttab\" data-tab=\"char\">");
    // 魔棒菜单
    patch("    item.addEventListener('click', () => UI.openWindow());\n    menu.appendChild(item);\n    cleanups.push(() => item.remove());\n}",
        "    item.addEventListener('click', () => UI.openWindow());\n    menu.appendChild(item);\n    cleanups.push(() => item.remove());\n"
        + "    DOC.getElementById('pc-menu-look')?.remove();\n"
        + "    const look = DOC.createElement('div');\n"
        + "    look.id = 'pc-menu-look';\n"
        + "    look.className = 'list-group-item flex-container flexGap5 interactable';\n"
        + "    look.tabIndex = 0;\n"
        + "    look.innerHTML = '<i class=\"fa-solid fa-user-pen fa-fw\" aria-hidden=\"true\"></i><span>智库 · 按剧情更新角色样子</span>';\n"
        + "    look.addEventListener('click', async () => {\n"
        + "        toastr.info('AI 在读最近 12 楼…', '角色现在的样子', { timeOut: 2500 });\n"
        + "        try { const n = await __mod_chars.updateStoryLook(); toastr.success(`记好了（${n} 个角色），智库 → 角色里能看到`, '角色现在的样子', { timeOut: 3500 }); }\n"
        + "        catch (e) { toastr.error(String(e?.message || e), '角色现在的样子', { timeOut: 7000 }); }\n"
        + "    });\n"
        + "    item.after(look);\n"
        + "    cleanups.push(() => look.remove());\n"
        + "}");
    // 设置 → 正文自动插图 里也放这个开关
    patch("data-illmax value=\"${esc(d.options.illustMax ?? 1)}\"></label>` : ''}`);",
        "data-illmax value=\"${esc(d.options.illustMax ?? 1)}\"></label>` : ''}\n"
        + "      <label class=\"pc-switch pc-mt-s\"><input type=\"checkbox\" data-storylookauto ${d.options.storyLookAuto ? 'checked' : ''}><span></span>按剧情记住角色样子<small>AI 每回 ${Math.max(1, Number(d.options.storyLookEvery) || 5)} 楼，把所有角色现在的发型、衣服、妆、伤一起记一次，插图、漫画照现在的样子画。每次多花一次 AI 请求；记下的在 角色 页能看、能清掉。</small></label>`);");
    patch("    if (el.dataset.bindGroup || el.dataset.bindArtist || el.dataset.tparam) { commit(); return; }",
        "    if (el.dataset.storylookauto !== undefined) {\n"
        + "        d.options.storyLookAuto = el.checked; commit();\n"
        + "        if (el.checked) {\n"
        + "            toastr.info('开了：先按最近的剧情记一次，之后 AI 每回 ' + Math.max(1, Number(d.options.storyLookEvery) || 5) + ' 楼自动记', '角色现在的样子', { timeOut: 3500 });\n"
        + "            C.updateStoryLook().then(n => { toastr.success(`记好了（${n} 个角色）`, '角色现在的样子', { timeOut: 2500 }); render(); }).catch(e => toastr.warning(String(e?.message || e), '角色现在的样子', { timeOut: 6000 }));\n"
        + "        } else toastr.info('关了，不再自动记；已经记下的还在用', '角色现在的样子', { timeOut: 2500 });\n"
        + "        return;\n"
        + "    }\n"
        + "    if (el.dataset.bindGroup || el.dataset.bindArtist || el.dataset.tparam) { commit(); return; }");
    // ② 小图路径
    patch("<img src=\"${esc('/' + r.path)}\" alt=\"\">", "<img src=\"${esc('/' + String(r.path || '').replace(/^\\/+/, ''))}\" alt=\"\">", 2);
    patch("<img src=\"${esc('/' + g.refs[0].path)}\" alt=\"\" loading=\"lazy\">", "<img src=\"${esc('/' + String(g.refs[0].path || '').replace(/^\\/+/, ''))}\" alt=\"\" loading=\"lazy\">");
    patch("const u = v && (v.path ? '/' + v.path : v.thumb);", "const u = v && String(v.path ? '/' + v.path : v.thumb || '').replace(/^\\/{2,}/, '/');");
    patch("<img src=\"${esc(v.path ? '/' + v.path : v.thumb)}\" alt=\"\">", "<img src=\"${esc(String(v.path ? '/' + v.path : v.thumb || '').replace(/^\\/{2,}/, '/'))}\" alt=\"\">");
    patch("path: '', thumb: path ? '/' + path : '',", "path: '', thumb: path ? '/' + String(path).replace(/^\\/+/, '') : '',");
    return s;
}
