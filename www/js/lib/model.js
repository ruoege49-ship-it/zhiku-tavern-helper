// 照搬酒馆版智库 runtime.js 里的 __mod_model（画师库数据结构、画师串解析），不要手改逻辑
/**
 * 票册数据模型：画师、画师组、合集、例图模板、当前用票。
 * 纯数据和字符串处理，不碰界面。
 */

const DATA_VERSION = 1;

/** 例图构图：头像 1:1、胸像 3:4、立绘 9:16（竖着放，人才够大） */
const SHOTS = {
    head: { name: '头像', width: 1024, height: 1024, ratio: '1:1' },
    bust: { name: '胸像', width: 896, height: 1152, ratio: '3:4' },
    full: { name: '立绘', width: 768, height: 1344, ratio: '9:16' },
};
const BASE = '1boy, solo, male focus, adult';
const NEG = '1girl, female, multiple boys, child, text, watermark, signature';
const BG = 'simple background, white background';
// 正脸、居中：每位画师的例图构图一样，只比画风。
// 不再写 symmetrical / arms at sides / feet apart 这类「人体参考图」的词，也写明穿着和上色，免得画成剪影、人台
const FRONT = 'front view, facing viewer, looking at viewer, centered';
const NOT_FRONT = 'profile, from side, from above, from below, dutch angle, looking away, three-quarter view, extreme close-up, cropped head, head out of frame, multiple views';
// 不再在负面里禁 monochrome / greyscale / flat color、正面里写 full color：限色、黑白、平涂的画师会被逼着上色，皮肤变成一片红、橙、黄（「黄疸」）
const NOT_FLAT = 'silhouette, mannequin, faceless, reference sheet, character sheet, turnaround, anatomy chart, blank eyes';
const CLOTHED = 'detailed face, detailed eyes, casual clothes, shirt, pants';
const NOT_FLAT_V3 = 'silhouette, monochrome, greyscale, mannequin, faceless, reference sheet, character sheet, turnaround, anatomy chart, flat color, solid color, blank eyes';
const CLOTHED_V3 = 'detailed face, detailed eyes, casual clothes, shirt, pants, full color';
const DEFAULT_TEMPLATES = {
    sfw_head: { id: 'sfw_head', name: 'SFW 头像', nsfw: false, shot: 'head', positive: `${BASE}, portrait, headshot, head and shoulders, ${FRONT}, detailed face, detailed eyes, shirt, light smile, ${BG}`, negative: `${NEG}, ${NOT_FRONT}, ${NOT_FLAT}, hands` },
    sfw_bust: { id: 'sfw_bust', name: 'SFW 胸像', nsfw: false, shot: 'bust', positive: `${BASE}, upper body, ${FRONT}, ${CLOTHED}, ${BG}`, negative: `${NEG}, ${NOT_FRONT}, ${NOT_FLAT}` },
    sfw_full: { id: 'sfw_full', name: 'SFW 立绘', nsfw: false, shot: 'full', positive: `${BASE}, full body, standing, ${FRONT}, ${CLOTHED}, shoes, ${BG}`, negative: `${NEG}, ${NOT_FRONT}, ${NOT_FLAT}, cropped` },
    nsfw_head: { id: 'nsfw_head', name: 'NSFW 头像', nsfw: true, shot: 'head', positive: `nsfw, ${BASE}, portrait, headshot, head and shoulders, ${FRONT}, detailed face, detailed eyes, blush, sweat, parted lips, half-closed eyes, ${BG}`, negative: `${NEG}, ${NOT_FRONT}, ${NOT_FLAT}, hands` },
    nsfw_bust: { id: 'nsfw_bust', name: 'NSFW 胸像', nsfw: true, shot: 'bust', positive: `nsfw, ${BASE}, upper body, ${FRONT}, detailed face, shirtless, pectorals, nipples, sweat, ${BG}`, negative: `${NEG}, ${NOT_FRONT}, ${NOT_FLAT}` },
    nsfw_full: { id: 'nsfw_full', name: 'NSFW 立绘', nsfw: true, shot: 'full', positive: `nsfw, ${BASE}, full body, standing, ${FRONT}, detailed face, completely nude, penis, ${BG}`, negative: `${NEG}, ${NOT_FRONT}, ${NOT_FLAT}, cropped` },
};
/** 0.8.x 的「证件照式」默认模板（没改过的换成上面的新版） */
const OLD_TEMPLATE_TEXT2 = (() => {
    // 正脸、正对镜头、居中：每位画师的例图构图一样，只比画风
    const FRONT = 'front view, facing viewer, looking at viewer, straight-on, centered, symmetrical composition';
    const NOT_FRONT = 'profile, from side, from above, from below, dutch angle, tilted head, head tilt, looking away, looking to the side, three-quarter view, extreme close-up, close-up of eye, cropped head, head out of frame, multiple views';
    const T = {
        sfw_head: { id: 'sfw_head', name: 'SFW 头像', nsfw: false, shot: 'head', positive: `${BASE}, portrait, headshot, head and shoulders, ${FRONT}, neutral expression, closed mouth, ${BG}`, negative: `${NEG}, ${NOT_FRONT}, hands` },
        sfw_bust: { id: 'sfw_bust', name: 'SFW 胸像', nsfw: false, shot: 'bust', positive: `${BASE}, upper body, ${FRONT}, standing straight, arms at sides, neutral expression, ${BG}`, negative: `${NEG}, ${NOT_FRONT}` },
        sfw_full: { id: 'sfw_full', name: 'SFW 立绘', nsfw: false, shot: 'full', positive: `${BASE}, full body, standing, ${FRONT}, arms at sides, feet apart, ${BG}`, negative: `${NEG}, ${NOT_FRONT}, cropped` },
        nsfw_head: { id: 'nsfw_head', name: 'NSFW 头像', nsfw: true, shot: 'head', positive: `nsfw, ${BASE}, portrait, headshot, head and shoulders, ${FRONT}, blush, sweat, parted lips, half-closed eyes, ${BG}`, negative: `${NEG}, ${NOT_FRONT}, hands` },
        nsfw_bust: { id: 'nsfw_bust', name: 'NSFW 胸像', nsfw: true, shot: 'bust', positive: `nsfw, ${BASE}, upper body, ${FRONT}, shirtless, pectorals, nipples, sweat, ${BG}`, negative: `${NEG}, ${NOT_FRONT}` },
        nsfw_full: { id: 'nsfw_full', name: 'NSFW 立绘', nsfw: true, shot: 'full', positive: `nsfw, ${BASE}, full body, standing, ${FRONT}, completely nude, penis, ${BG}`, negative: `${NEG}, ${NOT_FRONT}, cropped` },
    };

    return T;
})();
/** 上一版的默认模板（没改过的会换成上面的新版） */
const OLD_TEMPLATE_TEXT = (() => {
    const BASE = '1boy, solo, male focus, adult';
const NEG = '1girl, female, multiple boys, child, text, watermark, signature';
const BG = 'simple background, white background';
const T = {
    sfw_head: { id: 'sfw_head', name: 'SFW 头像', nsfw: false, shot: 'head', positive: `${BASE}, portrait, close-up, face focus, looking at viewer, ${BG}`, negative: NEG },
    sfw_bust: { id: 'sfw_bust', name: 'SFW 胸像', nsfw: false, shot: 'bust', positive: `${BASE}, upper body, looking at viewer, ${BG}`, negative: NEG },
    sfw_full: { id: 'sfw_full', name: 'SFW 立绘', nsfw: false, shot: 'full', positive: `${BASE}, full body, standing, looking at viewer, ${BG}`, negative: `${NEG}, cropped` },
    nsfw_head: { id: 'nsfw_head', name: 'NSFW 头像', nsfw: true, shot: 'head', positive: `nsfw, ${BASE}, portrait, close-up, face focus, blush, sweat, parted lips, half-closed eyes, looking at viewer, ${BG}`, negative: NEG },
    nsfw_bust: { id: 'nsfw_bust', name: 'NSFW 胸像', nsfw: true, shot: 'bust', positive: `nsfw, ${BASE}, upper body, shirtless, pectorals, nipples, sweat, looking at viewer, ${BG}`, negative: NEG },
    nsfw_full: { id: 'nsfw_full', name: 'NSFW 立绘', nsfw: true, shot: 'full', positive: `nsfw, ${BASE}, full body, standing, completely nude, penis, looking at viewer, ${BG}`, negative: `${NEG}, cropped` },
};

    return T;
})();
for (const t of Object.values(DEFAULT_TEMPLATES)) { t.width = SHOTS[t.shot].width; t.height = SHOTS[t.shot].height; }
const OLD_DEFAULT_POS = ['1boy, solo, male focus, upper body, looking at viewer, simple background', 'nsfw, 1boy, solo, male focus, shirtless, upper body, looking at viewer, simple background'];

