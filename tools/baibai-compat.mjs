import assert from 'node:assert/strict';
export function applyBaiBai(s,source) {
    function patch(a,b,n=1) {
        assert.equal(s.split(a).length-1,n,'柏宝绘接入 '+a);
        s=s.replaceAll(a,()=>b);
    }
    patch('function generate(opts) {', source('baibai.js')+"\nfunction generate(opts) {\n    if (opts.backend === 'baibai') return generateBaiBai(opts);");
    patch('adoptModelParams, comfyReady, chatBackend,','adoptModelParams, baiBaiHint, baiBaiStatus, comfyReady, chatBackend,');
    patch('const chatBackend = (s = settings()) => String(s.comfyChat)',"const chatBackend = (s = settings()) => s.comfyChat === 'baibai' ? 'baibai' : String(s.comfyChat)");
    patch("async function run(opts) {\n    if (opts.backend === 'comfy')",`async function run(opts) {
    if (opts.backend === 'baibai') { opts.noVibe = true; opts.director = null; opts.refs = null; }
    else if (opts.backend === 'comfy')`);
    patch("function canSplit() {\n    const s = N.settings();",`function canSplit({chat=true}={}) {
    const s = N.settings();
    if ((chat ? N.chatBackend?.() : s.studioBackend) === 'baibai') return true;`);
    patch("canSplit() && (N.chatBackend?.() || 'nai') === 'nai'", "canSplit() && (N.chatBackend?.() || 'nai') !== 'comfy'");
    patch("chars: picks.map(p => ({ prompt: soloize(", "chars: picks.map(p => ({ name:p.char.name, prompt: soloize(",2);
    patch("__mod_nai.chatBackend?.() !== 'comfy') && !N.isReady()", "(__mod_nai.chatBackend?.() || 'nai') === 'nai') && !N.isReady()");
    patch("N.chatBackend() === 'comfy' ? 'ComfyUI 正在画…'", "N.chatBackend() === 'baibai' ? '柏宝绘正在画…' : N.chatBackend() === 'comfy' ? 'ComfyUI 正在画…'");
    patch("N.chatBackend() !== 'comfy' && bound.length", "N.chatBackend() === 'nai' && bound.length");
    patch("__mod_nai.chatBackend?.()!=='comfy'&&bound.length", "(__mod_nai.chatBackend?.()||'nai')==='nai'&&bound.length");
    patch("const cast = currentCast().filter(x => x.on).map(x => x.char);","const cast = currentCast(true).filter(x => x.on).map(x => x.char);");
    patch("N.chatBackend?.() === 'comfy' ? 'ComfyUI' : 'NovelAI'", "N.chatBackend?.() === 'baibai' ? '柏宝绘' : N.chatBackend?.() === 'comfy' ? 'ComfyUI' : 'NovelAI'");
    // Use the same provider for inline pages and the standalone book editor.
    patch("const comfy = opts().comicBackend === 'comfy';","const backend = opts().comicBackend || 'nai', comfy = backend === 'comfy' || backend === 'baibai';",2);
    patch("generatePage(req, { backend: comfy ? 'comfy' : 'nai' })","generatePage(req, { backend })",2);
    patch("if (o.backend !== 'comfy') { try { director", "if (!o.backend || o.backend === 'nai') { try { director");
    patch("...(o.backend === 'comfy' ? { backend: 'comfy', src: '漫画' } : { src: '漫画' })","backend:o.backend || 'nai', src:'漫画'");
    patch("if (!N.isReady()) { toastr.warning('先到智库设置里填 NovelAI key', '智库 · 漫画');", "if ((getData().options.comicBackend || 'nai') === 'nai' && !N.isReady()) { toastr.warning('先到智库设置里填 NovelAI key', '智库 · 漫画');");
    patch("seg('comicBackend', [['nai', 'NovelAI'], ['comfy', '本地 ComfyUI']], 'nai')","seg('comicBackend', [['nai', 'NovelAI'], ['comfy', 'ComfyUI'], ['baibai','柏宝绘']], 'nai')");
    patch('ComfyUI 用「Comfy」页选的模型、工作流和参数。分人物的提示词会合在一起发；ComfyUI 画不了字，对白会自动改成「插件叠字」。',
        "${opts().comicBackend==='baibai' ? esc(__mod_nai.baiBaiHint())+' 对白由智库叠字，分镜位置由模型决定。' : opts().comicBackend==='comfy' ? '使用智库 Comfy 页的工作流，合并人物词，由智库叠字。' : '使用智库的 NovelAI 设置。'}");
    patch('function viewStudio(d) {', source('image-channel-ui.js')+'\nfunction viewStudio(d) {');
    patch("case 'illmode': { ui.setOpen.chat",`case 'image-channel': {
                const v=el.dataset.v, cfg=N.settings();
                if(!['nai','comfy','baibai'].includes(v)) break;
                if(el.dataset.scope==='studio') cfg.studioBackend=v;
                else {cfg.comfyChat=v==='baibai'?v:String(v==='comfy');ui.setOpen.chat=true;}
                N.save(); render(); break;
            }
            case 'illmode': { ui.setOpen.chat`);
    patch("${sw('markerAuto',", "${imageChannelHtml('chat')}\n      ${sw('markerAuto',");
    patch('<label class="pc-switch"><input type="checkbox" data-st-check="comfyChat" ${String(s.comfyChat) === \'true\' ? \'checked\' : \'\'}><span></span>聊天插图也用 ComfyUI<small>关着就还是 NovelAI。漫画一直用 NovelAI。NovelAI 的生图页和这页互不影响。</small></label>',"${imageChannelHtml('chat')}");
    patch("const s = settingsST();\n    loadStudio();\n    const st = ui.studio;\n    const w =", "const s = settingsST();\n    const external = ['baibai','comfy'].includes(s.studioBackend);\n    loadStudio();\n    const st = ui.studio;\n    const w =");
    patch("${!N.isReady() ? `<section class=\"pc-card pc-pad pc-warn-card\"><b>还没填 NovelAI key", "${!external && !N.isReady() ? `<section class=\"pc-card pc-pad pc-warn-card\"><b>还没填 NovelAI key");
    patch("生成图片</h2>${s.naiMode", "生成图片</h2>${external?'':s.naiMode");
    patch('      <div class="pc-row-between" style="margin-top:10px"><span class="pc-label" style="margin:0">正面提示词', "      ${imageChannelHtml('studio')}\n      <div class=\"pc-row-between\" style=\"margin-top:10px\"><span class=\"pc-label\" style=\"margin:0\">正面提示词");
    patch("if (!N.isReady()) { toastr.warning('先到设置里填 NovelAI key', '生成图片');", "const backend=N.settings().studioBackend || 'nai';\n    if (backend==='nai' && !N.isReady()) { toastr.warning('先到设置里填 NovelAI key', '生成图片');");
    patch("st.result = await E.generateFull({ i2i, width, height,", "st.result = await E.generateFull({ backend, i2i, width, height,");
    patch("chars: p.chars || [], director: ids ?", "chars: p.chars || [], director: backend!=='nai' ? null : ids ?");
    patch("if (!pcV5Zh() && T.hasChinese(st.pos", "if (backend==='nai' && !pcV5Zh() && T.hasChinese(st.pos");
    patch("if (!view && !N.isReady()) view = 'settings';","if (!view && !N.isReady() && !['baibai','comfy'].includes(N.settings().studioBackend)) view = 'settings';");
    patch("const tavern = deps.naiMode?.() === 'tavern';","const tavern = (opts().comicBackend || 'nai') === 'nai' && deps.naiMode?.() === 'tavern';");
    patch("        const seg = (key, list, def) => { const cur = String(opts()[key] ?? def);", "        const seg = (key, list, def) => { const cur = key==='comicText' && opts().comicBackend==='baibai' && opts().comicText==='draw' ? 'overlay' : String(opts()[key] ?? def);");
    patch("seg('comicText', [['overlay'", "seg('comicText', opts().comicBackend==='baibai' ? [['overlay','插件叠字'],['none','不要对白']] : [['overlay'");
    patch("${pcAnlasLine('text-align:center;margin-top:6px')}", "${external?'':pcAnlasLine('text-align:center;margin-top:6px')}");
    patch("第一次用：打开智库 → 设置，填 NovelAI key。","在生图页选择渠道，或到设置中配置聊天插图。");
    patch("if (N.isReady()) toastr.success('打开方式", "if (N.isReady() || N.chatBackend()!=='nai' || N.settings().studioBackend==='baibai') toastr.success('打开方式");
    patch('只出不花 Anlas 的图（Opus）<small>','只出不花 Anlas 的图（Opus）<small>此限制不适用于柏宝绘。');
    return s;
}
