// NovelAI 生图：请求体、返回解析、错误说明都照搬酒馆版智库 runtime.js 的 __mod_nai，只把「设置从哪读」「怎么发请求」换成 APP 的
import { protect,backgroundDelay } from './background.js';
import { request } from './http.js';
let settingsGetter = () => ({});
let notice = () => {};
let comicGetter = () => ({});
/** getSettings：返回 NovelAI 设置（字段名和酒馆版一样）；onNotice：给用户的提示 */
export function configureNai({ getSettings, onNotice, getComic } = {}) {
    if (getSettings) settingsGetter = getSettings;
    if (onNotice) notice = onNotice;
    if (getComic) comicGetter = getComic;
}


function settings() {
    const s = { ...DEFAULTS, ...(settingsGetter() || {}) };
    for (const [k, v] of Object.entries(DEFAULTS)) if (s[k] === undefined || s[k] === null || (s[k] === '' && !['UCP_novelai','AQT_novelai'].includes(k))) s[k] = v;
    if (pcModelOverride) s.novelaimode = pcModelOverride;
    return s;
}
var pcModelOverride = null;
/** 只在 fn 执行期间换模型（画师串绑了模型时用） */
export async function withModel(model, fn) {
    const prev = pcModelOverride;
    pcModelOverride = model && /^nai-diffusion/.test(model) ? model : null;
    try { return await fn(); } finally { pcModelOverride = prev; }
}
function comicSettings(s) {
    const o = comicGetter() || {}, out = { ...s };
    const num = (v, lo, hi) => { const n = Number(v); return String(v ?? '').trim() !== '' && Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
    const steps = num(o.comicSteps, 1, 50), cfg = num(o.comicCfg, 0, 30), rescale = num(o.comicRescale, 0, 1);
    if (steps != null) out.novelai_steps = Math.round(steps);
    if (cfg != null) out.nai3Scale = cfg;
    if (rescale != null) out.cfg_rescale = rescale;
    if (o.comicSampler && SAMPLERS.some(x => x[0] === o.comicSampler)) out.novelai_sampler = o.comicSampler;
    if (o.comicSchedule && SCHEDULES.some(x => x[0] === o.comicSchedule)) out.Schedule = o.comicSchedule;
    return out;
}
function comicNaiModel(s = settings()) {
    const m = String(comicGetter()?.comicModel || 'v5');
    if (m === 'v45') return 'nai-diffusion-4-5-full';
    if (m === 'follow' && /^nai-diffusion-(4|5)/.test(String(s.novelaimode || ''))) return s.novelaimode;
    return 'nai-diffusion-5-full';
}
var pcBracesToasted = false;
var pcAnlas = null;


const MODELS = [
    ['nai-diffusion-4-5-full', 'NAI Diffusion 4.5 Full'],
    ['nai-diffusion-4-5-curated', 'NAI Diffusion 4.5 Curated'],
    ['nai-diffusion-4-full', 'NAI Diffusion 4 Full'],
    ['nai-diffusion-4-curated-preview', 'NAI Diffusion 4 Curated'],
    ['nai-diffusion-3', 'NAI Diffusion Anime 3'],
    ['nai-diffusion-5-full', 'NAI Diffusion 5 Full'],
    ['nai-diffusion-5-curated', 'NAI Diffusion 5 Curated'],
];
const SAMPLERS = [
    ['k_euler_ancestral', 'Euler Ancestral'],
    ['k_euler', 'Euler'],
    ['k_dpmpp_2s_ancestral', 'DPM++ 2S Ancestral'],
    ['k_dpmpp_2m_sde', 'DPM++ 2M SDE（默认）'],
    ['k_dpmpp_2m', 'DPM++ 2M'],
    ['k_dpmpp_sde', 'DPM++ SDE'],
];
const SCHEDULES = [['karras', 'karras（默认）'], ['exponential', 'exponential'], ['polyexponential', 'polyexponential'], ['native', 'native']];

const DEFAULTS = {
    naiMode: 'key', naiKey: '', naiSite: '', naiSiteKey: '',
    novelaimode: 'nai-diffusion-4-5-full',
    novelai_width: '832', novelai_height: '1216', novelai_steps: '28', nai3Scale: '5', novelai_seed: '0',
    novelai_sampler: 'k_dpmpp_2m_sde', Schedule: 'karras', cfg_rescale: '0.18', nai3Variety: 'false',
    AQT_novelai: 'on', UCP_novelai: 'Heavy', addFurryDataset: 'false',
};

function ucpValue(s) {
    const v = String(s.UCP_novelai ?? '');
    const isV5 = String(s.novelaimode).includes('nai-diffusion-5');
    const map5 = { Heavy: 'heavy', Light: 'light', 'Human Focus': 'humanFocus', 'Furry Focus': 'furryFocus', '': 'none' };
    const map4 = { heavy: 'Heavy', light: 'Light', humanFocus: 'Human Focus', furryFocus: 'Furry Focus', none: '' };
    return isV5 ? (map5[v] ?? v) : (map4[v] ?? v);
}

function skipSigma(w, h, model) {
    const magic = model.includes('nai-diffusion-4-5') ? 58 : 19;
    return Math.pow((w * h) / 1011712, 0.5) * magic;
}

function countWeightBlocks(t) { return (String(t || '').match(/(?:^|[^\w.])-?\d+(?:\.\d+)?::[\s\S]*?::/g) || []).length; }

function toBraces(text, max = 4) {
    return String(text || '').replace(/(^|[^\w.])(-?\d+(?:\.\d+)?)::([\s\S]*?)::/g, (all, pre, ws, inner) => {
        const w = Number(ws), body = inner.trim().replace(/^,\s*|,\s*$/g, '');
        if (!body || !(w > 0)) return pre;
        let k = Math.round(Math.log(w) / Math.log(1.05));
        k = Math.max(-max, Math.min(max, k));
        if (!k) return pre + body;
        return pre + (k > 0 ? '{'.repeat(k) + body + '}'.repeat(k) : '['.repeat(-k) + body + ']'.repeat(-k));
    }).replace(/,\s*(,\s*)+/g, ', ').replace(/^\s*,\s*|\s*,\s*$/g, '');
}

function negWeighted(text) { return [...String(text || '').matchAll(/(?:^|[^\w.])-\d+(?:\.\d+)?::([\s\S]*?)::/g)].map(m => m[1].trim().replace(/^,\s*|,\s*$/g, '')).filter(Boolean); }

const randomSeed = () => Math.floor(Math.random() * 1e10);
const PC_V5_REF_BUCKETS = Array.from({ length: 49 }, (_, i) => 1024 + i * 64).flatMap(h => { const w = Math.floor(1048576 / h / 64) * 64; return w === h ? [[w, h]] : [[w, h], [h, w]]; });

function pcV5RefBucket(w, h) { const r = Math.log(w / h); return PC_V5_REF_BUCKETS.reduce((a, b) => Math.abs(r - Math.log(b[0] / b[1])) < Math.abs(r - Math.log(a[0] / a[1])) ? b : a); }

function pcV5RefStrength(v) { const n = Number(v); return Math.round(Math.min(5, Math.max(1, 1 + 4 * (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.6))) * 100) / 100; }

async function pcV5RefImage(b64) {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('角色参考图打不开')); i.src = 'data:image/png;base64,' + b64; });
    const W = img.naturalWidth, H = img.naturalHeight;
    const src = document.createElement('canvas'); src.width = W; src.height = H;
    const sc = src.getContext('2d', { willReadFrequently: true }); sc.drawImage(img, 0, 0);
    let x0 = 0, y0 = 0, x1 = W - 1, y1 = H - 1;
    if ([[1024, 1536], [1472, 1472], [1536, 1024]].some(([w, h]) => w === W && h === H)) {
        const px = sc.getImageData(0, 0, W, H).data;
        const white = (x, y) => { const k = (y * W + x) * 4; return px[k + 3] < 8 || (px[k] >= 244 && px[k + 1] >= 244 && px[k + 2] >= 244); };
        const row = y => { for (let x = 0; x < W; x += 2) if (!white(x, y)) return false; return true; };
        const col = x => { for (let y = 0; y < H; y += 2) if (!white(x, y)) return false; return true; };
        while (y0 < y1 && row(y0)) y0++; while (y1 > y0 && row(y1)) y1--;
        while (x0 < x1 && col(x0)) x0++; while (x1 > x0 && col(x1)) x1--;
        if (x1 - x0 < 32 || y1 - y0 < 32) { x0 = 0; y0 = 0; x1 = W - 1; y1 = H - 1; }
    }
    const sw = x1 - x0 + 1, sh = y1 - y0 + 1, [bw, bh] = pcV5RefBucket(sw, sh);
    const out = document.createElement('canvas'); out.width = bw; out.height = bh;
    const oc = out.getContext('2d', { willReadFrequently: true }); oc.imageSmoothingQuality = 'high';
    const k = Math.max(bw / sw, bh / sh), dw = sw * k, dh = sh * k;
    oc.drawImage(src, x0, y0, sw, sh, (bw - dw) / 2, (bh - dh) / 2, dw, dh);
    const data = oc.getImageData(0, 0, bw, bh);
    for (let i = 3; i < data.data.length; i += 4) { if (data.data[i] === 254) data.data[i] = 255; else if (data.data[i] === 1) data.data[i] = 0; }
    oc.putImageData(data, 0, 0);
    return out.toDataURL('image/png').split(',')[1];
}

