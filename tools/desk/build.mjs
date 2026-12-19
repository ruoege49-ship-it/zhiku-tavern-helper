import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

export function buildDesk(source) {
    const replace = (anchor, value) => {
        assert(source.includes(anchor), 'Missing desk anchor: ' + anchor);
        source = source.replace(anchor, () => value);
    };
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
    const nav = source.match(/const PC_NAV_ALL = .*?;/)[0];
    replace(nav, "const PC_NAV_ALL = [['studio', '生图'], ['book', '画师库'], ['comic', '漫画'], ['cast', '角色'], ['vibe', '氛围'], ['lobby', '共享'], ['excerpt', '摘要'], ['comfy', 'ComfyUI'], ['video', '视频']];");
    const picker = source.match(/function openSwitcher\([^]*?\n\}/)[0];
    replace(picker,read('switcher.js'));
    const ui = 'const __mod_ui = (() => {';
    const files = ['layout.js','library.js','plans.js','editor.js'];
    replace(ui,ui+'\nconst desk = (() => {\n'+files.map(read).join('\n')+`
return {
    mount(root,ui,d,M,E,save) {
        refine(root,ui,d);
        toolbar11(root,d,M,E,save);
        if(ui.view==='settings') simpleSetup(root.querySelector('.pc-page'),d,save);
    },
    comic:comic9
};
})();
`);
    const body = "    const nb = root.querySelector('.pc-body');";
    replace(body,"    desk.mount(root,ui,d,M,E,()=>commit());\n"+body);
    const comic = 'if (cs) globalThis.__zhikuComic?.openStudio?.(cs);';
    replace(comic,comic+" desk.comic(root.querySelector('.pc-page'));");
    const style = '    DOC.head.appendChild(style);';
    replace(style,'    style.textContent += '+JSON.stringify('\n'+read('desk.css'))+';\n'+style);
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
