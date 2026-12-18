import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

export function buildDesk(source) {
    const replace = (anchor, value) => {
        assert(source.includes(anchor), 'Missing desk anchor: ' + anchor);
        source = source.replace(anchor, () => value);
    };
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
    return source;
}