function normalizeNaiChars(chars) {
    const snap = v => { const n = Number(v); return Number.isFinite(n) ? +Math.min(0.9, Math.max(0.1, Math.round((n - 0.1) / 0.2) * 0.2 + 0.1)).toFixed(1) : 0.5; };
    return (Array.isArray(chars) ? chars : []).filter(c => String(c?.prompt || '').trim()).slice(0,6).map(c => ({
        ...c, prompt:String(c.prompt).replace(/\b1girl\b/gi,'girl').replace(/\b1boy\b/gi,'boy'),
        ...(c.center ? {center:{x:snap(c.center.x),y:snap(c.center.y)}} : {})
    }));
}

function naiRequestSnapshot(value, key = '', image = false) {
    if (/key|token|secret|authorization/i.test(key)) return '[凭据已省略]';
    image ||= /^(?:image|mask|data|reference_image_multiple(?:_cached)?|director_reference_images(?:_cached)?|vibe_encodings)$/.test(key);
    if (typeof value === 'string') return image || /^data:image\//i.test(value) ? '[图片数据已省略]' : value;
    if (Array.isArray(value)) return value.map(x=>naiRequestSnapshot(x,'',image));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,naiRequestSnapshot(v,k,image)]));
    return value;
}

function buildParameters({ positive, negative, width, height, seed, chars = [], refs = null, director = null, comic = false }) {
    const pcRawPos = positive;
    chars=normalizeNaiChars(chars);
    positive = (positive == null ? positive : String(positive).replace(/([A-Za-z_\])}])(\d+(?:\.\d+)?)::/g, '$1$2 ::')); negative = (negative == null ? negative : String(negative).replace(/([A-Za-z_\])}])(\d+(?:\.\d+)?)::/g, '$1$2 ::')); chars = chars.map(c => ({ ...c, prompt: (c.prompt == null ? c.prompt : String(c.prompt).replace(/([A-Za-z_\])}])(\d+(?:\.\d+)?)::/g, '$1$2 ::')), uc: (c.uc == null ? c.uc : String(c.uc).replace(/([A-Za-z_\])}])(\d+(?:\.\d+)?)::/g, '$1$2 ::')) }));
    const pcS0 = settings();
    const s = comic ? comicSettings(pcS0) : pcS0;
    const model = comic ? comicNaiModel(s) : s.novelaimode;
    const isV3 = model === 'nai-diffusion-3';
    const isV5 = model.includes('nai-diffusion-5');
    if (typeof countWeightBlocks === 'function' && /nai-diffusion-4-5/.test(model) && String(s.v45Braces) !== 'false') {
        const total = countWeightBlocks(positive) + (chars || []).reduce((n, c) => n + countWeightBlocks(c.prompt), 0);
        if (total >= 8) {
            const moved = negWeighted(positive);
            positive = toBraces(positive);
            negative = [countWeightBlocks(negative) >= 8 ? toBraces(negative) : negative, moved.join(', ')].filter(x => String(x || '').trim()).join(', ');
            chars = chars.map(c => ({ ...c, prompt: toBraces(c.prompt), uc: c.uc && countWeightBlocks(c.uc) >= 4 ? toBraces(c.uc) : c.uc }));
            if (!pcBracesToasted) { pcBracesToasted = true; try { notice(`V4.5 碰到 ${total} 个「N::」权重块容易满屏纹理，这次出图自动换成了括号写法。不想要可以在设置 → NovelAI 里关掉`, '智库', { timeOut: 6000 }); } catch {} }
        }
    }
    const w = Number(width || s.novelai_width) || 832;
    const h = Number(height || s.novelai_height) || 1216;
    const sd = Number(seed ?? s.novelai_seed);
    const p = {
        params_version: isV5 ? 4 : 3,
        width: w, height: h,
        scale: Number(s.nai3Scale) || 5,
        sampler: s.novelai_sampler || 'k_dpmpp_2m_sde',
        steps: Number(s.novelai_steps) || 28,
        n_samples: 1,
        ucPreset: 3,
        qualityToggle: false,
        dynamic_thresholding: false,
        controlnet_strength: 1,
        legacy: false,
        legacy_uc: false,
        add_original_image: true,
        cfg_rescale: Number(s.cfg_rescale) || 0,
        noise_schedule: s.Schedule || 'karras',
        skip_cfg_above_sigma: String(s.nai3Variety) === 'true' ? skipSigma(w, h, model) : null,
        legacy_v3_extend: false,
        seed: sd > 0 ? sd : randomSeed(),
        negative_prompt: negative,
        reference_image_multiple: [],
        reference_information_extracted_multiple: [],
        reference_strength_multiple: [],
        reference_image_multiple_cached: [],
    };
    if (isV3) {
        p.sm = false; p.sm_dyn = false;
    } else {
        const useCoords = chars.some(c => c.center);
        p.use_coords = useCoords;
        p.characterPrompts = chars.map(c => ({ enabled: true, prompt: c.prompt, uc: c.uc || '', center: c.center || { x: 0.5, y: 0.5 } }));
        p.v4_prompt = { caption: { base_caption: positive, char_captions: chars.map(c => ({ char_caption: c.prompt, centers: [c.center || { x: 0.5, y: 0.5 }] })) }, use_coords: useCoords, use_order: true };
        p.v4_negative_prompt = { caption: { base_caption: negative, char_captions: chars.map(c => ({ char_caption: c.uc || '', centers: [c.center || { x: 0.5, y: 0.5 }] })) }, legacy_uc: false };
        delete p.reference_image_multiple; delete p.reference_information_extracted_multiple;
        p.autoSmea=false; p.inpaintImg2ImgStrength=1;
        p.qualityToggle=chars.length>0 && !!s.AQT_novelai; p.normalize_reference_strength_multiple=!!refs?.normalize;
        p.stream='msgpack';
        if(s.naiMode==='site'){p.use_coords=false;p.v4_prompt.use_coords=false;}
    }
    if (isV5) {
        const k = ucpValue(s).toLowerCase();
        p.tag_hint_uc_preset = comic ? 0 : { heavy: 1, furryfocus: 2, light: 3, humanfocus: 4 }[k] ?? 0;
        p.tag_hint_qt = 1;
        p.straight_alpha = false;
        delete p.skip_cfg_above_sigma;
        delete p.noise_schedule;
        if (p.sampler === 'ddim_v3') p.sampler = 'k_euler_ancestral';
        if (!p.reference_strength_multiple?.length) delete p.reference_strength_multiple;
        if (!p.reference_image_multiple_cached?.length) delete p.reference_image_multiple_cached;
    }
    if (p.sampler === 'k_euler_ancestral') { p.deliberate_euler_ancestral_bug = false; p.prefer_brownian = true; }
    if (director?.length && (model.includes('4-5') || isV5)) {
        // 角色参考（4.5 和 V5 能用，不能和氛围一起用）
        p.director_reference_images_cached = director.map(r => ({ cache_secret_key: r.key, data: r.data }));
        p.director_reference_descriptions = director.map(r => ({ caption: { base_caption: r.type === 'both' ? (isV5 ? 'character&style_anyoutfit' : 'character&style') : r.type === 'style' ? 'style' : r.type === 'outfit' && isV5 ? 'costume' : 'character', char_captions: [] }, legacy_uc: false }));
        p.director_reference_information_extracted = director.map(() => 1);
        p.director_reference_strength_values = director.map(r => isV5 ? pcV5RefStrength(r.strength) : r.strength);
        // V5 没有保真度：NovelAI 网页端固定发 0
        p.director_reference_secondary_strength_values = director.map(r => isV5 ? 0 : Math.round((1 - r.strength) * 1000) / 1000);
        refs = null;
    }
    // 0.9.28：只出不花 Anlas 的图
    if (String(s.naiFreeOnly) !== 'false' && s.naiMode !== 'site') {
        const cut = [];
        if (p.steps > 28) { cut.push(`步数 ${p.steps}→28`); p.steps = 28; }
        if (p.width * p.height > 1024 * 1024) {
            const f = Math.sqrt(1024 * 1024 / (p.width * p.height)), ow = p.width, oh = p.height;
            p.width = Math.max(64, Math.floor(p.width * f / 64) * 64); p.height = Math.max(64, Math.floor(p.height * f / 64) * 64);
            if ('skip_cfg_above_sigma' in p && p.skip_cfg_above_sigma != null) p.skip_cfg_above_sigma = skipSigma(p.width, p.height, model);
            cut.push(`尺寸 ${ow}×${oh}→${p.width}×${p.height}`);
        }
        p.n_samples = 1;
        if (p.director_reference_images_cached?.length && !globalThis.__zkRefCostTold) { globalThis.__zkRefCostTold = 1; try { notice(`角色参考是你自己开的，照发；NovelAI 每张图多扣 ${5 * p.director_reference_images_cached.length} 点 Anlas，Anlas 用完会出不了图。想完全不花就把角色参考关掉。`, '智库　不花 Anlas', { timeOut: 8000 }); } catch {} }
        if (refs?.images?.length > 4) { refs = { ...refs, images: refs.images.slice(0, 4), strengths: refs.strengths?.slice(0, 4), infos: refs.infos?.slice(0, 4) }; cut.push('氛围只带前 4 张（第 5 张起每张多扣 2 点）'); }
        if (cut.length) { const key = cut.join('；'); if (globalThis.__zkFreeToast !== key) { globalThis.__zkFreeToast = key; try { notice(`为了不花 Anlas，这次：${key}。想用满就在生图页参数里关掉「只出不花 Anlas 的图」。`, '智库　不花 Anlas', { timeOut: 7000 }); } catch {} } }
    }
    if (refs?.images?.length) {
        if (isV3) {
            p.reference_image_multiple = refs.images;
            p.reference_information_extracted_multiple = refs.infos || refs.images.map(() => 1);
            p.reference_strength_multiple = refs.strengths;
        } else {
            p.reference_image_multiple_cached = refs.images;
            p.reference_strength_multiple = refs.strengths;
            p.normalize_reference_strength_multiple = !!refs.normalize;
        }
    }
    return p;
}