/** 一张例图是哪种构图（旧的 SFW/NSFW 例图算胸像） */
function shotOf(data, img) {
    const t = data.templates[img.template];
    if (t?.shot) return t.shot;
    const m = /_(head|bust|full)$/.exec(img.template || '');
    return m ? m[1] : 'bust';
}


function emptyData() {
    return {
        version: DATA_VERSION,
        artists: {},      // id -> { id, tag, note, images: [Img], createdAt }
        groups: {},       // id -> { id, name, note, members: [{artistId, weight}], extra, images: [Img], collections: [id], fav, createdAt, usedAt }
        collections: {},  // id -> { id, name, createdAt }
        templates: structuredClone(DEFAULT_TEMPLATES),
        active: null,     // { type: 'group'|'artist', id }
        oneShot: false,
        previousActive: null,
        bindingActive: false,
        beforeBinding: null,
        rotate: 'off',    // off | seq | random
        rotatePool: 'recent', // recent | fav | collection:<id>
        bindings: {},     // characterKey -> { type, id }
        recent: [],       // [{ type, id }]
        options: {
            imageExpanded: true,
            stripArtistFromFixed: true, // 用票时去掉固定提示词里原有的 artist: 词
            showStub: true,             // 界面上的小票根
            showChip: false,            // 输入框上方显示当前画师串
            lobbyShowNsfw: false,
        },
        lobby: { server: 'https://soundbox.192-255-236-219.sslip.io:8443/zhiku', nickname: '', invite: '' },
        characters: {},   // key -> 角色（见 chars.js）
        chatCast: {},     // 聊天 id -> { 角色 key: 开/关 }
        chatLook: {},     // 0.9.23：聊天 id -> { 角色 key: 按剧情记下的样子 { add:[{en,zh,k}], drop:[en], note, at } }
        chatLookAt: {},   // 0.9.23：聊天 id -> 上次按剧情记样子时聊天有几楼
        vibeGroups: {},   // id -> { id, name, vibes: [{ id, path, thumb, strength, info, encoded:{model: base64} }] }
        vibeActive: null,
        charRefGroups: {}, // id -> { id, name, refs: [{ id, path, type: character|both|style, strength }] }
        charRefActive: null,
        blockedTags: [],
        outfits: {},      // 衣柜里还没给谁穿的衣服：id -> { id, name, tags:[{en,zh}], image }
        blacklist: {},    // 画师 key -> { tag, note, at }  拉黑的画师
        studio: null,
        history: [],      // 历史生图：[{ id, url, thumb, raw, sent, from, at }]
        aiPresets: { active: 'tavern:', list: {}, fn: {}, markOn: {} }, // AI 预设：active = plain / tavern:预设名（空 = 酒馆现在用的）/ 自己的预设 id
    };
}

