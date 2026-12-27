import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

export function buildDesk(source) {
    const replace = (anchor, value) => {
        assert(source.includes(anchor), 'Missing desk anchor: ' + anchor);
        source = source.replace(anchor, () => value);
    };
    replace('<button class="pc-add" data-act="register"', '<button type="button" class="pc-bulk-add" data-act="bulkadd">批量导入</button><button class="pc-add" data-act="register"');
    replace("case 'register': openRegister();", "case 'bulkadd': openLibraryImport(); break; case 'register': openRegister();");
    replace('async function openRegister() {',read('import.js')+'\nasync function openRegister() {');
    // Register both prompts together. A negative belongs to the string, never the artist.
    replace('添加画师 / 画师组</h3>', '添加画师串</h3>');
    replace('画师串（一位画师就存成单个画师，两位以上存成画师组）', '正面词');
    replace('从生图页的正面提示词里取', '从生图页提取画师');
    replace('<label class="pc-label" for="pc-reg-name">名字（画师组用）</label>', `<label class="pc-label" for="pc-reg-neg">负面词</label>
      <textarea id="pc-reg-neg" class="pc-textarea mono" rows="2" placeholder="可选，如 watermark, lowres"></textarea>
      <details class="pc-reg-more"><summary>名称与备注<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg></summary>
      <label class="pc-label" for="pc-reg-name">名称</label>`);
    const note = '<input id="pc-reg-note" class="pc-input" placeholder="适合什么题材…">';
    const footer = source.match(/<input id="pc-reg-note"[^>]*>\s*<div class="pc-actions"><button class="pc-btn" data-m="cancel">算了/);
    assert(footer, 'Missing register footer');
    replace(footer[0], footer[0].replace(note,note+'</details>').replace('算了','取消'));
    replace("const ref = M.createFromString(d, { name: box.querySelector('#pc-reg-name').value.trim(), text, note:", `const name = box.querySelector('#pc-reg-name').value.trim();
            const neg = box.querySelector('#pc-reg-neg').value.trim();
            if (!text.trim()) { box.querySelector('#pc-reg-text').focus(); toastr.warning('请先填写正面词', '添加'); return; }
            const ref = M.createFromString(d, { name, text, neg, forceGroup: !!name, note:`);
    replace('const g = Object.values(d.groups).find(g => norm(M.ticketString(d,', "const g = Object.values(d.groups).find(g => (u.neg === undefined || String(g.neg || '').trim() === u.neg) && norm(M.ticketString(d,");
    replace('start: () => __mod_script_entry.start(),', 'start: update => { pcManualUpdate = update; return __mod_script_entry.start(); },');
    replace('const __mod_ui = (() => {','let pcManualUpdate;\nconst __mod_ui = (() => {');
    replace('去酒馆「扩展 → 管理扩展」更新智库，更新完把酒馆页面关掉重开。','打开智库设置，点右上角「快速更新」。');
    replace('画师串（可以直接改）</label>', '正面词</label>');
    replace('从${esc(from)}单个画师里随机抽${ui.search.trim() ? \'（只抽搜索出来的）\' : \'\'}，共 ${poolSize} 位，跳过拉黑的。换上面的标签就能换抽取范围。', '${esc(from)}画师${ui.search.trim() ? \'（搜索结果）\' : \'\'} 中可抽 ${poolSize} 位');
    replace('每位画师随机给 0.8～1.3 的权重','0.8～1.3');
    replace('data-mk="save">存成画师组','data-mk="save">保存');
    replace("const ta = box.querySelector('#pc-mk-text');","desk.maker(box);\n    const ta = box.querySelector('#pc-mk-text');");
    const makerName = '<label class="pc-field pc-mt-s"><span>名字（不填就用前两位画师的名字）</span><input id="pc-mk-name" value=""></label>';
    replace(makerName, `<label class="pc-label" for="pc-mk-neg">负面词</label>
      <textarea id="pc-mk-neg" class="pc-textarea mono" rows="2" placeholder="可选，如 watermark, lowres"></textarea>
      <label class="pc-field"><span>名称</span><input id="pc-mk-name" placeholder="默认使用前两位画师名"></label>`);
    replace("text: textNow });","text: textNow, neg: box.querySelector('#pc-mk-neg').value.trim(), forceGroup: true });");
    replace('data-mk="copy">复制</button>', 'data-mk="copy">复制正面</button>');
    replace('存并设为正文画师串</button>', '保存并使用</button>');
    replace('<div class="pc-row-between pc-mt-s"><span class="pc-dim small">一次抽好多串去测</span>', '<details class="pc-reg-more"><summary>批量抽取</summary><div class="pc-row-between pc-mt-s">');
    replace('串，放进批量生成例图去测</button>', '串，批量生成例图</button></details>');
    // Filling from the library must not reduce distinct tickets to a deduplicated list of tags.
    replace(".map(g => M.ticketString(d, { type: 'group', id: g.id })).filter(t => t && !M.bannedIn(d, t).length) : [];",
        ".map(g => ({ ref: { type:'group', id:g.id }, text:M.ticketString(d,{type:'group',id:g.id}), name:g.name })).filter(u => u.text && !M.bannedIn(d, u.text).length) : [];");
    replace("ui.batch.text = [...groups, ...arts.map(a => a.tag.replace(/^artist:/, ''))].join('\\n');",
        `ui.batch.text = [...groups.map(u => u.text), ...arts.map(a => a.tag.replace(/^artist:/, ''))].join('\\n');
                ui.batch.libraryInput = { text:ui.batch.text, units:[...groups,...arts.map(a=>({ref:{type:'artist',id:a.id},tag:a.tag}))] };`);
    replace('function batchUnits(d, text) {', `function batchUnits(d, text) {
    const input = typeof ui !== 'undefined' && ui.batch?.libraryInput;
    if (input && input.text === text) return input.units.filter(u=>M.resolveTicket(d,u.ref) && !M.bannedIn(d,M.ticketString(d,u.ref)).length);`);
    replace("function findUnit(d, u) {","function findUnit(d, u) {\n    if (u.ref) return u.ref;");
    replace("const pcBanLines = M.parseBatchLines(ui.batch.text).length - list.length;", "const pcBanLines = (ui.batch.libraryInput?.text === ui.batch.text ? ui.batch.libraryInput.units : M.parseBatchLines(ui.batch.text)).length - list.length;");
    replace("if (el.dataset.bind === 'batch.text') { const w", "if (el.dataset.bind === 'batch.text') { delete ui.batch.libraryInput; const w");
    replace('ui.batch.text = lines.map(', 'delete ui.batch.libraryInput; ui.batch.text = lines.map(');
    replace('ui.batch.text = g.members.map(', 'delete ui.batch.libraryInput; ui.batch.text = g.members.map(');
    replace("function findTicketForString(data, text) {","function findTicketForString(data, text, neg) {");
    replace('const want = sig(members);', `const want = sig(members);
    const tags = str => String(str || '').toLowerCase().split(/[,\\n]/).map(t=>t.trim()).filter(Boolean);
    const have = new Set(tags(text));
    let best = null, score = -1;`);
    replace("if (sig(ms) === want) return { type: 'group', id: g.id };", `if (sig(ms) !== want || (neg !== undefined && String(g.neg || '').trim() !== String(neg || '').trim())) continue;
        const extra = tags(g.extra);
        if (extra.length > score && extra.every(t=>have.has(t))) {
            best = { type: 'group', id: g.id };
            score = extra.length;
        }`);
    replace("if (members.length === 1) {\n        const a = findArtistByTag(data, members[0].tag);", "if (best) return best;\n    if (members.length === 1) {\n        const a = findArtistByTag(data, members[0].tag);");
    replace("studioSource() || M.findTicketForString(d, ui.studio.pos);","studioSource() || M.findTicketForString(d, ui.studio.pos, ui.studio.neg);");
    const nav = source.match(/const PC_NAV_ALL = .*?;/)[0];
    replace(nav, "const PC_NAV_ALL = [['studio', '生图'], ['book', '画师库'], ['comic', '漫画'], ['cast', '角色'], ['vibe', '氛围'], ['lobby', '共享'], ['excerpt', '摘要'], ['comfy', 'ComfyUI'], ['video', '视频']];");
    const picker = source.match(/function openSwitcher\([^]*?\n\}/)[0];
    replace(picker,read('switcher.js'));
    const ui = 'const __mod_ui = (() => {';
    const files = ['layout.js','library.js','plans.js','editor.js','studio.js'];
    replace(ui,ui+'\nconst desk = (() => {\n'+files.map(read).join('\n')+`
return {
    maker(box) {
        for (const [act,icon,title,selector] of [
            ['close','close','关闭','h3'],['again','shuffle','再随机一次','label[for=pc-mk-text]'],['copy','copy','复制正面词','label[for=pc-mk-text]']
        ]) {
            const btn=box.querySelector('[data-mk='+act+']');
            if(!btn) continue;
            const el=box.querySelector(selector);
            if(!el.parentElement.classList.contains('pc-maker-row')){
                const row=document.createElement('div');
                row.className='pc-maker-row';
                el.before(row);row.append(el);
            }
            tool9(btn,icon,title);
            el.parentElement.append(btn);
        }
    },
    mount(root,ui,d,M,E,save) {
        refine(root,ui,d);
        if(ui.view==='studio')studio44(root.querySelector('.pc-page'),ui);
        toolbar11(root,d,M,E,save);
        if(ui.view==='settings') simpleSetup(root.querySelector('.pc-page'),d,save);
    },
    svg:svg9, tool:tool9,
    settingsTab:key=>settingGroups.findIndex(group=>group.slice(1).includes(key)),
    comic:comic9
};
})();
`);
    const body = "    const nb = root.querySelector('.pc-body');";
    replace(body,`    const classic = N.settings().classicLayout === true;
    const layoutCss = DOC.getElementById('pc-desk-layout');
    if (layoutCss) layoutCss.disabled = classic;
    root.classList.toggle('pc-classic',classic);
    if (!classic) desk.mount(root,ui,d,M,E,()=>commit());\n`+body);
    const comic = 'if (cs) globalThis.__zhikuComic?.openStudio?.(cs);';
    replace(comic,comic+" if (!classic) desk.comic(root.querySelector('.pc-page'));");
    const style = '    DOC.head.appendChild(style);';
    replace(style, `    style.textContent += '#pc-root,#pc-root *,.pc-modal-backdrop *,.pc-sheet-backdrop *{scrollbar-width:none!important}#pc-root::-webkit-scrollbar,#pc-root *::-webkit-scrollbar,.pc-modal-backdrop *::-webkit-scrollbar,.pc-sheet-backdrop *::-webkit-scrollbar{display:none!important}';
${style}
    style.textContent += '#pc-root.pc-classic .pc-nav{display:flex!important;overflow-x:auto;gap:6px;flex-wrap:nowrap}#pc-root.pc-classic .pc-nav .pc-pill{min-width:56px;width:auto;flex:1 0 auto;padding:0 12px;white-space:nowrap}#pc-root.pc-classic .pc-nav .pc-nav-ind{display:none}#pc-root.pc-classic .pc-nav .pc-pill.on{background:var(--pc-ink)!important;color:var(--pc-paper)!important}#pc-root.pc-classic .pc-row-between:has([data-act=ideapose]){flex-wrap:wrap}';
    style.textContent+=${JSON.stringify(read('readability.css'))};
    DOC.getElementById('pc-desk-layout')?.remove();
    const deskStyle=DOC.createElement('style');
    deskStyle.id='pc-desk-layout';
    deskStyle.textContent=${JSON.stringify('\n'+read('desk.css'))};
    DOC.head.appendChild(deskStyle);
    deskStyle.disabled=N.settings().classicLayout===true;
    cleanups.push(()=>deskStyle.remove());
    // Keep the warm palette separate from the grayscale pass and available in classic mode.
    DOC.getElementById('pc-day-style')?.remove();
    const dayStyle=DOC.createElement('style');
    dayStyle.id='pc-day-style';
    dayStyle.textContent=${JSON.stringify(read('day.css'))};
    DOC.head.appendChild(dayStyle);
    cleanups.push(()=>dayStyle.remove());`);
    replace("    if (el.dataset.stCheck) {",`    if (el.hasAttribute('data-classic-layout')) {
        const cfg=N.settings(), old=cfg.classicLayout;
        try { cfg.classicLayout=el.checked; N.save(); ui.setOpen.look=true; render(); }
        catch(e){cfg.classicLayout=old;el.checked=!!old;render();toastr.error('切换布局失败，请重试');}
        return;
    }
    if (el.dataset.stCheck) {`);
    replace("    if (ind && on) {", "    if (ind && on) {\n        if (classic && on.parentElement.scrollWidth > on.parentElement.clientWidth) on.parentElement.scrollLeft = Math.max(0,on.offsetLeft-(on.parentElement.clientWidth-on.offsetWidth)/2);");
    const appearance = '<div class="pc-seg three">${[[\'day\', \'日间\']';
    replace(appearance, '<label class="pc-switch"><input type="checkbox" data-classic-layout ${N.settings().classicLayout===true?"checked":""}><span></span>经典布局</label>\n      '+appearance);
    const stop = 'try { __mod_lobby.stopThumbs();';
    replace(stop,"DOC.querySelector('.editor11')?.remove();\n        "+stop);
    replace('<span class="pc-dim small">正文也在用这串 ✓</span>','<span class="pc-sr">正文也在用这串</span>');
    replace('有未保存的修改，保存后才能给正文用','未保存');
    replace('data-act="studiouse">正文也用这串','data-act="studiouse" aria-label="正文也用这串">用于正文');
    replace("'跟着发送 · 还没写'","''");
    replace("'不画指定的人'","''");
    replace("'没放底图'","''");
    replace("'将会发送的内容', '正面 + 固定提示词 + 质量词，负面预设 + 负面'","'发送预览', ''");
    replace("'自动加的词',","'模型预设',");
    replace("' · 只用一次'","'（单次）'");
    const launcher = "    menu.appendChild(item);\n    cleanups.push(() => item.remove());\n}";
    replace(launcher, `    menu.appendChild(item);
    const book = DOC.createElement('div');
    book.id = 'pc-comic-menu';
    book.className = item.className;
    book.tabIndex = 0;
    book.innerHTML = '<i class="fa-solid fa-book-open fa-fw" aria-hidden="true"></i><span>漫画</span>';
    book.addEventListener('click', () => globalThis.__zhikuComic?.openBook());
    menu.appendChild(book);
    cleanups.push(() => { item.remove(); book.remove(); });
}`);
    // On hot reload also remove the separate shortcuts left by older versions.
    replace("    DOC.getElementById('pc-menu-btn')?.remove();",
        "    for (const id of ['pc-menu-btn', 'pc-menu-floor', 'pc-menu-look', 'pc-comic-menu']) DOC.getElementById(id)?.remove();");
    replace('      <div class="pc-hint">魔棒菜单里一直有「画师库」。</div>', '');
    // 楼层工具和正文图片共用渲染事件，开关只控制工具按钮。
    replace('            showStub: true,', '            showFloorButtons: true,\n            showStub: true,');
    replace("['魔棒', d.options.showStub ? '小票根' : '', d.options.showChip ? '输入框上方' : ''].filter(Boolean).join(' · ')",
        "d.options.showFloorButtons ? '楼层按钮已开启' : '楼层按钮已关闭'");
    replace('聊天输入框上方显示当前画师串','输入框上方显示画师串');
    replace('点一下切换画师串，长按打开画师库，可以上下拖动','点按换串，长按打开画师库，可拖动');
    const stub = "      ${sw('showStub',";
    replace(stub, "      ${sw('showFloorButtons', '小铅笔旁的智库按钮', '整楼生图、服装设计、漫画')}\n" + stub);
    const toolbar = "    DOC.querySelectorAll('#chat .mes').forEach(mes => {\n        const box = mes.querySelector('.extraMesButtons')";
    replace(toolbar, `    if (getData().options.showFloorButtons !== false) mountFloorButtons();
}
function mountFloorButtons() {
${toolbar}`);
    const listener = '    const onRendered = id => { setTimeout(addMesButtons, 50); };';
    replace(listener, `    let floorButtonsVisible;
    function syncFloorButtons() {
        const visible = getData().options.showFloorButtons !== false;
        if (visible === floorButtonsVisible) return;
        floorButtonsVisible = visible;
        if (visible) mountFloorButtons();
        else DOC.querySelectorAll('#chat .pc-mes-gen, #chat .pc-mes-outfit, #chat .pc-mes-comic').forEach(el => el.remove());
    }
    syncFloorButtons();
    cleanups.push(onChange(syncFloorButtons));
${listener}`);
    // Generate the picker and the runtime CSS from the same palette list.
    const palettes = JSON.parse(read('palettes.json'));
    const options = Object.entries(palettes).map(([id,t]) => [id,t.name,t.paper,t.strong]);
    const block = source.match(/    const NIGHT_THEMES = \{[\s\S]*?\n    \};/);
    assert(block, 'Missing night palettes');
    replace(block[0], '    const NIGHT_THEMES = ' + JSON.stringify(palettes, null, 8) + ';');
    const chips = source.match(/\[\['mono', '黑与白'.*?\]\](?=\.map\(\(\[v, t, bg, ac\])/);
    assert(chips, 'Missing night picker');
    replace(chips[0], JSON.stringify(options));
    replace("['mono', 'sea'].includes(d.options.nightTheme)", JSON.stringify(Object.keys(palettes)) + '.includes(d.options.nightTheme)');
    // Keep explicit day/night settings. New installs follow the host.
    replace("d.options.nightMode || 'day'", "d.options.nightMode || 'auto'");
    const nightPicker = "${nightMode !== 'day' ?";
    replace(nightPicker, [
        "${nightMode !== 'night' ? `<div class=\"pc-dim small pc-mt-s\">日间配色</div>",
        '<div class="pc-day-options" role="group" aria-label="日间配色">',
        "${[['default','默认'],['claude','Claude 暖纸']].map(([key,label])=>{",
        "const selected = (d.options.dayTheme === 'claude' ? 'claude' : 'default') === key;",
        "return `<button type=\"button\" class=\"pc-pill ${selected?'on':'dashed'}\" data-act=\"daytheme\" data-theme=\"${key}\" aria-pressed=\"${selected}\">${label}</button>`;",
        "}).join('')}</div>` : ''}\n      ",
        nightPicker
    ].join(''));
    replace("            case 'nighttheme': {", `            case 'daytheme': {
                const theme = el.dataset.theme === 'claude' ? 'claude' : 'default';
                getData().options.dayTheme = theme;
                ui.setOpen.look = true;
                commit();
                root.querySelector('[data-act="daytheme"][data-theme="' + theme + '"]')?.focus({preventScroll:true});
                break;
            }
            case 'nighttheme': {`);
    replace('「跟随酒馆」：酒馆用深色主题时自动换成夜间，每次打开智库时检查一次。', '跟随酒馆时，浅色界面用日间配色，深色界面用夜间配色。');
    const start = source.indexOf('    const tavernDark =');
    const end = source.indexOf('    // 第一次用：装过智绘姬', start);
    assert(start >= 0 && end > start);
    source = source.slice(0, start) + read('night.js') + '\n' + source.slice(end);
    replace("    if (view) ui.view = view;\n    root.classList.add('open');",
        "    if (view) ui.view = view;\n    DOC.dispatchEvent(new P.Event('zhiku:before-open'));\n    root.classList.add('open');");
    replace("    DOC.body.classList.add('pc-lock');\n    render();\n    pcFitFixed();", `    DOC.body.classList.add('pc-lock');
    try {
        render();
        pcFitFixed();
    } catch (error) {
        closeWindow();
        console.error('[智库] 打开窗口失败', error);
        toastr.error('智库打开失败，已返回聊天。请查看控制台。');
        return;
    }`);
    return source;
}
