// 智库 APP：生图页、参数、历史、看图、参考图、选角色、固定词
import { $, $$, esc, S, D, A, save, toast, errText, onSheet, onPage, onTab, openSheet, closeSheet, push, back, tab, initNav, ask, pick, menu, knob, seg, segSet, longPress, dayLabel, saveFile, saveToAlbum, M, db } from './ui.js';
import * as N from './lib/nai.js';
import * as AI from './lib/ai.js';
import { qualityPresets } from './lib/quality.js';
import { initLib, renderLib, setActive } from './lib.js';
import { initCharacters } from './characters.js';
import { initDraw } from './draw.js';
import { initShare } from './share.js';
import { initComic } from './comic.js';
import { initSettings, naiCfg, zip } from './settings.js';
import { extras, putTrash, restoreTrash, retryGenerate } from './lib/extras.js';
import { addLog } from './lib/log.js';
import { initEditor } from './editor.js';
import { initFindArt } from './find-art.js';
import { initCodeShare, shareItem } from './code-share.js';
import { startBatch, updateBatch, finishBatch, waitBatch } from './batch-notify.js';
import { initBlockUi } from './block-ui.js';

export const VERSION = '0.2.0';

// ═════ 启动 ═════
async function boot() {
    let raw = null;
    try { raw = await db.loadData(); } catch (e) { console.error(e); }
    // 未知字段原样留着（酒馆版导进来的、以后版本加的），再用酒馆版的 normalizeData 补齐
    S.data = raw ? { ...raw, ...M.normalizeData(structuredClone(raw)) } : M.emptyData();
    if (raw?.app) S.data.app = raw.app;
    const a = A();
    a.gen ||= { pos: '', size: '竖', count: 1, steps: 28, free: true, cw: 1024, ch: 1536 };
    a.paramSets ||= [{ id: 'daily', name: '日常', gen: { size: '竖', count: 1, steps: 28, free: true, cw: 1024, ch: 1536 }, nai: {} }];
    a.paramSetId ||= 'daily';
    a.fixed ||= [];
    a.nai ||= {}; if (a.nai.appRetryCount == null) a.nai.appRetryCount = 2;
    a.cast ||= []; a.castPins ||= []; a.castRecent ||= [];
    if (a.useRef == null) a.useRef = true;
    applyTheme();
    db.setTavernBase(a.tavernUrl);
    AI.configureAi({ getData: D, save });
    N.configureNai({ getSettings: naiCfg, onNotice: m => toast(m), getComic: () => D().options });
    initNav(); initBlockUi(); initEditor(); initGen(); initParams(); initCast(); initFixed(); initLib(); initFindArt(); initCodeShare(); initSettings(); initCharacters(); initDraw(); initShare(); initComic();
    renderGen(); showHero();
    if (!raw) save({ flush: true });
}
export function applyTheme() { const t = A().theme; if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }

// ═════ 生图页 ═════
const SIZES = { '竖': [832, 1216], '横': [1216, 832], '方': [1024, 1024] };
const G = () => A().gen;
export const sizeOf = () => { const g = G(); if (g.size === '自定') return [Math.max(64, Math.round((+g.cw || 1024) / 64) * 64), Math.max(64, Math.round((+g.ch || 1536) / 64) * 64)]; return SIZES[g.size] || SIZES['竖']; };
const fixedOn = () => A().fixed.filter(f => f.on);
const castList = () => A().cast.map(k => D().characters?.[k]).filter(Boolean);
function costs() {
    const g = G(), [w, h] = sizeOf();
    const extra = !!A().ref || (A().useRef && castList().some(c => c.charRef && D().charRefGroups?.[c.charRef]?.refs?.length) && N.charRefSupported());
    return g.free ? extra : (g.count > 1 || g.steps > 28 || w * h > 1024 * 1024 || extra);
}
export function renderGen() {
    const d = D(), g = G();
    const name = d.active ? M.ticketName(d, d.active) : '';
    $('#artName').textContent = (d.active && extras(d).blocked[`${d.active.type}:${d.active.id}`] ? '⊘ ' : '') + (name || '没选');
    const t = d.active && M.resolveTicket(d, d.active);
    $('#artCount').textContent = t ? (t.type === 'group' ? `${t.item.members.length} 位` : '单个画师') : '';
    const cs = castList();
    $('#entCast').innerHTML = cs.length ? cs.slice(0, 3).map(c => `<i data-av="${esc(c.key)}"></i>`).join('') + `<b style="font-weight:400">${cs.length > 3 ? '+' + (cs.length - 3) : cs.length === 1 ? esc(c0name(cs[0])) : cs.length + ' 个'}</b>` : '没选';
    paintAvatars($('#entCast'));
    const on = fixedOn();
    $('#entFixed').textContent = on.length ? (on.length === 1 ? on[0].n : on[0].n + ' 等 ' + on.length + ' 个') : '没开';
    $('#entRef').innerHTML = A().ref ? `<img id="entRefImg" alt="">已加` : '加一张';
    if (A().ref) db.thumbUrl(A().ref.path).then(t => { const i = $('#entRefImg'); if (i) i.src = t.url; });
    const [w, h] = sizeOf();
    $('#parTxt').textContent = `${paramLabel()}　${costs() ? '会花 Anlas' : '不花 Anlas'}`;
    $('#goNote').textContent = costs() ? '会花 Anlas' : '不花 Anlas';
    if ($('#pos').value !== g.pos && document.activeElement !== $('#pos')) $('#pos').value = g.pos;
}
const c0name = c => c.name || c.key;
async function paintAvatars(root) {
    for (const i of root.querySelectorAll('[data-av]')) {
        const c = D().characters?.[i.dataset.av]; const p = c?.avatar || c?.image;
        if (p) { const t = await db.thumbUrl(p).catch(() => null); if (t?.url) { i.style.backgroundImage = `url("${t.url}")`; i.textContent = ''; continue; } }
        i.textContent = (c?.name || '?').slice(0, 1);
    }
}
let heroPath = null;
export async function showHero(path) {
    const h = D().history;
    path ||= h[0]?.url || null;
    heroPath = path;
    const img = $('#heroImg');
    $('#heroEmpty').hidden = !!path;
    if (!path) { img.classList.remove('on'); img.removeAttribute('src'); return; }
    const u = await db.imageUrl(path);
    if (heroPath !== path) return;
    img.onload = () => img.classList.add('on'); img.src = u;
}
function initGen() {
    $('#artBtn').onclick = () => openSheet('arts');
    $('#pos').addEventListener('input', () => { G().pos = $('#pos').value; save(); });
    $('#toTags').onclick = async () => {
        const t = $('#pos').value.trim(); if (!t) { toast('先写画什么'); return; }
        const b = $('#toTags'); if (b.disabled) return; b.disabled = true; b.querySelector('span').textContent = '在写…';
        try { const out = await AI.translateToTags(t, { expand: !!A().plug?.expand }); $('#pos').value = out; G().pos = out; save(); toast('已改成标签', () => { $('#pos').value=t; G().pos=t; save(); }); }
        catch (e) { toast(errText(e)); } finally { b.disabled = false; b.querySelector('span').textContent = 'AI 写成标签'; }
    };
    $('#go').onclick = generate;
    $('#hero').onclick = () => { if (heroPath) openSheet('viewer', { path: heroPath }); };
    onSheet.arts = () => {
        const d = D(), rec = d.recent.filter(r => M.resolveTicket(d, r));
        const all = Object.values(d.groups).sort((a, b) => (b.usedAt || b.createdAt || 0) - (a.usedAt || a.createdAt || 0)).map(g => ({ type: 'group', id: g.id }));
        const seen = new Set(); const list = [...rec, ...all].filter(r => { const k = r.type + r.id; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 80);
        $('#artList').innerHTML = list.length ? list.map(r => { const t = M.resolveTicket(d, r), cur = M.sameRef(r, d.active); return `<button class="qf artrow" data-t="${r.type}" data-id="${esc(r.id)}"><i class="sw" data-cover="${esc(r.type + ':' + r.id)}"></i><span class="t"><b style="font-weight:${cur ? 600 : 400}">${esc(M.ticketName(d, r))}</b><br><small class="sub">${r.type === 'group' ? t.item.members.length + ' 位' : '单个画师'}${t.item.model ? '　' + esc(modelShort(t.item.model)) : ''}</small></span>${cur ? '<span class="box on"></span>' : ''}</button>`; }).join('') : '<div class="empty"><p>画师库还是空的</p><button class="pbtn" id="goLib">去画师库</button></div>';
        $('#goLib')?.addEventListener('click', () => { closeSheet(); tab('lib'); });
        for (const i of $$('#artList [data-cover]')) { const [type, id] = i.dataset.cover.split(':'); const c = M.ticketCover(d, { type, id }); if (c) db.thumbUrl(c.path).then(t => { i.style.backgroundImage = `url("${t.url}")`; }); }
    };
    $('#artList').onclick = e => { const b = e.target.closest('[data-id]'); if (!b) return; setActive({ type: b.dataset.t, id: b.dataset.id }); closeSheet(); };
    // 看图
    onSheet.viewer = async ({ path }) => {
        const item = D().history.find(h => h.url === path);
        $('#vImg').src = await db.imageUrl(path);
        $('#vPrompt').textContent = item?.sent ? item.sent.prompt + (item.sent.chars?.length ? ' | ' + item.sent.chars.join(' | ') : '') : '';
        const acts = [['i2i', '拿这张垫图'], ['save', '存为例图'], ['album', '下载到相册'], ['again', '用这套提示词再来'], ['del', '删掉这张']];
        $('#vActs').innerHTML = acts.map(([k, t]) => `<button class="qf${k === 'del' ? ' danger' : ''}" data-a="${k}">${t}</button>`).join('');
        $('#vActs').onclick = e => { const b = e.target.closest('[data-a]'); if (b) viewerAct(b.dataset.a, path, item); };
    };
    initHistory(); initRef();
}
const modelShort = m => (N.MODELS.find(x => x[0] === m)?.[1] || m).replace('NAI Diffusion ', 'NAI ');

async function viewerAct(a, path, item) {
    try {
        if (a === 'i2i') { A().ref = { path, strength: A().ref?.strength ?? 0.7 }; save(); closeSheet(); renderGen(); toast('已放进垫图'); }
        if (a === 'save') {
            const d = D(); if (!d.active) { toast('先选一个画师串'); return; }
            const t = M.resolveTicket(d, d.active); const im = await db.putImage(await db.imageDataUrl(path));
            t.item.images.push({ id: M.uid('i'), path: im.path, nsfw: /\bnsfw\b/i.test(item?.sent?.prompt || ''), template: '', createdAt: Date.now() });
            save(); closeSheet(); renderLib(); toast('已存为 ' + M.ticketName(d, d.active) + ' 的例图');
        }
        if (a === 'album') { await saveToAlbum(await db.imageDataUrl(path), `智库_${new Date(item?.at || Date.now()).toISOString().slice(0, 10)}.png`); toast('已存到相册'); }
        if (a === 'again') { if (item?.sent?.prompt) { closeSheet(); generate({ raw: item.sent }); } }
        if (a === 'del') {
            if (!(await ask({ title: '删掉这张图？', ok: '删除', danger: true }))) return;
            const d = D(), row = putTrash(d, 'image', item?.id || path, '图 1 张', item ? [item] : []);
            d.history = d.history.filter(h => h.url !== path);
            save(); showHero(); toast('已放进回收站', () => { const old = restoreTrash(d, row.id); if (!old) return; d.history.unshift(...old.value); save(); showHero(); });
        }
    } catch (e) { toast(errText(e)); }
}

// ── 拼提示词 ──
const stripNotes = t => { let r = String(t || ''), prev; do { prev = r; r = r.replace(/（[^（）]*）/g, ''); } while (r !== prev); return r; };
const joinTags = arr => arr.map(x => stripNotes(x).trim().replace(/^,+|,+$/g, '').trim()).filter(Boolean).join(', ');
function dropRepeats(text, ...before) {
    const seen = new Set(M.tokenize(before.filter(Boolean).join(', ')).map(t => t.text.toLowerCase()));
    return M.tokenize(text).filter(t => { const k = t.text.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).map(t => t.raw || (Math.abs(t.weight - 1) < 0.001 ? t.text : `${M.fmtWeight(t.weight)}::${t.text}::`)).join(', ');
}
const tagText = arr => (Array.isArray(arr) ? arr : []).map(x => typeof x === 'string' ? x : x?.en).filter(Boolean).join(', ');
const GENDER_WORD = /^1?(?:boy|girl|other)s?$/i;
export function genderOf(c) { const t = (c.appearance || []).map(x => String(x.en || x).toLowerCase()).find(x => /^1?(boy|girl|other)$/.test(x)); return t ? t.replace(/^1/, '') : (c.gender || 'girl'); }
function lookTags(c) {
    const tag = String(c?.canonTag || '').trim();
    if (!c?.canonOn || !tag) return tagText((c?.appearance || []).filter(x => !GENDER_WORD.test(String(x.en || x).trim())));
    const rest = c.canonKeepLook ? tagText((c.appearance || []).filter(x => !GENDER_WORD.test(String(x.en || '').trim()))) : '';
    return [tag, rest].filter(Boolean).join(', ');
}
function charPrompt(c) {
    const o = c.outfitMode === 'fixed' ? (c.outfits || []).find(x => x.id === c.outfitId) || c.outfits?.[0] : null;
    const accessories = (o?.accessories || []).map(id => D().outfits?.[id]).filter(Boolean);
    return joinTags([genderOf(c), lookTags(c), tagText(o?.tags), ...accessories.map(a => tagText(a.tags))]);
}
function peopleTags(cs) {
    const n = { girl: 0, boy: 0, other: 0 }; for (const c of cs) n[genderOf(c)]++;
    const w = (k, s) => n[k] ? (n[k] === 1 ? `1${k}` : `${n[k]}${k}s`) : '';
    return joinTags([w('boy'), w('girl'), w('other'), cs.length === 1 ? 'solo' : '']);
}
async function posEnglish(text) {
    const g = G();
    if (!AI.hasChinese(text)) return text;
    if (g.posZh === text && g.posEn) return g.posEn;
    if (!AI.currentApi()) {
        if (/nai-diffusion-5/.test(naiCfg().novelaimode)) return text;
        throw new Error('NovelAI 4.5 看不懂中文：先点「AI 写成标签」，或者到设置 → AI 预设加一个接口');
    }
    toast('先把中文写成标签…');
    const en = await AI.translateToTags(text);
    g.posZh = text; g.posEn = en; save();
    return en;
}
async function fixedEnglish(f) { if (!AI.hasChinese(f.t)) return f.t; if (f.en && f.zh === f.t) return f.en; f.en = await AI.translateToTags(f.t); f.zh = f.t; save(); return f.en; }
async function composeNow() {
    const d = D(), s = naiCfg();
    const artist = d.active ? M.ticketString(d, d.active) : '';
    const aneg = d.active ? M.ticketNeg(d, d.active) : '';
    const cs = castList();
    const pos = await posEnglish(G().pos.trim());
    const fixed = []; for (const f of fixedOn()) fixed.push(await fixedEnglish(f));
    const q = qualityPresets({ ...s, UCP_novelai: N.ucpValue(s) });
    if (String(s.UCP_novelai) === 'custom') q.ucp = String(s.UCP_custom || '').trim();
    const body = joinTags([peopleTags(cs), pos, ...fixed]);
    const positive = joinTags([artist, body, String(s.AQT_novelai) !== '' ? dropRepeats(q.aqt, body) : '']);
    const negative = joinTags([q.ucp, aneg, ...cs.map(c => c.negative || '')]);
    const multi = cs.length > 1;
    const chars = multi ? cs.map(c => ({ prompt: charPrompt(c), uc: '' })) : [];
    const single = cs.length === 1 ? charPrompt(cs[0]) : '';
    let director = null;
    if (A().useRef && N.charRefSupported()) {
        const refs = cs.flatMap(c => D().charRefGroups?.[c.charRef]?.refs || []);
        if (refs.length) director = await Promise.all(refs.map(async r => ({ key: M.uid('k'), data: (await db.imageDataUrl(r.path)).split(',')[1], type: r.type || 'character', strength: Number(r.strength ?? 0.6) })));
    }
    return { positive: single ? joinTags([artist, peopleTags(cs), single, pos, ...fixed, dropRepeats(q.aqt, body + ', ' + single)]) : positive, negative, chars, director };
}
async function i2iImage(path, w, h) {
    const src = await db.imageDataUrl(path);
    const im = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('垫图打不开')); i.src = src; });
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    const k = Math.max(w / im.naturalWidth, h / im.naturalHeight); const dw = im.naturalWidth * k, dh = im.naturalHeight * k;
    x.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh);
    return c.toDataURL('image/png').split(',')[1];
}
let busy = false;
export async function generate({ raw } = {}) {
    if (busy) { N.stopQueue(); return; }
    const s = naiCfg();
    if (s.naiMode !== 'site' && !String(s.naiKey || '').trim()) { toast('先到设置 → NovelAI 填 key'); push('settings'); return; }
    const g = G();
    if (!raw && !g.pos.trim() && !castList().length && !D().active) { toast('先写画什么'); return; }
    const hero = $('#hero'), go = $('#go');
    busy = true; hero.classList.add('busy'); go.firstChild.textContent = '停止';
    let batchTotal=0,batchDone=0,batchFailed=0;
    try {
        const [w, h] = raw ? [raw.params?.width || sizeOf()[0], raw.params?.height || sizeOf()[1]] : sizeOf();
        if (A().ref && g.free && !raw && !(await ask({ title: '垫图会花 Anlas', desc: 'Opus 免费出图不能带垫图。还是要生成吗？', ok: '照样生成' }))) return;
        const p = raw ? { positive: raw.prompt, negative: raw.negative, chars: (raw.chars || []).map(c => ({ prompt: c })), director: null } : await composeNow();
        const i2i = !raw && A().ref ? { image: await i2iImage(A().ref.path, w, h), strength: A().ref.strength ?? 0.7, noise: 0 } : null;
        const cfg = { ...s, novelai_steps: String(g.steps), naiFreeOnly: String(!!g.free) };
        const model = (D().active && M.resolveTicket(D(), D().active)?.item?.model) || null;
        const n = raw ? 1 : g.count;
        if(n>1){batchTotal=n;await startBatch(n);}
        let last = null;
        for (let k = 0; k < n; k++) {
            if(batchTotal)await waitBatch();
            const r = await retryGenerate(() => N.withModel(model, () => withCfg(cfg, () => N.generate({ ...p, width: w, height: h, i2i, appRetryManaged: true }))), {
                count: s.appRetryCount ?? 2,
                onRetry: (attempt, max, error) => {
                    go.firstChild.textContent = `重试 ${attempt}/${max}`;
                    addLog('出图', '出图自动重试', { service: 'NovelAI', status: error.status || 0, retry: `${attempt}/${max}` }, true);
                }
            });
            const im = await db.putImage(r.image);
            const item = { id: M.uid('h'), url: im.path, thumb: im.path, w: im.w, h: im.h, sent: r.sent, from: '生图', at: Date.now() };
            D().history.unshift(item); last = im.path; save();
            if(batchTotal){batchDone++;await updateBatch(batchDone,batchTotal);}
            showHero(im.path);
            if (n > 1) toast(`第 ${k + 1} 张，共 ${n} 张`);
        }
        A().castRecent = [...A().cast, ...A().castRecent.filter(k => !A().cast.includes(k))].slice(0, 20);
        if (D().active) M.touchRecent(D(), D().active);
        save();
        if (last && n === 1) $('#hero').animate?.([{ opacity: .6 }, { opacity: 1 }], { duration: 300 });
    } catch (e) { if (e?.name !== 'AbortError') { batchFailed++; toast(errText(e)); } }
    finally { if(batchTotal)await finishBatch(batchDone,batchFailed); busy = false; hero.classList.remove('busy'); go.firstChild.textContent = '生成'; renderGen(); }
}
// 生图参数临时盖在设置上（步数、只出不花）
async function withCfg(over, fn) { S.naiOver = over; try { return await fn(); } finally { S.naiOver = null; } }