function explain(status, text, viaTavern = false) {
    let msg = text;
    try { const j = JSON.parse(text); msg = j.message || j.error?.message || (typeof j.error === 'string' ? j.error : JSON.stringify(j.error)) || text; } catch { /* 不是 JSON */ }
    msg = String(msg || '').slice(0, 200);
    if (status === 401) return viaTavern ? '酒馆里的 NovelAI key 不对或没填（酒馆的「API 连接」→ NovelAI）' : 'NovelAI key 不对，到设置 → NovelAI 重新填';
    if (/recaptcha|trial generation/i.test(msg) && pcAnlas?.raw && (Number(pcAnlas.raw.tier) === 0 || pcAnlas.raw.active === false)) return '这个 key 对应的 NovelAI 账号现在没有订阅（或者订阅过期了），NovelAI 把它当成试用，试用要在官网过人机验证，插件用不了。检查一下：key 是不是从订阅了的那个账号生成的（官网「账号设置」→「Get Persistent API Token」），订阅有没有到期。';
    if (/recaptcha|trial generation/i.test(msg)) return (Number(pcAnlas?.raw?.tier) >= 3 ? '账号是 Opus，但' : '') + '这张图要扣 Anlas，你的 Anlas 用完了（NovelAI 把它当成试用、要人机验证，所以报这个）。Opus 只有这样才不扣：一次一张、28 步以内、1024×1024 以内、不带垫图和角色参考、氛围不超过 4 张；用 V5 超了每周额度也会扣。在生图页参数里打开「只出不花 Anlas 的图」，或者先换成 4.5。';
    if (status === 402) return 'NovelAI 点数不够，或者订阅不支持这个尺寸/步数（打开「只出不花 Anlas 的图」会自动压回免费范围）';
    if (status === 429) return 'NovelAI 说太快了，同一个账号一次只能生成一张，等上一张出来再试';
    if (status === 400) return '参数不对：' + msg;
    if (status >= 500) return 'NovelAI 服务器返回错误（' + status + '）' + (msg && !/^<|<html/i.test(msg) ? '：' + msg : '') + (viaTavern ? '。酒馆转发也可能将限流显示为这个状态' : '');
    return `生成失败（${status}）：${msg}`;
}