function normalizeData(raw) {
    const d = emptyData();
    if (!raw || typeof raw !== 'object') return d;
    for (const k of Object.keys(d)) if (raw[k] !== undefined) d[k] = raw[k];
    // 遇到结构错误时把原值留在对应对象内，补齐 UI 所需的结构。
    const record = v => v && typeof v === 'object' && !Array.isArray(v);
    function list(obj,key,valid){
        const value=obj[key];
        if(value==null){obj[key]=[];return;}
        const entries=Array.isArray(value)?value:record(value)?Object.values(value):[];
        if(!Array.isArray(value)||!entries.every(valid)){
            (obj.repairOriginals ||= []).push({field:key,value});
            obj[key]=entries.filter(valid);
        }
    }
    for(const field of ['artists','groups','characters','outfits','vibeGroups','charRefGroups']){
        if(!record(d[field])){
            (d.repairOriginals ||= []).push({field,value:d[field]});
            d[field]=Array.isArray(d[field])?Object.fromEntries(d[field].map((v,i)=>[v?.key||v?.id||String(i),v])):{};
        }
        for(const [id,rawItem] of Object.entries(d[field])){
            const item=record(rawItem)?rawItem:(d[field][id]={original:rawItem});
            if(field==='characters'){
                item.key ||= id;
                for(const k of ['appearance','outfits','aliases'])list(item,k,x=>x!=null);
            }else item.id ||= id;
            if(field==='artists'||field==='groups'){
                list(item,'images',record);
                if(field==='groups')list(item,'members',record);
            }
            if(field==='outfits')list(item,'tags',x=>x!=null);
            if(field==='vibeGroups')list(item,'vibes',record);
            if(field==='charRefGroups')list(item,'refs',record);
        }
    }
    list(d,'history',record);
    list(d,'recent',record);
    d.options = { ...emptyData().options, ...(raw.options || {}) };
    d.lobby = { ...emptyData().lobby, ...(raw.lobby || {}) };
    const rawT = { ...(raw.templates || {}) };
    for(const [id,t] of Object.entries(rawT))if(!record(t))rawT[id]={original:t};
    // 旧版的 SFW / NSFW 两个模板没改过就去掉（换成 头像/胸像/立绘），改过的留着
    for (const k of ['sfw', 'nsfw']) if (rawT[k] && OLD_DEFAULT_POS.includes(rawT[k].positive)) delete rawT[k];
    // 上一版（负面禁黑白、正面写 full color）没改过的，也换成新版
    const OLD3 = Object.fromEntries(Object.entries(DEFAULT_TEMPLATES).map(([k, t]) => [k, { positive: t.positive.split(CLOTHED).join(CLOTHED_V3), negative: t.negative.split(NOT_FLAT).join(NOT_FLAT_V3) }]));
    for (const set of [OLD_TEMPLATE_TEXT, OLD_TEMPLATE_TEXT2, OLD3]) for (const [k, old] of Object.entries(set)) if (rawT[k] && rawT[k].positive === old.positive && rawT[k].negative === old.negative) rawT[k] = { ...rawT[k], positive: DEFAULT_TEMPLATES[k].positive, negative: DEFAULT_TEMPLATES[k].negative };
    for (const t of Object.values(rawT)) t.shot ||= 'bust';
    d.templates = { ...structuredClone(DEFAULT_TEMPLATES), ...rawT };
    normalizeCollections(d);
    for (const a of Object.values(d.artists)) { a.images ||= []; a.note ||= ''; a.collections ||= []; a.tag = normalizeArtistTag(a.tag); }
    // 保留每个原始 ID，重名和异常标签交给用户处理。
    for (const g of Object.values(d.groups)) { g.images ||= []; g.members ||= []; g.collections ||= []; g.note ||= ''; g.extra ||= ''; g.neg ||= ''; }
    // 以前生图页的「预设」并进画师库（预设和画师串是一回事）
    if (raw.presets && typeof raw.presets === 'object') {
        for (const [name, p] of Object.entries(raw.presets)) {
            if (!String(p?.pos || '').trim()) continue;
            const r = createFromString(d, { name, text: p.pos, neg: p.neg, note: '从预设搬过来' });
            if (r?.type === 'group') d.groups[r.id].name = name;
        }
    }
    d.recent = Array.isArray(d.recent) ? d.recent : [];
    d.history = Array.isArray(d.history) ? d.history : [];
    if (!d.aiPresets || typeof d.aiPresets !== 'object') d.aiPresets = { active: 'tavern:', list: {}, fn: {}, markOn: {} };
    d.aiPresets.list ||= {}; d.aiPresets.fn ||= {}; d.aiPresets.markOn ||= {};
    if (typeof d.aiPresets.active !== 'string') d.aiPresets.active = 'tavern:';
    // 打开时不自动删任何画师串：存了就留着，没用的让人自己删
    d.recent = d.recent.filter(r => r.type !== 'group' || d.groups[r.id]);
    return d;
}

/** 同一位画师的几种写法合成一位：留带空格或下划线的写法（danbooru 的写法），一样的话留例图多的 */
function mergeDupArtists(d) {
    for (const a of Object.values(d.artists)) {
        const t = String(a.tag || '').replace(/^artist\s*:\s*artist[ _](?!collaboration)/i, 'artist:');
        if (t !== a.tag && t.replace(/^artist:/, '').trim()) a.tag = t;
    }
    const loose = a => artistKey(a.tag).replace(/[\s_]+/g, '');
    const score = a => (/[ _]/.test(a.tag.replace(/^artist:/i, '').trim()) ? 1000 : 0) + (a.images?.length || 0) * 10 + (/[A-Z]/.test(a.tag) ? 0 : 1);
    const byKey = new Map();
    for (const a of Object.values(d.artists)) { const k = loose(a); if (!k) continue; (byKey.get(k) || byKey.set(k, []).get(k)).push(a); }
    const moved = new Map();
    for (const list of byKey.values()) {
        if (list.length < 2) continue;
        list.sort((x, y) => score(y) - score(x) || (x.createdAt || 0) - (y.createdAt || 0));
        const keep = list[0];
        keep.images ||= [];
        for (const a of list.slice(1)) {
            const imageKey = x => x.id || x.path || x.url || JSON.stringify(x);
            const seen = new Set(keep.images.map(imageKey));
            for (const im of a.images || []) { const key = imageKey(im); if (!seen.has(key)) { seen.add(key); keep.images.push(im); } }
            if (a.note && !String(keep.note || '').includes(a.note)) keep.note = [keep.note, a.note].filter(Boolean).join('；');
            keep.collections = [...new Set([...(keep.collections || []), ...(a.collections || [])])];
            if (a.fav) keep.fav = true;
            moved.set(a.id, keep.id);
            delete d.artists[a.id];
        }
    }
    if (!moved.size) return;
    for (const g of Object.values(d.groups)) {
        const seen = new Set();
        g.members = (g.members || []).map(m => moved.has(m.artistId) ? { ...m, artistId: moved.get(m.artistId) } : m).filter(m => !seen.has(m.artistId) && seen.add(m.artistId));
    }
    const remap = ref => ref?.type === 'artist' && moved.has(ref.id) ? { type: 'artist', id: moved.get(ref.id) } : ref;
    for (const key of ['active', 'previousActive', 'beforeBinding']) if (d[key]) d[key] = remap(d[key]);
    d.recent = (Array.isArray(d.recent) ? d.recent : []).map(remap).filter(Boolean);
    for (const [key, ref] of Object.entries(d.bindings || {})) d.bindings[key] = remap(ref);
}

