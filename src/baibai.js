/** Public API v1 only. Never read another extension's storage or credentials. */
function baiBaiStatus() {
    const api = globalThis.STBaiBaiImage;
    if (!api) throw new Error('未检测到柏宝绘，请启用插件后重试。');
    if (api.apiVersion !== 1 || typeof api.getBackendStatus !== 'function' || typeof api.generate !== 'function')
        throw new Error('柏宝绘接口版本不兼容，需要公开接口 v1。');
    const status = api.getBackendStatus();
    if (!status?.configured) throw new Error(status?.reason || '请先在柏宝绘配置出图方案。');
    return {api, status};
}

function baiBaiHint() {
    try {
        const {status} = baiBaiStatus();
        return (status.backend === 'nai' ? '柏宝绘 NAI · 负面词使用柏宝绘方案。' : '柏宝绘 ComfyUI · 使用当前工作流。')
            + '尺寸和计费按柏宝绘方案，不传参考图。' + (!status.supportsCharacters ? '不支持分角色，多人请切换方案。' : '');
    } catch (e) { return String(e.message || e); }
}

async function generateBaiBai(opts) {
    const {api,status} = baiBaiStatus();
    if (opts.i2i?.image) throw new Error('柏宝绘公开接口不支持垫图，请移除垫图或切换渠道。');
    const s = settings();
    const size = Number(opts.width || s.novelai_width) > Number(opts.height || s.novelai_height) ? 'landscape' : 'portrait';
    const chars = (opts.chars || []).filter(c => String(c?.prompt || '').trim());
    const req = {prompt:String(opts.positive || '').trim(),size,save:false};
    if (status.backend === 'comfyui' && opts.negative) req.negative = opts.negative;
    const seed = Number(opts.seed ?? s.novelai_seed);
    if (Number.isSafeInteger(seed) && seed > 0) req.seed = seed;
    if (chars.length && status.supportsCharacters) {
        if (opts.comic && chars.length > 6) throw new Error('这页超过六个人物栏，请减少分格或拆页后重试。');
        req.characters = chars.slice(0,6).map((c,i)=>({name:c.name || '角色'+(i+1),tag:c.prompt.trim()}));
        if (!req.prompt) req.prompt = chars.length === 1 ? 'solo' : 'group';
    } else if (chars.length) {
        if (chars.length > 1) throw new Error('柏宝绘当前方案不支持分角色，请切换至支持多角色的 NAI 方案。');
        req.prompt = [req.prompt,chars[0].prompt].filter(Boolean).join(', ');
        if (status.backend === 'comfyui') req.negative = [req.negative,chars[0].uc].filter(Boolean).join(', ');
    }
    if (!req.prompt) throw new Error('柏宝绘需要正面提示词。');
    const result = await api.generate(req,opts.signal ? {signal:opts.signal} : {});
    if (!/^data:image\/(?:png|jpe?g|webp|avif);base64,[A-Za-z0-9+/]/i.test(result?.dataUrl || ''))
        throw new Error('柏宝绘没有返回有效图片，请检查柏宝绘的出图记录。');
    if (req.characters && result.charactersApplied === false)
        globalThis.toastr?.warning?.('柏宝绘没有应用分角色提示词，已保留本次图片。','智库');
    const sent = {backend:'baibai',model:status.model,seed:result.seed,size:size==='landscape'?'请求横图':'请求竖图',
        prompt:req.prompt,negative:status.backend==='nai'?'由柏宝绘方案决定':req.negative || '',
        chars:result.charactersApplied===false?[]:(req.characters||[]).map(c=>c.tag)};
    return {image:result.dataUrl,sent};
}