function imgMime(u8) {
    if (u8[0] === 0x89 && u8[1] === 0x50) return 'image/png';
    if (u8[0] === 0xff && u8[1] === 0xd8) return 'image/jpeg';
    if (u8[0] === 0x52 && u8[1] === 0x49 && u8[8] === 0x57 && u8[9] === 0x45) return 'image/webp';
    return '';
}

function findPngs(u8) {
    const out=[],sig=[137,80,78,71,13,10,26,10],dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);
    for(let i=0;i+8<=u8.length;i++){
        if(!sig.every((v,n)=>u8[i+n]===v))continue;
        let pos=i+8;
        if(pos+25>u8.length||dv.getUint32(pos)!==13||u8[pos+4]!==73||u8[pos+5]!==72||u8[pos+6]!==68||u8[pos+7]!==82)continue;
        while(pos+12<=u8.length){
            const len=dv.getUint32(pos),next=pos+12+len;
            if(next>u8.length)break;
            if(!Array.from(u8.subarray(pos+4,pos+8)).every(c=>(c>=65&&c<=90)||(c>=97&&c<=122)))break;
            if(pos!==i+8&&u8[pos+4]===73&&u8[pos+5]===72&&u8[pos+6]===68&&u8[pos+7]===82)break;
            if(len===0&&u8[pos+4]===73&&u8[pos+5]===69&&u8[pos+6]===78&&u8[pos+7]===68){out.push(u8.subarray(i,next));i=next-1;break;}
            pos=next;
        }
    }
    return out;
}