// Move misclassified quality tags back into prompt text without losing example images.
function migrateNonArtists(d, fake) {
    for (const g of Object.values(d.groups)) {
        const bad = g.members.filter(m => fake(d.artists[m.artistId]));
        if (!bad.length) continue;
        g.members = g.members.filter(m => !bad.includes(m));
        const words = bad.map(m => {
            const word = d.artists[m.artistId].tag.replace(/^artist\s*:\s*/i, '').trim();
            const weight = Number.isFinite(Number(m.weight)) ? Number(m.weight) : 1;
            return Math.abs(weight - 1) < 0.001 ? word : `${fmtWeight(weight)}::${(/[\d.]$/.test(String(word ?? '')) ? word + ' ' : word)}::`;
        });
        g.extra = [g.extra, ...words].filter(Boolean).join(', ');
    }
    const moved = new Map();
    for (const a of Object.values(d.artists)) {
        if (!fake(a)) continue;
        let ref = null;
        if (a.images?.length) {
            const word = a.tag.replace(/^artist\s*:\s*/i, '').trim(), base = 'g_' + a.id;
            let gid = base, n = 0;
            while (d.groups[gid] && d.groups[gid].migratedArtistId !== a.id) gid = base + '_m' + (++n);
            const g = d.groups[gid] ||= { id:gid, migratedArtistId:a.id, name:word, note:a.note || '原来误存成画师，例图留在这里', extra:word, neg:a.neg || '', members:[], images:[], collections:[] };
            const seen = new Set(g.images.map(x => JSON.stringify(x)));
            for (const img of a.images) if (!seen.has(JSON.stringify(img))) { g.images.push(img); seen.add(JSON.stringify(img)); }
            g.collections = [...new Set([...g.collections, ...(a.collections || [])])];
            ref = {type:'group',id:gid};
        }
        moved.set(a.id,ref); delete d.artists[a.id];
    }
    const remap = ref => ref?.type === 'artist' && moved.has(ref.id) ? moved.get(ref.id) : ref;
    for (const key of ['active','previousActive','beforeBinding']) if (d[key]) d[key] = remap(d[key]);
    d.recent = (Array.isArray(d.recent) ? d.recent : []).map(remap).filter(Boolean);
    for (const [key,ref] of Object.entries(d.bindings || {})) { const next=remap(ref); if(next)d.bindings[key]=next;else delete d.bindings[key]; }
}

const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ───────────── 画师串解析 ─────────────