// ── 参数面板 ──
let stepSet;
const PARAM_GEN = ['size', 'count', 'steps', 'free', 'cw', 'ch'];
const PARAM_NAI = ['novelaimode', 'novelai_sampler', 'Schedule', 'nai3Scale', 'cfg_rescale', 'UCP_novelai', 'UCP_custom', 'AQT_novelai'];
const paramValues = () => ({ gen: Object.fromEntries(PARAM_GEN.map(k => [k, G()[k]])), nai: Object.fromEntries(PARAM_NAI.map(k => [k, A().nai?.[k] ?? N.DEFAULTS[k]])) });
const activeParam = () => A().paramSets?.find(x => x.id === A().paramSetId);
const paramDirty = () => { const p = activeParam(); if (!p) return true; const cur = paramValues(); return PARAM_GEN.some(k => cur.gen[k] !== p.gen[k]) || PARAM_NAI.some(k => cur.nai[k] !== (p.nai[k] ?? N.DEFAULTS[k])); };
const paramLabel = () => (activeParam()?.name || '自定') + (paramDirty() ? '　改过' : '');
function renderParamCards() {
    const root = $('#paramCards'); if (!root) return;
    root.innerHTML = A().paramSets.map(p => `<button class="param-card${p.id === A().paramSetId ? ' on' : ''}" data-id="${esc(p.id)}"><b>${esc(p.name)}</b><small>${esc(p.gen.size)}　${p.gen.steps} 步　${p.gen.free ? '不花' : '会花'}</small></button>`).join('');
}
function initParams() {
    const sheet = $('#sh-params');
    sheet.insertAdjacentHTML('afterbegin', '<div class="rowb param-head"><div class="param-cards" id="paramCards"></div><button class="tb" id="paramSave" aria-label="存成一套">＋ 存成一套</button></div>');
    $('#paramCards').onclick = e => { const b = e.target.closest('[data-id]'); if (!b) return; const p = A().paramSets.find(x => x.id === b.dataset.id); if (!p) return; Object.assign(G(), p.gen); Object.assign(A().nai ||= {}, p.nai); A().paramSetId = p.id; save(); paramSync(); toast('已换成 ' + p.name); };
    $('#paramSave').onclick = async () => { const name = await ask({ title: '存成一套参数', ok: '保存', input: '', placeholder: '方案名字' }); if (!name) return; const p = { id: M.uid('ps_'), name, ...paramValues() }; A().paramSets.push(p); A().paramSetId = p.id; save(); paramSync(); toast('已存成 ' + name); };
    longPress($('#paramCards'), '.param-card', async (_, el) => {
        const p = A().paramSets.find(x => x.id === el.dataset.id); if (!p) return;
        const choice = await menu(p.name, [{ t: '改名' }, { t: '用现在的设置覆盖' }, { t: '删除这套参数', danger: true }]);
        if (choice === 0) { const name = await ask({ title: '改方案名', ok: '保存', input: p.name }); if (name) p.name = name; }
        if (choice === 1 && await ask({ title: '覆盖「' + p.name + '」？', ok: '覆盖' })) Object.assign(p, paramValues());
        if (choice === 2 && A().paramSets.length > 1 && await ask({ title: '删除「' + p.name + '」？', ok: '删除', danger: true })) { A().paramSets = A().paramSets.filter(x => x !== p); if (A().paramSetId === p.id) A().paramSetId = A().paramSets[0].id; }
        save(); paramSync();
    });
    seg($('#segSize'), v => { G().size = v; $('#customRow').hidden = v !== '自定'; paramSync(); });
    seg($('#segCount'), v => { const g = G(); g.count = +v; if (g.count > 1 && g.free) { g.free = false; toast('多张会花 Anlas'); } paramSync(); });
    stepSet = knob($('#stepK'), 1, 50, 28, v => { const g = G(); g.steps = v; $('#stepN').textContent = v; if (v > 28 && g.free) { g.free = false; toast('超过 28 步会花 Anlas'); } paramSync(); });
    for (const id of ['cw', 'ch']) $('#' + id).addEventListener('change', () => { G()[id] = Math.max(64, Math.round((+$('#' + id).value || 1024) / 64) * 64); $('#' + id).value = G()[id]; paramSync(); });
    $('#freeT').onclick = () => { const g = G(); g.free = !g.free; if (g.free) { if (g.count > 1) g.count = 1; if (g.steps > 28) g.steps = 28; } paramSync(); };
    onSheet.params = paramSync;
}
function paramSync() {
    const g = G(), [w, h] = sizeOf();
    segSet($('#segSize'), g.size); segSet($('#segCount'), g.count);
    $('#customRow').hidden = g.size !== '自定'; $('#cw').value = g.cw; $('#ch').value = g.ch;
    $('#sizeTxt').textContent = `${w}×${h}${g.free && w * h > 1024 * 1024 ? ' → 出图时压到 1024×1024 以内' : ''}`;
    stepSet(g.steps, true); $('#stepN').textContent = g.steps;
    $('#freeT').classList.toggle('on', !!g.free); $('#freeT .box').classList.toggle('on', !!g.free);
    renderParamCards(); save(); renderGen();
}