async function imageFromResponse(u8, info = {}) {
    info.size = u8.length;
    const pngSize = f => { try { if (f[0] !== 137 || f[1] !== 80) return 0; const dv = new DataView(f.buffer, f.byteOffset, f.byteLength); return dv.getUint32(16) * dv.getUint32(20); } catch { return 0; } };
    const want = info.want && info.want.w && info.want.h ? info.want.w * info.want.h : 0;
    const pick = (list, what) => {
        let best = list.length - 1;
        const sizes = list.map(f => (f instanceof Uint8Array ? pngSize(f) : 0));
        if (sizes.some(Boolean)) { const max = Math.max(...sizes); best = sizes.lastIndexOf(max); }
        info.format = list.length > 1 ? `${what}，里面 ${list.length} 张图，${best === list.length - 1 ? '用了最后一张' : `用了最大的第 ${best + 1} 张`}` : what;
        if (want && sizes[best] > 1 && sizes[best] < want * 0.25) { info.format += '（只是生成中的预览）'; throw Object.assign(new Error('只收到生成中的预览图，最终图没传回来（多半是连接中途断了或站点超时）。重试一下；老是这样就把尺寸或步数调小，或换个连接方式'), { retryable: true }); }
        return list[best];
    };
    const asUrl = file => `data:${imgMime(file) || 'image/png'};base64,` + toB64(file);
    const mime = imgMime(u8);
    if (mime) {
        const more = mime === 'image/png' ? findPngs(u8) : [];
        if (more.length) return asUrl(pick(more, 'PNG 图片'));
        if (mime === 'image/png') return asUrl(pick([u8], 'PNG 图片'));
        info.format = mime.replace('image/', '').toUpperCase() + ' 图片';
        return asUrl(u8);
    }
    const isZip = u8[0] === 0x50 && u8[1] === 0x4b;
    if (isZip) {
        const entries = await unzipImages(u8);
        info.entries = entries.map(e => e.name);
        if (!entries.length) { info.format = 'zip 压缩包（里面没有图）'; throw new Error('压缩包里没有图片'); }
        const e = pick(entries, 'zip 压缩包');
        return asUrl(await e.read());
    }
    const t = new TextDecoder().decode(u8).trim();
    if (t.startsWith('{')) {
        let j = null;
        try { j = JSON.parse(t); } catch { info.format = 'JSON（解析不了）'; throw new Error('站点返回的 JSON 坏了：' + t.slice(0, 120)); }
        const imgs = Array.isArray(j.images) ? j.images.filter(Boolean) : j.image ? [j.image] : [];
        if (imgs.length) return toDataUrl(pick(imgs, 'JSON'));
        info.format = 'JSON（没有图）';
        throw new Error(j.message || j.error?.message || (typeof j.error === 'string' ? j.error : JSON.stringify(j.error)) || t.slice(0, 150));
    }
    if (t.startsWith('data:image/')) { info.format = 'data URL 文本'; return t; }
    if (t.startsWith('iVBOR')) { info.format = 'base64 PNG 文本'; return toDataUrl(t); }
    if (t.startsWith('UEsDB')) {
        const bin = Uint8Array.from(atob(t.replace(/\s+/g, '')), c => c.charCodeAt(0));
        const r = await imageFromResponse(bin, info);
        info.format = 'base64 文本里的' + (info.format || 'zip');
        return r;
    }
    if (/^<|<html/i.test(t)) { info.format = '网页'; throw new Error('站点返回的是网页，不是图片。检查一下地址对不对'); }
    const pngs = findPngs(u8);
    if (pngs.length) return asUrl(pick(pngs, '不认识的格式（像 msgpack 流）'));
    info.format = '不认识的格式，开头字节 ' + Array.from(u8.slice(0, 4)).map(b => b.toString(16).padStart(2, '0')).join(' ');
    throw new Error('返回的不是图片：' + t.slice(0, 120));
}