/** 画师名统一写法，用来判断是不是同一位画师 */
function artistKey(tag) {
    return String(tag || '').toLowerCase().replace(/^(\s*artist\s*:\s*)+/, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
}

/** 把裸画师名补成 artist:xxx */
function normalizeArtistTag(text) {
    let t = String(text || '').trim().replace(/^(artist\s*:\s*)+/i, 'artist:').replace(/\s*:+\s*$/, '');
    if (!t) return '';
    if (!/^artist\s*:/i.test(t)) t = 'artist:' + t;
    return t.replace(/^artist\s*:\s*/i, 'artist:');
}

const round2 = n => Math.round(n * 100) / 100;
function fmtWeight(w) { return String(round2(w)); }

/** 按顶层逗号拆分（括号里的逗号不拆） */
function splitTop(text) {
    const out = [];
    let depth = 0, cur = '';
    for (const ch of text) {
        if (ch === '{' || ch === '[' || ch === '(') depth++;
        if (ch === '}' || ch === ']' || ch === ')') depth = Math.max(0, depth - 1);
        if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur);
    return out.map(s => s.trim()).filter(Boolean);
}

/** 把一个词外层的 {} [] 换算成权重（NAI：一层 {} ×1.05，一层 [] ÷1.05） */
function unwrapBrackets(tok) {
    let w = 1, t = tok.trim();
    for (;;) {
        if (t.startsWith('{') && t.endsWith('}')) { w *= 1.05; t = t.slice(1, -1).trim(); continue; }
        if (t.startsWith('[') && t.endsWith(']')) { w /= 1.05; t = t.slice(1, -1).trim(); continue; }
        break;
    }
    return { text: t, weight: w };
}

/**
 * 把一段提示词拆成词，每个词带权重和是否是画师。
 * 支持 1.2::a, b:: 写法、{} [] 写法。
 */
function cleanArtistPrefixes(text) {
    return String(text || '').replace(/\b(?:artist\s*:\s*){2,}/gi,'artist:');
}
function tokenize(text) {
    text=cleanArtistPrefixes(text);
    const tokens = [];
    const src = String(text || '');
    const re = /(-?\d+(?:\.\d+)?)::([\s\S]*?)::/g;
    let last = 0, m;
    const pushPlain = (chunk, outer = 1) => {
        for (const raw of splitTop(chunk)) {
            const { text: t, weight } = unwrapBrackets(raw);
            if (!t) continue;
            // artist:4k 这类不是画师：去掉 artist:，当普通词
            if (/^artist\s*:/i.test(t) && fakeArtistName(t)) { tokens.push({ text: t.replace(/^artist\s*:\s*/i, '').trim(), weight: round2(weight * outer), isArtist: false, raw: null }); continue; }
            tokens.push({ text: t, weight: round2(weight * outer), isArtist: /^artist\s*:/i.test(t), raw: outer === 1 ? raw : null });
        }
    };
    let gid = 0;
    while ((m = re.exec(src))) {
        pushPlain(src.slice(last, m.index));
        const before = tokens.length;
        pushPlain(m[2], Number(m[1]));
        const grp = { id: ++gid, raw: m[0], n: tokens.length - before };
        for (let i = before; i < tokens.length; i++) Object.defineProperty(tokens[i], 'grp', { value: grp, enumerable: false });
        last = re.lastIndex;
    }
    pushPlain(src.slice(last));
    return tokens;
}

function tokenToText(t) {
    if (t.raw) return t.raw;
    return Math.abs(t.weight - 1) < 0.001 ? t.text : `${fmtWeight(t.weight)}::${(/[\d.]$/.test(String(t.text ?? '')) ? t.text + ' ' : t.text)}::`;
}

/** 画师串 → { members: [{tag, weight}], extra } */
function parseArtistString(text) {
    const toks = tokenize(text);
    const members = [], extra = [];
    for (const t of toks) {
        if (t.isArtist) members.push({ tag: normalizeArtistTag(t.text), weight: t.weight });
        else extra.push(tokenToText(t));
    }
    return { members, extra: extra.join(', ') };
}

/** 去掉提示词里所有 artist: 词，其他词原样保留 */
function stripArtists(text) {
    return tokenize(text).filter(t => !t.isArtist).map(tokenToText).join(', ');
}

/** 粘贴画师名时顺手带进来的质量词、年份等，不当成画师 */
const NOT_ARTIST = /^(masterpiece|best[ _]quality|amazing[ _]quality|great[ _]quality|good[ _]quality|normal[ _]quality|bad[ _]quality|worst[ _]quality|high[ _]quality|low[ _]quality|ultra[ -_]?detailed|highres|absurdres|very[ _]aesthetic|aesthetic|year[ _]\d{4}|\d{4}|no[ _]text|artist[ _]collaboration|chibi|chibi[ _]inset|chibi[ _]only|super[ _]deformed|deformed|oversized[ _]head|small[ _]body|big[ _]head|[23]-head-tall|multiple[ _]views|incredibly[ _]absurdres|clean[ _]rendering|[\w -]+[ _]emphasis|[\w -]+[ _]rendering|semi-realistic[ _]skin|full[ _]color|anime[ _]coloring|flat[ _]color|stunning[ _]quality|high[ _]resolution|(?:finely[ _])?detailed[ _](?:eyes|hair|face|skin|features|irises|clothes)|rating:.*|1boy|1girl|solo|nsfw|sfw|\d{1,2}k|\d{1,2}k[ _]wallpaper|\d{3,4}p|uhd|fhd|hd|hdr|ultra[ _]hd|high[ _]res(?:olution)?|hi[ _-]?res|lowres|low[ _]res(?:olution)?|newest|latest|oldest|recent|early|mid|old|official[ _]art|wallpaper|best|top[ _]quality|(?:extremely|highly|very|ultra|hyper)[ _-]?detailed|intricate[ _]details?|sharp[ _]focus|depth[ _]of[ _]field|cinematic[ _]lighting|perfect[ _]anatomy|detailed[ _]background|score_\d+(?:_up)?|source_\w+|mini[ _]person|flat[ _]colou?r|lineart|line[ _]art|no[ _]lineart|monochrome|greyscale|sketch|simple[ _]background|white[ _]background|cel[ _]shading|watercolor(?:[ _]\(medium\))?|traditional[ _]media|pixel[ _]art|realistic|photorealistic|3d|thick[ _]outlines)$/i;
/** artist:4k、artist:masterpiece 这类：带了 artist: 但明显不是画师 */
const fakeArtistName = text => {
    const tag = String(text || '').replace(/^artist\s*:\s*/i, '').trim();
    return NOT_ARTIST.test(tag) || /^(?:(?:ultra|very|highly|extremely|hyper)[ _-]?)?detailed$|^(?:illustration|anime(?: style)?|best|quality)$/i.test(tag) || /[<>]/.test(tag);
};

/** 清理误加的画师前缀，保留原有权重及真正的画师名。 */
const cleanFakeArtists = text => cleanArtistPrefixes(text).replace(/\bartist\s*:\s*([^,:{}\[\]()\n]+(?:\([^()\n]*\))?)/gi, (m, n) => fakeArtistName(n) ? n.trim() : m);

/** 把一串画师名（换行或逗号隔开）拆成一个个画师 */
function parseArtistList(text) {
    const out = [];
    const seen = new Set();
    for (const line of String(text || '').split(/\n+/)) {
        for (const t of tokenize(line)) {
            if (!t.isArtist && NOT_ARTIST.test(t.text.trim())) continue;
            const tag = normalizeArtistTag(t.text);
            const k = artistKey(tag);
            if (!tag || seen.has(k)) continue;
            seen.add(k);
            out.push({ tag, weight: t.weight });
        }
    }
    return out;
}

/**
 * 批量用：一行一串。
 * 这一行里有 artist: 开头的词 → 整行就是一个画师串（别的词原样跟着）；
 * 没有 artist: → 当成一串画师名，一个个拆开。
 */
/** 普通词（画风、质量、构图），不是画师名 */
const BATCH_GENERAL = /^(?:\d+(?:boy|girl|other)s?|solo|male|female|nsfw|sfw|rating:.*|year[ _]\d{4}|\d{4}|artist[ _]collaboration|newest|oldest|recent|masterpiece|absurdres|highres|lowres|very aesthetic|aesthetic|no text|uncensored|.*quality.*)$/i;
const BATCH_STYLE_WORD = /\b(?:background|lighting|light|lights|detailed|details?|emphasis|style|shading|colou?rs?|composition|focus|texture|fabric|depth of field|illustration|anime|realistic|photorealistic|sketch|painting|watercolor|lineart|cinematic|atmosphere|scenery|portrait)\b/i;
const batchNameLike = t => !/[<>:]/.test(t) && t.split(/\s+/).length <= 3 && !BATCH_GENERAL.test(t) && !BATCH_STYLE_WORD.test(t);
/** 一个词加上 artist:（保留前面的权重） */
const batchWithArtist = raw => /artist\s*:/i.test(raw) ? raw : raw.replace(/^(\s*(?:-?\d+(?:\.\d+)?::)?\s*[{\[(]*\s*)/, '$1artist:');
/** 一串词 → 一个批量单位（只有一位不带权重的画师时就是单个画师） */
function batchUnit(parts) {
    const text = parts.map(x => x.trim()).filter(Boolean).join(', ');
    if (!text) return null;
    const p = parseArtistString(text);
    if (!p.members.length) return null; // 一位画师都没有（只有 year 2025、detailed 这类词）的不算画师串
    if (p.members.length === 1 && !p.extra && Math.abs(p.members[0].weight - 1) < 0.001) return { tag: p.members[0].tag, weight: 1, key: artistKey(p.members[0].tag) };
    return { text, members: p.members, key: text.toLowerCase() };
}
/**
 * 批量用：
 * - <artist>…</artist> 写法：每个 artist 块里的是画师，后面跟着的 <style> 等块是画风词，合起来算一串；
 * - 一行里有 artist: 开头的词，或者混着画风、质量词 → 整行就是一个画师串（光秃秃的画师名自动补 artist:）；
 * - 一行全是画师名 → 一个个拆开。
 */
function parseBatchLines(text) {
    const out = [], seen = new Set();
    const push = u => { if (u && !seen.has(u.key)) { seen.add(u.key); const { key, ...rest } = u; out.push(rest); } };
    const src = String(text || '');
    const SEC = /<([a-z_][\w-]*)[^>]*>([\s\S]*?)<\/\1\s*>/gi;
    if ([...src.matchAll(SEC)].some(m => /artist/i.test(m[1]))) {
        let cur = null, pre = [];
        for (const m of src.matchAll(SEC)) {
            const words = m[2].split(/[,\n]/).map(t => t.trim()).filter(t => t && !/^<\/?[\w-]+>$/.test(t));
            if (/artist/i.test(m[1])) { if (cur) push(batchUnit(cur)); cur = [...words.map(batchWithArtist), ...pre]; }
            else if (cur) cur.push(...words); else pre.push(...words);
        }
        if (cur) push(batchUnit(cur));
        return out;
    }
    // 「34 剪影色块｜黑块剪影+一点粉色」这种带中文、没有 artist: 的单独一行：是下一串的名字，不是画师
    let label = '';
    const push0 = push;
    const pushNamed = u => {
        if (u && label) {
            if (!u.text) { u.text = u.tag; u.members = [{ tag: u.tag, weight: u.weight ?? 1 }]; delete u.tag; }
            u.name = label;
        }
        label = ''; push0(u);
    };
    for (const line of src.split(/\n+/).map(x => x.replace(/<\/?[\w-]+[^>]*>/g, ' ').trim()).filter(Boolean)) {
        const push = pushNamed;
        const toks = splitTop(line).map(t => t.trim()).filter(Boolean);
        if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(line) && !tokenize(line).some(t => t.isArtist) && toks.length <= 2) {
            label = line.replace(/^\s*(?:\d+[.、:：)）]?\s*|[#＃]+\s*)/, '').trim().slice(0, 40);
            continue;
        }
        const bare = t => t.replace(/^\s*-?\d+(?:\.\d+)?::/, '').replace(/::\s*$/, '').replace(/[{}\[\]]/g, '').trim();
        if (tokenize(line).some(t => t.isArtist)) push(batchUnit([line]));
        else if (label) push(batchUnit(toks.map(t => batchNameLike(bare(t)) ? batchWithArtist(t) : t)));
        else if (!toks.every(t => batchNameLike(bare(t)))) {
            push(batchUnit(toks.map(t => batchNameLike(bare(t)) ? batchWithArtist(t) : t)));
        } else {
            for (const m of parseArtistList(line)) push({ ...m, key: artistKey(m.tag) });
        }
    }
    return out;
}

// ───────────── 增删查 ─────────────

function findArtistByTag(data, tag) {
    const k = artistKey(normalizeArtistTag(tag));
    return Object.values(data.artists).find(a => artistKey(a.tag) === k) || null;
}

function ensureArtist(data, tag) {
    const t = normalizeArtistTag(tag);
    if (!t) return null;
    let a = findArtistByTag(data, t);
    if (!a) {
        a = { id: uid('a_'), tag: t, note: '', images: [], createdAt: Date.now() };
        data.artists[a.id] = a;
    }
    return a;
}

/** 由一段画师串建立：只有一位画师 → 单个画师；两位以上 → 画师组 */
function createFromString(data, { name, text, note = '', collections = [], neg = '', forceGroup = false }) {
    const { members, extra } = parseArtistString(text);
    if (!members.length && !extra) return null;
    neg = String(neg || '').trim();
    if (!forceGroup && members.length === 1 && !extra && !neg && Math.abs(members[0].weight - 1) < 0.001) {
        const a = ensureArtist(data, members[0].tag);
        if (note && !a.note) a.note = note;
        return { type: 'artist', id: a.id };
    }
    const g = {
        id: uid('g_'), name: name || members.map(m => m.tag.replace(/^artist:/, '')).slice(0, 2).join(' + ') || extra.split(',').slice(0, 2).join(',').trim(),
        note, extra, neg, collections, fav: false, images: [], createdAt: Date.now(), usedAt: 0,
        members: members.map(m => ({ artistId: ensureArtist(data, m.tag).id, weight: m.weight })),
    };
    if (String(text || '').trim()) g.raw = String(text).trim();
    data.groups[g.id] = g;
    return { type: 'group', id: g.id };
}

/** Overwrite only content; keep identity, examples, tags, notes and character bindings. */
function overwriteGroup(data, ref, text, neg) {
    const g = ref?.type === 'group' && data.groups[ref.id];
    if (!g) throw new Error('原画师串已被删除，请另存为新串');
    const raw = String(text || '').trim();
    if (!raw) throw new Error('画师串是空的，请先填写再保存');
    const p = parseArtistString(raw);
    g.members = p.members.map(m => ({ artistId: ensureArtist(data, m.tag).id, weight: m.weight }));
    g.extra = p.extra; g.raw = raw; g.neg = String(neg || '').trim();
    return { type: 'group', id: g.id };
}
function groupsContaining(data, artistId) {
    return Object.values(data.groups).filter(g => g.members.some(m => m.artistId === artistId));
}

function deleteArtist(data, id) {
    delete data.artists[id];
    for (const g of Object.values(data.groups)) g.members = g.members.filter(m => m.artistId !== id);
    cleanupRefs(data);
}
function deleteGroup(data, id) {
    delete data.groups[id];
    cleanupRefs(data);
}
function cleanupRefs(data) {
    const exists = r => r && (r.type === 'group' ? data.groups[r.id] : data.artists[r.id]);
    if (!exists(data.active)) data.active = null;
    if (!exists(data.previousActive)) data.previousActive = null;
    data.recent = data.recent.filter(exists);
    for (const k of Object.keys(data.bindings)) if (!exists(data.bindings[k])) delete data.bindings[k];
}

// ───────────── 票 → 提示词 ─────────────

function resolveTicket(data, ref) {
    if (!ref) return null;
    if (ref.type === 'group') return data.groups[ref.id] ? { ...ref, item: data.groups[ref.id] } : null;
    return data.artists[ref.id] ? { ...ref, item: data.artists[ref.id] } : null;
}

function ticketName(data, ref) {
    const t = resolveTicket(data, ref);
    if (!t) return '';
    return t.type === 'group' ? t.item.name : t.item.tag.replace(/^artist:/, '');
}

/** 画师组的内容指纹：画师 + 权重 + 其他词。原样保存的那串和现在的画师、权重对得上，才原样输出 */
function groupSig(members, extra) {
    return members.map(m => artistKey(m.tag) + '@' + round2(Number(m.weight ?? 1))).join('|') + '#' + String(extra || '').replace(/\s+/g, ' ').trim();
}
const rawSigCache = new Map();
function rawStillValid(data, g) {
    if (!g.raw) return false;
    let sig = rawSigCache.get(g.raw);
    if (sig === undefined) { const p = parseArtistString(g.raw); sig = groupSig(p.members, p.extra); rawSigCache.set(g.raw, sig); }
    return sig === groupSig(g.members.map(m => ({ tag: data.artists[m.artistId]?.tag || '', weight: m.weight })), g.extra);
}
function ticketString(data,ref) { return cleanArtistPrefixes(renderTicket(data,ref)); }
function renderTicket(data, ref) {
    const t = resolveTicket(data, ref);
    if (!t) return '';
    if (t.type === 'artist') return t.item.tag;
    // 用户写的那串原样发：{artist:a}、1.2::a, b::、顺序、小数位都不动
    if (rawStillValid(data, t.item)) return cleanFakeArtists(t.item.raw);
    const parts = t.item.members
        .map(m => ({ a: data.artists[m.artistId], w: Number(m.weight) || 1 }))
        .filter(x => x.a)
        .map(({ a, w }) => Math.abs(w - 1) < 0.001 ? a.tag : `${fmtWeight(w)}::${(/[\d.]$/.test(String(a.tag ?? '')) ? a.tag + ' ' : a.tag)}::`);
    if (t.item.extra) parts.push(t.item.extra);
    return parts.join(', ');
}

/** 画师与画师串各自保存的默认负面 */
function ticketNeg(data, ref) {
    const t = resolveTicket(data, ref);
    return String(t?.item?.neg || '');
}

function ticketCover(data, ref) {
    const t = resolveTicket(data, ref);
    if (!t) return null;
    const pick = imgs => imgs.find(i => !i.nsfw && shotOf(data, i) === 'head') || imgs.find(i => !i.nsfw) || imgs[0];
    return t.item.images.find(i=>i.path===t.item.cover) || pick(t.item.images) || null;
}

function touchRecent(data, ref) {
    data.recent = [ref, ...data.recent.filter(r => !(r.type === ref.type && r.id === ref.id))].slice(0, 20);
    if (ref.type === 'group' && data.groups[ref.id]) data.groups[ref.id].usedAt = Date.now();
}

function sameRef(a, b) { return !!a && !!b && a.type === b.type && a.id === b.id; }

/** 轮换：从票池里挑下一张 */
function rotationPool(data) {
    const p = data.rotatePool || 'recent';
    if (p === 'fav') return Object.values(data.groups).filter(g => g.fav).map(g => ({ type: 'group', id: g.id }));
    if (p.startsWith('collection:')) {
        const cid = p.slice(11);
        return Object.values(data.groups).filter(g => g.collections.includes(cid)).map(g => ({ type: 'group', id: g.id }));
    }
    // 最近用过的票按名字排个固定顺序，免得轮换时在两张票之间来回跳
    return data.recent.slice(0, 8).slice().sort((a, b) => ticketName(data, a).localeCompare(ticketName(data, b)));
}
function nextInRotation(data) {
    const pool = rotationPool(data).filter(r => resolveTicket(data, r));
    if (pool.length < 2) return null;
    if (data.rotate === 'random') {
        const others = pool.filter(r => !sameRef(r, data.active));
        return others[Math.floor(Math.random() * others.length)];
    }
    const i = pool.findIndex(r => sameRef(r, data.active));
    return pool[(i + 1) % pool.length];
}

// ───────────── 生图页：在正面提示词里换画师 ─────────────

const tokKey = t => t.text.toLowerCase().replace(/_/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * 把正面提示词里的画师换成新的画师串，其他词原样保留。
 * oldExtra：上一个画师组自带的附加词（如 year 2025），换掉时一起去掉。
 * 新画师串放在最前面，重复的词只留一个。
 */
function replaceArtists(text, newStr, oldExtra = '') {
    const drop = new Set(tokenize(oldExtra).map(tokKey));
    const keep = tokenize(text).filter(t => !t.isArtist && !drop.has(tokKey(t)));
    // 新画师串原样放最前面，不拆开重写
    const seen = new Set(tokenize(newStr).map(tokKey));
    const out = String(newStr || '').trim() ? [String(newStr).trim()] : [];
    for (const t of keep) {
        const k = tokKey(t);
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(tokenToText(t));
    }
    return out.join(', ');
}

/** 一段提示词里的画师，对应画师库里的哪一张（画师组要求画师和权重都一样） */
function findTicketForString(data, text) {
    const { members } = parseArtistString(text);
    if (!members.length) return null;
    const sig = arr => arr.map(m => artistKey(m.tag) + '@' + round2(m.weight)).sort().join('|');
    const want = sig(members);
    for (const g of Object.values(data.groups)) {
        const ms = g.members.map(m => ({ tag: data.artists[m.artistId]?.tag || '', weight: Number(m.weight) || 1 }));
        if (sig(ms) === want) return { type: 'group', id: g.id };
    }
    if (members.length === 1) {
        const a = findArtistByTag(data, members[0].tag);
        if (a) return { type: 'artist', id: a.id };
    }
    return null;
}

/** 把几段提示词接在一起，重复的词只留第一次出现的 */
function mergeTags(...texts) {
    const seen = new Set();
    const out = [];
    const toks = tokenize(texts.filter(Boolean).join(', '));
    for (let i = 0; i < toks.length; i++) {
        const t = toks[i];
        if (t.grp && t.grp.n > 1) {
            const members = toks.slice(i, i + t.grp.n).filter(x => x.grp === t.grp), keys = members.map(tokKey);
            if (members.length === t.grp.n && keys.every(k => !seen.has(k))) { keys.forEach(k => seen.add(k)); out.push(t.grp.raw.trim()); i += members.length - 1; continue; }
        }
        const k = tokKey(t);
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(tokenToText(t));
    }
    return out.join(', ');
}

// ───────────── 画师黑名单 ─────────────

function banInfo(data, tag) {
    return data.blacklist?.[artistKey(normalizeArtistTag(tag))] || null;
}
function setBan(data, tag, note) {
    const t = normalizeArtistTag(tag);
    data.blacklist ||= {};
    data.blacklist[artistKey(t)] = { tag: t, note: note || '', at: Date.now() };
}
function unBan(data, tag) {
    delete data.blacklist?.[artistKey(normalizeArtistTag(tag))];
}
/** 一段提示词里出现了哪些拉黑的画师 */
function bannedIn(data, text) {
    return tokenize(text).filter(t => t.isArtist).map(t => banInfo(data, t.text)).filter(Boolean);
}
/** 画师组里有没有拉黑的画师 */
function groupBanned(data, g) {
    return (g.members || []).map(m => data.artists[m.artistId]).filter(a => a && banInfo(data, a.tag));
}

export { cleanArtistPrefixes, DATA_VERSION, fakeArtistName, cleanFakeArtists, SHOTS, DEFAULT_TEMPLATES, shotOf, emptyData, normalizeData, uid, artistKey, normalizeArtistTag, fmtWeight, tokenize, parseArtistString, stripArtists, parseArtistList, parseBatchLines, findArtistByTag, ensureArtist, createFromString, overwriteGroup, groupsContaining, deleteArtist, deleteGroup, resolveTicket, ticketName, ticketString, ticketNeg, ticketCover, touchRecent, sameRef, rotationPool, nextInRotation, replaceArtists, findTicketForString, mergeTags, banInfo, setBan, unBan, bannedIn, groupBanned };

// 酒馆以 collections ID 保存画师标签，旧备份也会用名字、对象或映射。
function normalizeCollections(d){
    const byId=Object.create(null),alias=new Map();
    function add(key,value){
        const id=String(value?.id||key);
        if(!id||['constructor','prototype','__proto__'].includes(id))return;
        const name=String(value?.name||value?.label||(typeof value==='string'?value:id)).trim();
        byId[id]??={...(typeof value==='object'?value:{}),id,name};
        alias.set(String(key),id);alias.set(id,id);alias.set(name,id);
        return id;
    }
    for(const [key,v] of Object.entries(d.collections||{}))add(key,v);
    for(const item of [...Object.values(d.groups),...Object.values(d.artists)]){
        let src=item.collections??item.collectionIds??item.labels??item.tags??[];
        if(typeof src==='string')src=src.split(/[,，]/);
        if(!Array.isArray(src))src=Object.keys(src).filter(k=>src[k]);
        item.collections=[...new Set(src.map(v=>{
            const id=String(v?.id||v?.name||v||'').trim();
            return alias.get(id)||add(id,v);
        }).filter(Boolean))];
    }
    d.collections={...byId};
}
export function syncFixed(d,templates=d.templates){
    const a=d.app||={};a.fixed||=[];
    const seen=a.templateLinks||={};
    for(const [key,t] of Object.entries(templates||{})){
        const pos=String(t?.positive||'').trim(),neg=String(t?.negative||'').trim();
        const def=DEFAULT_TEMPLATES[key];
        if(!pos||def&&pos===def.positive&&neg===def.negative)continue;
        const fp=JSON.stringify([key,pos,neg]);
        if(Object.hasOwn(seen,fp))continue;
        let f=a.fixed.find(f=>f.t===pos&&(f.neg||'')===neg);
        if(!f){
            f={id:uid('f'),n:String(t.name||key),t:pos,neg,tags:Array.isArray(t.tags)?t.tags.filter(x=>typeof x==='string'):[]};
            a.fixed.push(f);a.fixedImported=true;
        }
        seen[fp]=f.id;
    }
}

export function tagPool(d,keys){
    const all=Object.values(d.artists);
    if(!keys?.length)return all;
    const matches=it=>it.collections?.some(id=>keys.includes(id));
    const members=new Set(Object.values(d.groups).filter(matches).flatMap(g=>g.members.map(m=>m.artistId)));
    return all.filter(a=>matches(a)||members.has(a.id));
}