// ── 历史 ──
let hisShown = 0, hisObs = null;
const hisSelected = new Set();
function historySelection() {
    $('#hisActions').hidden = !hisSelected.size;
    $('#hisN').textContent = `选了 ${hisSelected.size} 张`;
    $$('#hisGrid [data-p]').forEach(b => b.classList.toggle('selected', hisSelected.has(b.dataset.p)));
}
function initHistory() {
    onPage.history = () => { hisShown = 0; hisSelected.clear(); $('#hisGrid').innerHTML = ''; $('#hisViewN').textContent = (A().historyCols || 3) + ' 列'; $('#hisGrid').dataset.cols = A().historyCols || 3; historySelection(); moreHistory(); };
    hisObs = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) moreHistory(); }, { root: $('#hisScroll'), rootMargin: '400px' });
    hisObs.observe($('#hisMore'));
    $('#hisView').onclick = () => { A().historyCols = A().historyCols === 4 ? 3 : 4; $('#hisViewN').textContent = A().historyCols + ' 列'; $('#hisGrid').dataset.cols = A().historyCols; save(); };
    $('#hisAll').onclick = () => { if (hisSelected.size === D().history.length) hisSelected.clear(); else D().history.forEach(h => hisSelected.add(h.url)); historySelection(); };
    $('#hisGrid').onclick = e => {
        const day = e.target.closest('[data-day]');
        if (day) { const paths = D().history.filter(h => dayLabel(h.at) === day.dataset.day).map(h => h.url); const all = paths.every(p => hisSelected.has(p)); paths.forEach(p => all ? hisSelected.delete(p) : hisSelected.add(p)); historySelection(); return; }
        const b = e.target.closest('[data-p]'); if (!b) return;
        if (hisSelected.size) { hisSelected.has(b.dataset.p) ? hisSelected.delete(b.dataset.p) : hisSelected.add(b.dataset.p); historySelection(); return; }
        showHero(b.dataset.p); openSheet('viewer', { path: b.dataset.p });
    };
    longPress($('#hisGrid'), '[data-p]', (_, b) => { hisSelected.add(b.dataset.p); historySelection(); });
    $('#hisGrid').addEventListener('pointermove', e => { if (!hisSelected.size || !e.buttons) return; const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('#hisGrid [data-p]'); if (b && !hisSelected.has(b.dataset.p)) { hisSelected.add(b.dataset.p); historySelection(); } });
    $('#hisActions').onclick = async e => {
        const a = e.target.closest('[data-hact]')?.dataset.hact; if (!a) return;
        const picked = D().history.filter(h => hisSelected.has(h.url));
        try {
            if (a === 'album') for (const h of picked) await saveToAlbum(await db.imageDataUrl(h.url), `智库_${h.id}.png`);
            if (a === 'export') { const files = []; for (const h of picked) { const u = await db.imageDataUrl(h.url); const s = atob(u.split(',')[1]); files.push({ name: h.id + '.png', data: Uint8Array.from(s, x => x.charCodeAt(0)) }); } await saveFile('智库历史图片.zip', zip(files)); }
            if (a === 'delete') {
                if (!(await ask({ title: `删除 ${picked.length} 张图？`, ok: '删除', danger: true }))) return;
                const d = D(), row = putTrash(d, 'image', 'batch', `图 ${picked.length} 张`, picked);
                d.history = d.history.filter(h => !hisSelected.has(h.url));
                save(); showHero(); onPage.history();
                toast('已放进回收站', () => { const old = restoreTrash(d, row.id); if (!old) return; d.history.unshift(...old.value); save(); onPage.history(); showHero(); });
            }
            if (a !== 'delete') { hisSelected.clear(); historySelection(); }
            if (a !== 'delete') toast('已处理 ' + picked.length + ' 张');
        } catch (error) { toast(errText(error)); }
    };
}
let hisLoading = false;
function moreHistory() {
    const h = D().history; $('#hisMore').textContent = h.length ? '' : '还没有出过图';
    if (!$('#history').classList.contains('on') || hisShown >= h.length) return;
    const part = h.slice(hisShown, hisShown + 60); let html = '', lastDay = hisShown ? dayLabel(h[hisShown - 1].at) : '';
    for (const it of part) { const day = dayLabel(it.at); if (day !== lastDay) { html += `<div class="hisday"><span>${day}</span><button data-day="${esc(day)}">这天全选</button></div>`; lastDay = day; } html += `<button data-p="${esc(it.url)}" aria-label="${day} 的图"></button>`; }
    $('#hisGrid').insertAdjacentHTML('beforeend', html);
    for (const b of [...$('#hisGrid').querySelectorAll('button:not([data-l])')]) { b.dataset.l = 1; db.thumbUrl(b.dataset.p).then(t => { b.style.backgroundImage = `url("${t.url}")`; }); }
    hisShown += part.length;
}