async function unzipImages(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('图片压缩包坏了');
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const out = [];
    for (let n = 0; n < count; n++) {
        if (dv.getUint32(p, true) !== 0x02014b50) break;
        const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
        const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commentLen = dv.getUint16(p + 32, true);
        const local = dv.getUint32(p + 42, true);
        const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nameLen));
        p += 46 + nameLen + extraLen + commentLen;
        if (!/\.(png|jpe?g|webp)$/i.test(name)) continue;
        out.push({ name, read: async () => {
            const lName = dv.getUint16(local + 26, true), lExtra = dv.getUint16(local + 28, true);
            const start = local + 30 + lName + lExtra, data = u8.subarray(start, start + csize);
            if (method === 0) return data;
            if (method === 8) return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
            throw new Error('不认识的压缩方式 ' + method);
        } });
    }
    return out;
}

function toB64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
}

function pcScanQuota(j) {
    const out = [];
    const walk = (o, path, depth) => {
        if (!o || typeof o !== 'object' || depth > 5) return;
        for (const [k, v] of Object.entries(o)) {
            const p = path ? path + '.' + k : k;
            if (v && typeof v === 'object') walk(v, p, depth + 1);
            else if (typeof v === 'number' && /v5|quota|allowance|refill|recover|regen|bucket|budget|remaining|usage|limit/i.test(p) && !/trainingSteps|maxPriority|moduleTraining|contextTokens|textLength|tier|expires|actions/i.test(p)) out.push([p, v]);
        }
    };
    walk(j, '', 0);
    return out;
}

function anlasText(j) {
    const t = j?.trainingStepsLeft || j?.subscription?.trainingStepsLeft;
    if (!t) return '';
    const n = (t.fixedTrainingStepsLeft || 0) + (t.purchasedTrainingSteps || 0);
    const tier = { 0: '没订阅', 1: 'Tablet', 2: 'Scroll', 3: 'Opus' }[Number(j?.tier)];
    return `${tier ? '　' + tier + (j?.active === false ? '（已过期）' : '') : ''}　剩 ${n.toLocaleString()} 点`;
}

function inpaintModel(model = settings().novelaimode) {
    if (model === 'nai-diffusion-3') return 'nai-diffusion-3-inpainting';
    if (model.includes('nai-diffusion-5')) return 'nai-diffusion-5-full-inpainting';
    return 'nai-diffusion-4-5-curated-inpainting';
}

// ───────────── 排队、重试（照搬 nai-gate.js） ─────────────
export function createNaiGate({ sleep = ms => new Promise(r => setTimeout(r, ms)), now = () => Date.now(), onWait = () => {}, gap = 1500 } = {}) {
    let queue = Promise.resolve(), next = 0, stopped = false;
    let wake; let stopping = new Promise(resolve => { wake = resolve; });
    return {
        stop() { stopped = true; wake(); },
        resume() { stopped = false; stopping = new Promise(resolve => { wake = resolve; }); },
        run(fn, { retryServer = true } = {}) {
            const job = queue.then(async () => {
                for (let attempt = 0; ; attempt++) {
                    if (stopped) throw Object.assign(new Error('已停止'), { name: 'AbortError' });
                    const delay = next - now(); if (delay > 0) await Promise.race([sleep(delay), stopping]);
                    if (stopped) throw Object.assign(new Error('已停止'), { name: 'AbortError' });
                    try { return await fn(); }
                    catch (e) {
                        // 网络错误（没有状态码）不自动重试；429 和 500–504 排队等一会再试，最多 2 次
                        if (e?.name === 'AbortError' || (e.status !== 429 && !(retryServer && (e.retryable || (e.status >= 500 && e.status <= 504)))) || attempt >= retryMax()) throw e;
                        const seconds = Number(e.retryAfter), date = Date.parse(e.retryAfter);
                        const retry = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : Number.isFinite(date) ? Math.max(0, date - now()) : 0;
                        next = now() + Math.max(retry, 5000 * 2 ** attempt); const wait = Math.ceil((next - now()) / 1000);
                        onWait(e.status === 429 ? `NovelAI 限流，${wait} 秒后重试` : `NovelAI 返回 ${e.status}，${wait} 秒后重试`);
                    } finally { next = Math.max(next, now() + gap); }
                }
            });
            queue = job.catch(() => {}); return job;
        },
    };
}
function retryMax() { const v = Number(settings().naiRetry); return Number.isFinite(v) && v >= 0 ? Math.min(3, v) : 2; }
const gate = createNaiGate({ sleep:backgroundDelay,onWait: m => notice(m) });
export const stopQueue = () => { gate.stop(); setTimeout(() => gate.resume(), 0); };

function authKey() {
    const s = settings();
    const k = String(s.naiMode === 'site' ? s.naiSiteKey : s.naiKey).trim();
    if (!k && s.naiMode !== 'site') throw new Error('还没填 NovelAI key，到设置 → NovelAI 填');
    return k;
}
function siteUrl(path) {
    const s = settings();
    if (s.naiMode === 'site') {
        const base = String(s.naiSite || '').trim().replace(/\/+$/, '');
        if (!base) throw new Error('选了第三方站点，但没填地址');
        return base.endsWith(path) ? base : base + path;
    }
    return 'https://image.novelai.net' + path;
}
function netError(e) {
    if (e?.status || e?.name === 'AbortError' || !(e instanceof TypeError || /network|fetch|timeout|超时|connect/i.test(String(e?.message)))) return e;
    const where = settings().naiMode === 'site' ? '第三方站点（站点可能挂了，或者地址填错了）' : 'NovelAI（image.novelai.net）';
    return Object.assign(new Error(`连不上${where}：检查网络或者换个节点再试`), { cause: e });
}
const W = t => (t == null ? t : String(t).replace(/([A-Za-z_\])}])(\d+(?:\.\d+)?)::/g, '$1$2 ::'));

/**
 * 生成一张图。opts：{ positive, negative, width, height, seed, chars:[{prompt,uc,center}], director:[{data,key,type,strength}], i2i:{image,strength,noise}, comic }
 * 返回 { image: dataURL, sent }
 */