// ── 参考图（垫图） ──
let refSet;
function initRef() {
    refSet = knob($('#refK'), 1, 99, 70, v => { if (A().ref) { A().ref.strength = v / 100; $('#refN').textContent = v; save(); } });
    onSheet.ref = async () => {
        const r = A().ref; $('#refPrev').hidden = !r; $('#refClear').hidden = !r;
        if (r) { $('#refImg').src = (await db.thumbUrl(r.path)).url; const v = Math.round((r.strength ?? 0.7) * 100); refSet(v, true); $('#refN').textContent = v; }
    };
    $('#refFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const im = await db.putImage(f); A().ref = { path: im.path, strength: 0.7 }; save(); renderGen(); closeSheet(); toast('已加参考图'); } catch (er) { toast(errText(er)); } };
    $('#refClear').onclick = () => { A().ref = null; save(); renderGen(); closeSheet(); };
}

// ═════ 选入画角色 ═════
let castQ = '', canonHits = [], canonTimer = null, canonFor = '';
function initCast() {
    onSheet.cast = () => { castQ = ''; $('#castQ').value = ''; canonHits = []; $('#refToggle').classList.toggle('on', !!A().useRef); $('#refToggle .box').classList.toggle('on', !!A().useRef); renderCast(); };
    $('#castQ').oninput = () => { castQ = $('#castQ').value.trim(); renderCast(); clearTimeout(canonTimer); if (castQ.length >= 2 && AI.currentApi()) canonTimer = setTimeout(() => findCanon(castQ), 700); };
    $('#castDone').onclick = () => { closeSheet(); renderGen(); };
    $('#refToggle').onclick = () => { A().useRef = !A().useRef; $('#refToggle .box').classList.toggle('on', A().useRef); save(); renderGen(); };
    const body = $('#castBody');
    // 点一下选上 / 取消
    body.addEventListener('click', e => {
        const t = e.target.closest('.ct'); if (t) { const k = t.dataset.c, a = A(); a.cast = a.cast.includes(k) ? a.cast.filter(x => x !== k) : [...a.cast, k]; t.classList.toggle('sel', a.cast.includes(k)); t.setAttribute('aria-pressed', a.cast.includes(k)); $('#castN').textContent = a.cast.length; save(); return; }
        const f = e.target.closest('[data-addfan]'); if (f) { addCanon(canonHits[+f.dataset.addfan]); return; }
        if (e.target.closest('[data-newc]')) newChar(castQ);
    });
    // 长按置顶；在置顶里长按可以拖动换位置
    let drag = null;
    longPress(body, '.ct', (e, t) => {
        const k = t.dataset.c, a = A();
        if (t.closest('#pinGrid')) { drag = { t, id: e.pointerId }; t.classList.add('lift'); try { t.setPointerCapture(e.pointerId); } catch { } return; }
        a.castPins = [k, ...a.castPins.filter(x => x !== k)]; save(); toast('已置顶 ' + (D().characters[k]?.name || '')); renderCast();
    });
    body.addEventListener('pointermove', e => { if (!drag) return; const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('#pinGrid .ct'); if (el && el !== drag.t) { const g = $('#pinGrid'), arr = [...g.children]; const i = arr.indexOf(drag.t), j = arr.indexOf(el); g.insertBefore(drag.t, i < j ? el.nextSibling : el); } });
    const end = () => { if (!drag) return; drag.t.classList.remove('lift'); A().castPins = [...$('#pinGrid').children].map(x => x.dataset.c); save(); drag = null; };
    body.addEventListener('pointerup', end); body.addEventListener('pointercancel', end);
}
const charHay = c => [c.name, ...(c.aliases || []), c.canonTag, c.work].filter(Boolean).join(' ').toLowerCase();
function tile(c) { const sel = A().cast.includes(c.key); return `<button class="ct${sel ? ' sel' : ''}" data-c="${esc(c.key)}" aria-pressed="${sel}"><i data-av="${esc(c.key)}"></i><span>${esc(c.name)}<br><span class="sub" style="font-weight:400">${esc(c.canonOn && c.work ? c.work : { girl: '女', boy: '男', other: '其他' }[genderOf(c)])}</span></span></button>`; }
function renderCast() {
    const chars = Object.values(D().characters || {}).filter(c => c && c.key);
    const a = A(); let h = '';
    if (castQ) {
        const q = castQ.toLowerCase(); const mine = chars.filter(c => charHay(c).includes(q));
        if (canonHits.length) h += '<div class="shd"><h2>认出来的同人</h2></div>' + canonHits.map((r, i) => { const have = chars.find(c => c.canonTag === r.canon); return `<div class="qf"><i style="width:44px;height:44px;flex-shrink:0;background:var(--ph)"></i><span style="flex:1"><b style="font-weight:600">${esc(r.zh)}</b><br><small class="sub sm">${esc(r.canon)}${r.work ? '　' + esc(r.work) : ''}</small></span><button class="tb" data-addfan="${i}">${have && a.cast.includes(have.key) ? '已选' : '选上'}</button></div>`; }).join('');
        if (mine.length) h += '<div class="shd"><h2>你的角色</h2></div><div class="cg">' + mine.map(tile).join('') + '</div>';
        if (!mine.length && !canonHits.length) h = `<p class="sub mt20">${canonFor === castQ ? '没找到「' + esc(castQ) + '」' : AI.currentApi() && castQ.length >= 2 ? '在认…' : '没找到「' + esc(castQ) + '」'}</p><button class="tb" data-newc>新建这个角色</button>`;
    } else if (!chars.length) {
        h = '<div class="empty"><p>还没有角色，搜个名字试试，同人能直接认出来</p></div>';
    } else {
        const by = k => chars.find(c => c.key === k);
        const pins = a.castPins.map(by).filter(Boolean), pinK = new Set(pins.map(c => c.key));
        const recent = a.castRecent.map(by).filter(c => c && !pinK.has(c.key));
        const used = new Set([...pinK, ...recent.map(c => c.key)]);
        const fans = chars.filter(c => !used.has(c.key) && c.canonOn && c.canonTag);
        const groups = {}; for (const c of chars) if (!used.has(c.key) && !(c.canonOn && c.canonTag)) (groups[c.cardName || c.card || '自建'] ||= []).push(c);
        const sec = (t, list, id) => list.length ? `<div class="shd"><h2>${esc(t)}</h2></div><div class="cg"${id ? ` id="${id}"` : ''}>${list.map(tile).join('')}</div>` : '';
        h = sec('置顶', pins, 'pinGrid') + sec('最近用过', recent) + sec('同人', fans) + Object.entries(groups).sort((x, y) => (x[0] === '自建') - (y[0] === '自建')).map(([k, l]) => sec(k === '自建' ? '自建' : k + '　角色卡', l)).join('');
    }
    $('#castBody').innerHTML = h; $('#castN').textContent = a.cast.length; paintAvatars($('#castBody'));
}
async function findCanon(q) {
    try { const r = await AI.identifyCanon(q); if (castQ !== q) return; canonFor = q; canonHits = r.canon ? [r] : []; renderCast(); }
    catch (e) { if (castQ === q) { canonFor = q; renderCast(); toast(errText(e)); } }
}
function addCanon(r) {
    const d = D(); d.characters ||= {};
    let c = Object.values(d.characters).find(x => x.canonTag === r.canon);
    if (!c) { const key = M.uid('c_'); c = d.characters[key] = { key, name: r.zh || castQ, aliases: [], canonTag: r.canon, canonOn: true, work: r.work, series: r.series, appearance: [{ en: '1' + r.gender, zh: r.gender === 'boy' ? '男' : '女' }], nsfwBody: [], outfitMode: 'story', outfits: [], outfitId: '', negative: '', charRef: '', createdAt: Date.now() }; }
    const a = A(); if (!a.cast.includes(c.key)) a.cast.push(c.key);
    save(); toast('已选上 ' + c.name); renderCast();
}
async function newChar(name) {
    const g = await menu('「' + name + '」是', [{ t: '女' }, { t: '男' }]); if (g == null) return;
    const d = D(); d.characters ||= {}; const key = M.uid('c_');
    d.characters[key] = { key, name, aliases: [], appearance: [{ en: g ? '1boy' : '1girl', zh: g ? '男' : '女' }], nsfwBody: [], outfitMode: 'story', outfits: [], outfitId: '', negative: '', charRef: '', createdAt: Date.now() };
    A().cast.push(key); A().castPins.push(key); save(); castQ = ''; $('#castQ').value = ''; renderCast(); toast('已新建');
}

// ═════ 固定词 ═════
function initFixed() {
    onPage.fixed = renderFix;
    $('#qfix').innerHTML = AI.FIX_KEYS.map(k => `<button class="tb" data-k="${k}">${k}</button>`).join('');
    const busyBtn = async (b, label, fn) => { if (b.disabled) return; const t = b.textContent; b.disabled = true; b.textContent = label; try { await fn(); } catch (e) { toast(errText(e)); } finally { b.disabled = false; b.textContent = t; } };
    $('#aiWrite').onclick = () => busyBtn($('#aiWrite'), '在写…', async () => { const t = $('#ask').value.trim(); if (!t) { toast('先写想要的场景'); return; } $('#aiTags').value = await AI.fixedFromText(t); $('#aiOut').hidden = false; });
    $('#qfix').onclick = e => { const b = e.target.closest('[data-k]'); if (b) busyBtn(b, '在改…', async () => { $('#aiTags').value = await AI.reviseTags($('#aiTags').value, b.dataset.k); }); };
    $('#saveFix').onclick = () => busyBtn($('#saveFix'), '在起名…', async () => {
        const t = $('#aiTags').value.trim(); if (!t) return;
        let n = await AI.nameFor(t).catch(() => '新的固定词');
        n = await ask({ title: '存成固定词', ok: '保存', input: n }); if (!n) return;
        A().fixed.unshift({ id: M.uid('f'), n, t, on: true }); save(); renderFix(); renderGen(); toast('已保存');
    });
    $('#appendFix').onclick = () => { const t = $('#aiTags').value.trim(); if (!t) return; const g = G(), old=g.pos; g.pos = g.pos.trim() ? g.pos.trim().replace(/[,，]\s*$/, '') + ', ' + t : t; $('#pos').value = g.pos; save(); toast('已接在正面后面', () => { g.pos=old; $('#pos').value=old; save(); }); };
    const L = $('#fixList');
    L.addEventListener('click', e => {
        const sh = e.target.closest('[data-share]'); if (sh) { shareItem('fixed', sh.dataset.share); return; }
        const d = e.target.closest('[data-del]'); if (d) { const id = d.dataset.del, item = A().fixed.find(f => f.id === id); if (!item) return; const row = putTrash(D(), 'fixed', id, item.n, item); A().fixed = A().fixed.filter(f => f.id !== id); save(); renderFix(); renderGen(); toast('已放进回收站', () => { const old = restoreTrash(D(), row.id); if (!old) return; A().fixed.push(old.value); save(); renderFix(); renderGen(); }); return; }
        const b = e.target.closest('[data-tog]'); if (!b) return; const f = A().fixed.find(x => x.id === b.dataset.tog); f.on = !f.on; b.classList.toggle('on', f.on); b.setAttribute('aria-pressed', f.on); save(); renderGen();
    });
    // 三条线按住拖动排序
    let fd = null;
    L.addEventListener('pointerdown', e => { const h = e.target.closest('.hdl'); if (!h) return; const row = h.closest('.frow'); fd = { row }; row.classList.add('drag'); h.setPointerCapture(e.pointerId); });
    L.addEventListener('pointermove', e => { if (!fd) return; const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.frow'); if (el && el !== fd.row && el.parentElement === L) { const a = [...L.children]; const i = a.indexOf(fd.row), j = a.indexOf(el); L.insertBefore(fd.row, i < j ? el.nextSibling : el); } });
    const endDrag = () => { if (!fd) return; fd.row.classList.remove('drag'); const order = [...L.children].map(r => r.dataset.id); A().fixed.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); save(); fd = null; renderGen(); };
    L.addEventListener('pointerup', endDrag); L.addEventListener('pointercancel', endDrag);
    // 左滑删除
    let sw = null;
    L.addEventListener('touchstart', e => { if (e.target.closest('.hdl')) return; const row = e.target.closest('.frow'); if (!row) return; sw = { row, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0 }; }, { passive: true });
    L.addEventListener('touchmove', e => { if (!sw) return; const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y; if (Math.abs(dy) > Math.abs(dx) && !sw.dx) { sw = null; return; } sw.dx = Math.min(0, Math.max(-88, dx + (sw.open ? -88 : 0))); sw.row.style.transition = 'none'; sw.row.style.transform = `translateX(${sw.dx}px)`; }, { passive: true });
    L.addEventListener('touchend', () => { if (!sw) return; const open = sw.dx < -44; sw.row.style.transition = ''; sw.row.style.transform = open ? 'translateX(-88px)' : ''; [...L.children].forEach(r => { if (r !== sw.row) r.style.transform = ''; }); sw = null; });
}
function renderFix() {
    const list = A().fixed;
    $('#fixList').innerHTML = list.length ? list.map(f => `<div class="frow" data-id="${esc(f.id)}"><button class="tog${f.on ? ' on' : ''}" data-tog="${esc(f.id)}" aria-pressed="${f.on}" aria-label="${esc(f.n)}"><span class="box"></span></button><div style="flex:1"><div>${esc(f.n)}</div><div class="tg">${esc(f.t)}</div></div><span class="hdl" aria-label="按住拖动排序"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg></span><button class="tb" data-share="${esc(f.id)}">分享</button><button class="del" data-del="${esc(f.id)}">删除</button></div>`).join('') : '<p class="sub" style="padding:16px 0;margin:0">还没有存下的固定词</p>';
}

boot();