export function generate(opts) {return protect(()=>generateProtected(opts));}
function generateProtected(opts) {
    const s = settings();
    const chars = normalizeNaiChars(opts.chars);
    opts = { ...opts, chars };
    return gate.run(() => generateRequest(opts)).catch(async error => {
        // 分人物请求连续 5xx：合并人物提示词再试一次（照酒馆版）
        if (error?.name !== 'AbortError' && error?.status >= 500 && error.status <= 504 && chars.length) {
            const merged = { ...opts, positive: [opts.positive, ...chars.map(c => c.prompt)].filter(Boolean).join(', '), negative: [opts.negative, ...chars.map(c => c.uc)].filter(Boolean).join(', '), chars: [] };
            try { const r = await gate.run(() => generateRequest(merged)); notice('分人物请求连续报错，这张已合并人物提示词生成'); return r; }
            catch (next) { throw netError(next); }
        }
        throw netError(error);
    });
}
async function generateRequest(opts) {
    const s = settings();
    if (s.naiMode === 'site' && String(s.naiSiteSimple) === 'true' && !opts.comic) {
        const cs = opts.chars || [];
        opts = { ...opts, chars: [], director: null, positive: cs.length ? [opts.positive, ...cs.map(c => c.prompt)].filter(Boolean).join(', ') : opts.positive, negative: cs.length ? [opts.negative, ...cs.map(c => c.uc)].filter(Boolean).join(', ') : opts.negative };
    }
    const model = opts.comic ? comicNaiModel(s) : s.novelaimode;
    opts = { ...opts, positive: W(opts.positive), negative: W(opts.negative) };
    if (opts.director?.length && /nai-diffusion-5/.test(model)) opts = { ...opts, director: await Promise.all(opts.director.map(async r => ({ ...r, data: await pcV5RefImage(r.data) }))) };
    const params = buildParameters(opts);
    { const pcPos = params.v4_prompt?.caption?.base_caption; if (typeof pcPos === 'string' && pcPos !== opts.positive && countWeightBlocks(opts.positive) > countWeightBlocks(pcPos)) opts = { ...opts, positive: pcPos, negative: params.negative_prompt ?? opts.negative }; }
    if (opts.i2i?.image) {
        params.image = opts.i2i.image;
        const unit = (v, fallback) => v != null && Number.isFinite(Number(v)) ? Math.max(0, Math.min(1, Number(v))) : fallback;
        params.strength = unit(opts.i2i.strength, 0.7);
        params.noise = unit(opts.i2i.noise, 0);
        params.extra_noise_seed = params.seed;
    }
    const sent = {
        prompt: opts.positive, negative: opts.negative, size: `${params.width}×${params.height}`,
        chars: (params.characterPrompts || []).map(c => c.prompt), seed: params.seed, model,
        params: { model, sampler: params.sampler, steps: params.steps, cfg: params.scale, rescale: params.cfg_rescale, schedule: params.noise_schedule, width: params.width, height: params.height },
        director: params.director_reference_images_cached?.length || 0,
        ...(opts.i2i?.image ? { i2i: { strength: params.strength, noise: params.noise } } : {}),
    };
    const key = authKey();
    const body = { input: opts.positive, model, action: opts.i2i?.image ? 'img2img' : 'generate', parameters: params, use_new_shared_trial: true };
    const r = await request(siteUrl('/ai/generate-image'), { method: 'POST', binary: true, signal: opts.signal, headers: { 'Content-Type': 'application/json', Accept: '*/*', ...(key ? { Authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body) });
    const buf = await r.bytes();
    if (!r.ok) throw Object.assign(new Error(explain(r.status, new TextDecoder().decode(buf))), { status: r.status, retryAfter: r.headers.get('Retry-After') });
    const info = { want: { w: Number(params.width) || 0, h: Number(params.height) || 0 } };
    const image = await imageFromResponse(buf, info);
    if(opts.i2i?.image && image.slice(image.indexOf(',')+1)===opts.i2i.image)
        throw new Error('接口原样返回了垫图，已保留草稿，请检查接口或调整重绘幅度');
    anlasSoon();
    return { image, sent };
}

// ───────────── 测试 key、查点数 ─────────────
async function naiSub(key) {
    const opt = { headers: { Authorization: 'Bearer ' + key } };
    try { const r = await request('https://image.novelai.net/user/subscription', opt); if (r.ok || r.status === 401) return r; } catch { /* 换另一个地址 */ }
    return request('https://api.novelai.net/user/subscription', opt);
}
/** 返回 { ok, warn?, text } */
export async function testConnection() {
    const s = settings();
    try {
        if (s.naiMode === 'site') return String(s.naiSite || '').trim() ? { ok: true, text: '第三方站点没法提前检查，去生图页试一张' } : { ok: false, text: '没填站点地址' };
        const r = await naiSub(authKey());
        if (r.status === 401) return { ok: false, text: 'key 不对' };
        if (!r.ok) return { ok: false, text: `NovelAI 返回 ${r.status}` };
        const j = await r.json(); pcAnlas = { at: Date.now(), anlas: anlasOf(j), raw: j };
        return { ok: true, text: '能用' + anlasText(j) };
    } catch (e) { return { ok: false, text: '连不上：' + (e?.message || e) }; }
}
const anlasOf = j => { const t = j?.trainingStepsLeft || j?.subscription?.trainingStepsLeft; return t ? (t.fixedTrainingStepsLeft || 0) + (t.purchasedTrainingSteps || 0) : null; };
const anlasSubs = new Set();
let anlasTimer = null;
export async function anlasRefresh() {
    const s = settings();
    if (s.naiMode !== 'key' || !String(s.naiKey || '').trim()) return pcAnlas;
    try {
        const r = await naiSub(authKey());
        if (r.ok) { const j = await r.json(); pcAnlas = { at: Date.now(), anlas: anlasOf(j), prev: pcAnlas?.anlas ?? null, quota: pcScanQuota(j), raw: j }; }
    } catch { /* 查不到就算了，不影响出图 */ }
    for (const f of anlasSubs) try { f(pcAnlas); } catch {}
    return pcAnlas;
}
function anlasSoon() { clearTimeout(anlasTimer); anlasTimer = setTimeout(anlasRefresh, 2500); }
export const anlasNow = () => pcAnlas;
export const onAnlas = f => { anlasSubs.add(f); return () => anlasSubs.delete(f); };
export function charRefSupported(model) { const s = settings(); return /4-5|nai-diffusion-5/.test(model || s.novelaimode) && !(s.naiMode === 'site' && String(s.naiSiteSimple) === 'true'); }

/** 局部重绘：image、mask 都是不带前缀的 PNG base64（mask 白色 = 重画） */
export function inpaint(o) { return protect(()=>gate.run(() => inpaintRequest(o))).catch(e => { throw netError(e); }); }
async function inpaintRequest({ image, mask, prompt, negative, width, height, strength = 0.7, seed: fixedSeed }) {
    const s = settings(), key = authKey(), model = inpaintModel();
    const seed = fixedSeed || (Number(s.novelai_seed) > 0 ? Number(s.novelai_seed) : randomSeed());
    const isV5 = model.includes('nai-diffusion-5');
    const parameters = {
        width, height, scale: Number(s.nai3Scale) || 5, sampler: s.novelai_sampler || 'k_dpmpp_2m_sde', steps: Number(s.novelai_steps) || 28,
        seed, n_samples: 1, image, mask, params_version: isV5 ? 4 : 3, prefer_brownian: true, autoSmea: false,
        strength, noise: 0, extra_noise_seed: seed, add_original_image: false, cfg_rescale: Number(s.cfg_rescale) || 0, controlnet_strength: 1,
        deliberate_euler_ancestral_bug: false, dynamic_thresholding: false, legacy: false, legacy_uc: false, legacy_v3_extend: false,
        normalize_reference_strength_multiple: false, noise_schedule: s.Schedule || 'karras', qualityToggle: true, skip_cfg_above_sigma: 19,
        ucPreset: 0, use_coords: false, image_format: 'png', img2img: { strength, color_correct: true }, inpaintImg2ImgStrength: strength,
        negative_prompt: negative,
        v4_prompt: { caption: { base_caption: prompt, char_captions: [] }, use_coords: false, use_order: true },
        v4_negative_prompt: { caption: { base_caption: negative, char_captions: [] }, use_coords: false, use_order: true },
    };
    if (isV5) delete parameters.noise_schedule;
    const r = await request(siteUrl('/ai/generate-image'), { method: 'POST', binary: true, headers: { 'Content-Type': 'application/json', Accept: '*/*', ...(key ? { Authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify({ action: 'infill', input: prompt, model, parameters, use_new_shared_trial: true }) });
    const buf = await r.bytes();
    if (!r.ok) throw Object.assign(new Error(explain(r.status, new TextDecoder().decode(buf))), { status: r.status, retryAfter: r.headers.get('Retry-After') });
    return imageFromResponse(buf);
}

export { MODELS, SAMPLERS, SCHEDULES, DEFAULTS, settings, buildParameters, ucpValue, explain, imageFromResponse, findPngs, toBraces, countWeightBlocks };

export function encodeVibe(image,information_extracted,model,signal){
    const key=authKey();
    return gate.run(async()=>{
        const r=await request(siteUrl('/ai/encode-vibe'),{method:'POST',binary:true,signal,
            headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},
            body:JSON.stringify({image,information_extracted,model})});
        if(!r.ok) throw Error('氛围编码失败 '+r.status);
        const bytes=await r.bytes();
        if(!bytes.length) throw Error('氛围编码为空');
        return toB64(bytes);
    });
}
