// 生图页小改：当场改画师串、看提示词、固定词面板（带各自的负面）、这次的负面、垫图（相册 / 自己画 / 历史 / 刚出的）、自己画、局部重绘（留每一版，写一句想改什么）
import { $, $$, esc, D, A, save, toast, errText, onSheet, onPage, openSheet, closeSheet, push, back, ask, pick, knob, M, db } from './ui.js';
import { ico, row } from './kit.js';
import * as N from './lib/nai.js';
import * as AI from './lib/ai.js';
import { qualityPresets } from './lib/quality.js';
import { renderGen, showHero, G, sizeOf, castList, charPrompt, peopleTags, joinTags, hasKey, storeResult, pickFromHistory, heroNow, renderFix, sizeName, orientOf, SIZE_LIST } from './app.js';
const SIZES2 = k => String(k).replace('x', '×');
const push0Params = () => openSheet('params');
import { naiCfg } from './settings.js';
import { renderLib, setActive } from './lib.js';
import { recordVersion } from './extra.js';
import { kvGet, kvSet } from './lib/db.js';
import { rollGen, cats, isOn, setOn, poolItems } from './combo.js';
import { BUILTIN_SCENES, BUILTIN_GROUPS, autoTags } from './scenes.js';
import { longPress } from './ui.js';

// ═════ 当场改画师串 ═════
function openStr() {
    const d = D(), r = d.active, t = r && M.resolveTicket(d, r);
    $('#stName').value = t ? M.ticketName(d, r) : '';
    $('#stText').value = t ? M.ticketString(d, r) : '';
    $('#stNeg').value = t ? (t.item.neg || M.ticketNeg(d, r) || '') : '';
    $('#stSaveAs').hidden = !t;
    openSheet('str');
}
function saveStr(asNew) {
    const d = D(), text = $('#stText').value.trim(), neg = $('#stNeg').value.trim();
    if (!text) { toast('画师串是空的'); return; }
    let name = $('#stName').value.trim();
    const p = M.parseArtistString(text); if (!name) name = p.members.slice(0, 2).map(m => m.tag.replace(/^artist:/, '')).join(' + ') || '新画师串';
    let r = d.active;
    if (!asNew && r?.type === 'group' && d.groups[r.id]) {
        const g = d.groups[r.id], oldT = M.ticketString(d, r), oldN = g.neg || '';
        M.overwriteGroup(d, r, text, neg); g.name = name; recordVersion(r.id, oldT, oldN, M.ticketString(d, r), neg);
    } else {
        if (asNew && name === $('#stName').defaultValue) name += ' 改';
        r = M.createFromString(d, { name, text, neg, forceGroup: true }); if (r?.type === 'group') { d.groups[r.id].name = name; recordVersion(r.id, null, '', M.ticketString(d, r), neg); }
    }
    setActive(r, { quiet: true }); save(); closeSheet(); renderLib(); renderGen();
    toast(asNew ? '已另存一串，正在用' : '已保存');
}

// ═════ 看提示词（不调 AI，有中文的地方照写，生成时才转） ═════
const UCPS = [['Heavy', '重'], ['Light', '轻'], ['Human Focus', '人物'], ['Furry Focus', '兽人'], ['', '不加'], ['custom', '自己写']];
const fixedOn = () => { const sc = A().scene; return sc?.on && String(sc.t || '').trim() ? [sc] : []; };
function promptParts() {
    const d = D(), s = naiCfg(), g = G(), cs = castList();
    const tr = t => { const c = A().trCache?.[t]; if (c) return { t: c }; if (g.posZh === t && g.posEn) return { t: g.posEn }; return AI.hasChinese(t) ? { t, zh: true } : { t }; };
    const artist = d.active && M.resolveTicket(d, d.active) ? M.ticketString(d, d.active) : '';
    const aneg = d.active && M.resolveTicket(d, d.active) ? M.ticketNeg(d, d.active) : '';
    const q = qualityPresets({ ...s, UCP_novelai: N.ucpValue(s) }); if (String(s.UCP_novelai) === 'custom') q.ucp = String(s.UCP_custom || '').trim();
    const pos = g.pos.trim() ? tr(g.pos.trim()) : null;
    const fx = fixedOn().map(f => tr(f.t));
    const people = cs.length ? joinTags([peopleTags(cs), ...(cs.length === 1 ? [charPrompt(cs[0])] : [])]) : '';
    const combo = G().comboOn ? GC().filter(x => x.it).map(x => x.it[1]).join(', ') : '';
    const P = [['s1', '画师串', artist], ['s2', '角色', people], ['', '画什么', pos], ['s3', '固定提示词', fx], ['s4', '随机 tag 组合', combo], ['s5', '质量词', String(s.AQT_novelai) !== '' ? q.aqt : '']];
    const Nn = [['s5', '负面预设', q.ucp], ['s1', '这串的负面', aneg], ['s3', '固定负面', fixedOn().map(f => f.neg).filter(Boolean).join(', ')], ['s6', '这次的负面', g.neg || ''], ['s2', '角色的负面', cs.map(c => c.negative).filter(Boolean).join(', ')]];
    return { P, Nn, multi: cs.length > 1 ? cs.map(c => c.name + '：' + charPrompt(c)) : [] };
}
function seg(cls, v) {
    const arr = Array.isArray(v) ? v : [v]; let h = '';
    for (const x of arr) { if (!x) continue; const o = typeof x === 'string' ? { t: x } : x; if (!String(o.t).trim()) continue; h += `<i class="${cls}">${esc(o.t)}</i>${o.zh ? '<span class="nt">（有中文，生成时先转成标签）</span>' : ''}, `; }
    return h;
}
function drawPrompt() {
    const { P, Nn, multi } = promptParts();
    $('#ppPos').innerHTML = P.map(([c, , v]) => seg(c, v)).join('').replace(/, $/, '') + (multi.length ? `<br><span class="nt">分人物：${esc(multi.join('　|　'))}</span>` : '') || '<span class="nt">还没有内容</span>';
    $('#ppNeg').innerHTML = Nn.map(([c, , v]) => seg(c, v)).join('').replace(/, $/, '') || '<span class="nt">没有负面</span>';
    const lg = L => L.filter(([c, , v]) => c && (Array.isArray(v) ? v.length : String(v?.t ?? v ?? '').trim())).map(([c, n]) => `<span><b class="${c}"></b>${n}</span>`).join('');
    $('#ppPosL').innerHTML = lg(P); $('#ppNegL').innerHTML = lg(Nn);
    const g = G(), [w, h] = sizeOf(), s = naiCfg();
    $('#ppParam').innerHTML = `${ico('shape', 22)}<span class="t">${sizeName(g.size)}　${w}×${h}</span><span class="v">${g.steps} 步　${esc((N.SAMPLERS.find(x => x[0] === s.novelai_sampler)?.[1] || s.novelai_sampler).replace('（默认）', ''))}</span>`;
}
const plainOf = el => el.textContent.replace(/（有中文，生成时先转成标签）/g, '');

// ═════ 固定提示词（照酒馆版：一次用一段 + 固定负面；我存的 / 内置 / 最近用过，按标签筛、随机一条） ═════
const SC = () => (A().scene ||= { n: '', t: '', neg: '', on: true, from: null });
let scTab = null, scQ = '', scSel = [], scOpen = null;
const savedOf = () => A().fixed;
function scSrc() { return scTab === 'builtin' ? BUILTIN_SCENES.map(p => ({ n: p.name, t: p.scene, neg: p.sceneNeg || '', tags: p.tags || [] })) : scTab === 'recent' ? (A().recentScenes || []).map(x => ({ ...x, tags: x.tags?.length ? x.tags : autoTags(x.t) })) : savedOf().map(f => ({ id: f.id, n: f.n, t: f.t, neg: f.neg || '', tags: f.tags?.length ? f.tags : (f.tags = autoTags(f.t)) })); }
function scFiltered() { const q = scQ.toLowerCase(); return scSrc().filter(p => scSel.every(t => p.tags.includes(t)) && (!q || [p.n, p.t, ...p.tags].join(' ').toLowerCase().includes(q))); }
function useScene(p, quiet) { A().scene = { n: p.n || '', t: p.t, neg: p.neg || '', on: true, from: p.id || null, tags: p.tags || [] }; save(); drawScene(); renderGen(); if (!quiet) toast('固定提示词换成了「' + (p.n || '这一段') + '」'); }
function drawScene() {
    const sc = SC();
    $('#scOn').classList.toggle('on', !!sc.on); $('#scOn .box').classList.toggle('on', !!sc.on);
    $('#scName').textContent = sc.n ? '「' + sc.n + '」' : '';
    if (document.activeElement !== $('#scT')) $('#scT').value = sc.t || '';
    if (document.activeElement !== $('#scN')) $('#scN').value = sc.neg || '';
    const from = sc.from && savedOf().find(f => f.id === sc.from);
    $('#scOver').hidden = !from || (from.t === sc.t && (from.neg || '') === (sc.neg || ''));
    if (from) $('#scOver').lastChild.textContent = '覆盖「' + from.n + '」';
    scTab ||= savedOf().length ? 'saved' : 'builtin';
    $$('#scTab button').forEach(b => { b.classList.toggle('on', b.dataset.v === scTab); const n = { saved: savedOf().length, builtin: BUILTIN_SCENES.length, recent: (A().recentScenes || []).length }[b.dataset.v]; b.textContent = { saved: '我存的', builtin: '内置', recent: '最近用过' }[b.dataset.v] + (n ? ' ' + n : ''); });
    // 标签：内置按四组分开，我存的列出用过的标签
    const chip = t => `<button data-tg="${esc(t)}"${scSel.includes(t) ? ' class="on"' : ''}>${esc(t)}</button>`;
    if (scTab === 'builtin') { const have = new Set(BUILTIN_SCENES.flatMap(p => p.tags)); $('#scTags').innerHTML = BUILTIN_GROUPS.map(([g, ts]) => { const l = ts.filter(t => have.has(t)); return l.length ? `<div class="tgrp">${esc(g)}</div><div class="tagrow">${l.map(chip).join('')}</div>` : ''; }).join(''); }
    else { const ts = [...new Set(scSrc().flatMap(p => p.tags))]; $('#scTags').innerHTML = ts.length ? `<div class="tagrow">${ts.map(chip).join('')}</div>` : ''; }
    const L = scFiltered();
    $('#scList').innerHTML = L.length ? L.slice(0, 80).map((p, i) => {
        const cur = sc.t === p.t, open = scTab === 'saved' && scOpen === p.id;
        return `<div data-i="${i}"><div class="scr${cur ? ' cur' : ''}"><button class="t" data-use style="text-align:left"><b>${esc(p.n || '没起名')}</b><small>${esc(p.tags.length ? p.tags.join(' ') : p.t)}</small></button>${cur ? `<span class="nowtag">在用</span>` : ''}${scTab === 'saved' ? `<button class="ib sm" data-ex aria-label="${open ? '收起' : '改'}">${ico(open ? 'x' : 'edit', 20)}</button>` : scTab === 'builtin' ? `<button class="ib sm" data-keep aria-label="存一份到我存的">${ico('download', 20)}</button>` : ''}</div>${open ? `<div class="fxopen"><input class="line" data-fn value="${esc(p.n)}" placeholder="名字" style="text-align:center"><textarea class="line" rows="3" data-ft>${esc(p.t)}</textarea><input class="line" data-fg value="${esc(p.neg)}" placeholder="固定负面"><input class="line" data-fl value="${esc(p.tags.join(' '))}" placeholder="标签，空格隔开，比如 单人 夜晚"><div class="rowc gap8" style="justify-content:center"><button class="act" data-share>${ico('share', 16)}分享</button><button class="act danger" data-del>${ico('trash', 16)}删掉</button></div></div>` : ''}</div>`;
    }).join('') + (L.length > 80 ? `<div class="empty1">还有 ${L.length - 80} 条，搜一下或多选几个标签</div>` : '') : `<div class="empty1">${scSrc().length ? '没有对得上的' : scTab === 'saved' ? '还没存过。写好上面那段点「存下这段」，或者去「内置」挑一条存一份' : '用过的会出现在这里'}</div>`;
    $('#scList')._L = L;
    $('#scRand').disabled = !L.length;
}
// 随机搭配（在固定词面板最上面）
const GC = () => (G().combo ||= []);
function drawCombo() {
    const list = GC(), on = !!G().comboOn;
    $('#fxComboOn').classList.toggle('on', on); $('#fxComboOn').setAttribute('aria-checked', on);
    $('#fxCombo').innerHTML = list.length ? list.map((x, i) => `<button class="cchip${x.lock ? ' lock' : ''}${x.it ? '' : ' off'}" data-ci="${i}">${ico(x.ic, 16)}${esc(x.it ? x.it[0] : x.why || '')}</button>`).join('') : '<span class="sub" style="font-size:13px">点「全部换」抽一套，点一块只换那一块，长按锁住</span>';
    $('#fxCats').innerHTML = cats().map(c => { const n = poolItems(c.k).length; return `<div class="srow" data-cat="${esc(c.k)}">${ico(c.ic, 22)}<span class="t">${esc(c.n)}</span><span class="v">${n === c.total ? n + ' 个' : `用 ${n} / ${c.total}`}</span>${ico('go', 16, ' class="go"').replace('class="i" ', '')}<span class="box tgl${isOn(c.k) ? ' on' : ''}" data-tog="${esc(c.k)}" role="checkbox" aria-checked="${isOn(c.k)}" aria-label="抽${esc(c.n)}"></span></div>`; }).join('');
}
export function openFixed(section) { fxSeg = section === 'combo' ? 'combo' : 'scene'; openSheet('fixed2'); }
let fxSeg = 'scene';
function drawFxSeg() { $$('#fxSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === fxSeg)); $('#fxScene').hidden = fxSeg !== 'scene'; $('#fxComboBox').hidden = fxSeg !== 'combo'; }

// ═════ 自己画 ═════
const COLORS = ['#1E1B18', '#7A7570', '#FFFFFF', '#D94A3A', '#F0913A', '#F2D04B', '#5BAA5E', '#4A86D9', '#8A5BD1', '#F4C8B0', '#8B5A3C', '#F2A6C0'];
let dw = { color: COLORS[0], size: 8, mode: 'pen', undo: [], ctx: null, drawing: false, last: null, saveT: 0 };
async function openDraw() {
    const [w, h] = sizeOf(); const c = $('#dwCanvas');
    c.width = Math.round(w / 2); c.height = Math.round(h / 2);
    const x = c.getContext('2d'); dw.ctx = x; dw.undo = [];
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    const draft = await kvGet('drawDraft').catch(() => null);
    if (draft?.w === c.width && draft?.h === c.height && draft.url) { const im = new Image(); im.onload = () => x.drawImage(im, 0, 0); im.src = draft.url; }
    fitCanvas(c, $('#dwStage'));
    $('#dwColors').innerHTML = COLORS.map(col => `<button style="background:${col}" data-c="${col}"${col === dw.color ? ' class="on"' : ''} aria-label="颜色"></button>`).join('');
}
function fitCanvas(c, stage) {
    requestAnimationFrame(() => { const r = stage.getBoundingClientRect(); const k = Math.min((r.width - 32) / c.width, (r.height - 16) / c.height); c.style.width = c.width * k + 'px'; c.style.height = c.height * k + 'px'; });
}
const cpt = (c, e) => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) * c.width / r.width, y: (e.clientY - r.top) * c.height / r.height }; };
function dwLine(a, b) { const x = dw.ctx; x.save(); x.strokeStyle = dw.mode === 'erase' ? '#fff' : dw.color; x.lineWidth = dw.mode === 'erase' ? dw.size * 3 : dw.size; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke(); x.restore(); }

// ═════ 局部重绘 ═════
let ip = null;
function ipLoad(i) {
    ip.cur = i; const v = ip.vers[i];
    $$('#ipVers button').forEach((b, k) => b.classList.toggle('on', k === i));
    db.imageDataUrl(v.path).then(src => {
        const im = new Image(); im.onload = () => {
            const W = Math.round(im.naturalWidth / 64) * 64 || 64, H = Math.round(im.naturalHeight / 64) * 64 || 64;
            const ic = $('#ipImg'), mc = $('#ipMask');
            for (const c of [ic, mc]) { c.width = W; c.height = H; }
            ic.getContext('2d').drawImage(im, 0, 0, W, H);
            if (!ip.data || ip.data.width !== W || ip.data.height !== H) { ip.data = document.createElement('canvas'); ip.data.width = W; ip.data.height = H; const dc = ip.data.getContext('2d'); dc.fillStyle = '#000'; dc.fillRect(0, 0, W, H); ip.hist = []; }
            redrawMask(); fitCanvas(ic, $('#ipStage')); fitCanvas(mc, $('#ipStage'));
        }; im.src = src;
    }).catch(e => toast(errText(e)));
}
function redrawMask() {
    const mc = $('#ipMask'), x = mc.getContext('2d'); x.clearRect(0, 0, mc.width, mc.height);
    const id = x.getImageData(0, 0, mc.width, mc.height), d = ip.data.getContext('2d').getImageData(0, 0, mc.width, mc.height).data;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 128) id.data[i + 3] = 0; else { id.data[i] = 220; id.data[i + 1] = 40; id.data[i + 2] = 40; id.data[i + 3] = 128; }
    x.putImageData(id, 0, 0);
}
function ipStroke(a, b) {
    const lw = ip.size * ($('#ipMask').width / $('#ipMask').getBoundingClientRect().width);
    const x = ip.data.getContext('2d'); x.save(); x.strokeStyle = ip.mode === 'erase' ? '#000' : '#fff'; x.lineWidth = lw; x.lineCap = 'round'; x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke(); x.restore();
    const m = $('#ipMask').getContext('2d'); m.save(); m.globalCompositeOperation = ip.mode === 'erase' ? 'destination-out' : 'source-over'; m.strokeStyle = 'rgba(220,40,40,.5)'; m.lineWidth = lw; m.lineCap = 'round'; m.beginPath(); m.moveTo(a.x, a.y); m.lineTo(b.x, b.y); m.stroke(); m.restore();
}
function alignMask(src) {
    const W = src.width, H = src.height, s = src.getContext('2d').getImageData(0, 0, W, H).data;
    const out = document.createElement('canvas'); out.width = W; out.height = H; const oc = out.getContext('2d');
    oc.fillStyle = '#000'; oc.fillRect(0, 0, W, H); oc.fillStyle = '#fff'; let any = false;
    for (let by = 0; by < H; by += 8) for (let bx = 0; bx < W; bx += 8) { let hit = false; for (let y = by; y < Math.min(by + 8, H) && !hit; y++) for (let x = bx; x < Math.min(bx + 8, W); x++) if (s[(y * W + x) * 4] > 128) { hit = true; break; } if (hit) { oc.fillRect(bx, by, 8, 8); any = true; } }
    return any ? out.toDataURL('image/png') : null;
}
function drawVers() {
    $('#ipVers').innerHTML = ip.vers.map((v, i) => `<button data-v="${i}"${i === ip.cur ? ' class="on"' : ''} aria-label="${esc(v.label)}"><em>${esc(v.label)}</em></button>`).join('') + (ip.busy ? '<button disabled><i class="spin"></i><em>在画</em></button>' : '');
    $$('#ipVers [data-v]').forEach(b => { const v = ip.vers[+b.dataset.v]; db.thumbUrl(v.path).then(t => { b.style.backgroundImage = `url("${t.url}")`; }).catch(() => {}); });
}
async function ipGo() {
    if (ip.busy) return;
    if (!hasKey()) { toast('先到设置 → NovelAI 填 key'); push('nai'); return; }
    const mask = alignMask(ip.data); if (!mask) { toast('先涂一下要重画的地方'); return; }
    const v = ip.vers[ip.cur], text = $('#ipText').value.trim();
    ip.busy = true; drawVers(); $('#ipGo').disabled = true;
    try {
        let add = '';
        if (text) { add = AI.hasChinese(text) ? (AI.currentApi() ? await AI.translateToTags(text) : (/nai-diffusion-5/.test(naiCfg().novelaimode) ? text : (() => { throw new Error('写的是中文，要先到设置 → AI 预设加一个接口才能转成标签'); })())) : text; }
        let base = v.sent?.prompt || '', negBase = v.sent?.negative || '';
        if (!base) { const { composeNow } = await import('./app.js'); const c = await composeNow(); base = c.positive; negBase = c.negative; }
        const prompt = joinTags([add, base]);
        if (!prompt) throw new Error('写一句想改成什么再试');
        const ic = $('#ipImg');
        const out = await N.inpaint({ image: ic.toDataURL('image/png').split(',')[1], mask: mask.split(',')[1], prompt, negative: negBase, width: ic.width, height: ic.height, strength: ip.str });
        const it = await storeResult({ image: out, sent: { ...(v.sent || {}), prompt, negative: negBase, inpaintOf: v.path, inpaintText: text } }, '局部重绘');
        ip.vers.push({ path: it.url, label: '第 ' + ip.vers.length + ' 次', sent: it.sent });
        ip.busy = false; ipLoad(ip.vers.length - 1); drawVers(); showHero(it.url);
        toast('重画好了，原图还在最前面');
    } catch (e) { ip.busy = false; drawVers(); toast(errText(e)); }
    finally { $('#ipGo').disabled = false; }
}

export function initGen2() {
    // 画师串
    $('#strEdit').onclick = openStr; $('#strLine').onclick = e => { if (!e.target.closest('#strEdit')) openStr(); };
    $('#stSwap').onclick = () => openSheet('arts');
    $('#stSave').onclick = () => saveStr(false); $('#stSaveAs').onclick = () => saveStr(true);
    // 看提示词
    $('#promptBtn').onclick = () => { drawPrompt(); openSheet('prompt'); };
    $('#ppCopyP').onclick = () => import('./log.js').then(m => m.copyText(plainOf($('#ppPos')))).then(() => toast('已复制正面')).catch(() => toast('复制不了'));
    $('#ppCopyN').onclick = () => import('./log.js').then(m => m.copyText(plainOf($('#ppNeg')))).then(() => toast('已复制负面')).catch(() => toast('复制不了'));
    // 固定词
    onSheet.fixed2 = () => { drawFxSeg(); drawScene(); drawCombo(); };
    $('#fxSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; fxSeg = b.dataset.v; drawFxSeg(); };
    $('#fxRoll').onclick = () => { G().combo = rollGen(GC()); G().comboOn = true; save(); drawCombo(); renderGen(); };
    $('#fxComboOn').onclick = () => { G().comboOn = !G().comboOn; if (G().comboOn && !GC().length) G().combo = rollGen([]); save(); drawCombo(); renderGen(); };
    $('#fxCombo').onclick = e => { const b = e.target.closest('[data-ci]'); if (!b) return; const x = GC()[+b.dataset.ci]; if (x.lock) { toast('锁住了，长按解锁', { icon: 'info' }); return; } G().combo = rollGen(GC(), x.k); save(); drawCombo(); renderGen(); };
    longPress($('#fxCombo'), '[data-ci]', (e, b) => { const x = GC()[+b.dataset.ci]; x.lock = !x.lock; save(); drawCombo(); toast(x.lock ? '锁住了，换的时候不动它' : '解锁了', { icon: 'info' }); });
    $('#fxCats').onclick = e => { const t = e.target.closest('[data-tog]'); if (t) { setOn(t.dataset.tog, !isOn(t.dataset.tog)); G().combo = rollGen(GC()); save(); drawCombo(); renderGen(); return; } const r = e.target.closest('[data-cat]'); if (!r) return; const k = r.dataset.cat; closeSheet(); window.__poolBack = 'fixed'; if (k.startsWith('w:')) push('wildEdit', k.slice(2)); else push('poolPick', k); };
    // 固定提示词：这一段
    $('#scOn').onclick = () => { SC().on = !SC().on; save(); drawScene(); renderGen(); };
    $('#scT').addEventListener('input', () => { SC().t = $('#scT').value; save(); renderGen(); });
    $('#scN').addEventListener('input', () => { SC().neg = $('#scN').value; save(); renderGen(); });
    $('#scT').addEventListener('change', drawScene); $('#scN').addEventListener('change', drawScene);
    $('#scClear').onclick = () => { A().scene = { n: '', t: '', neg: '', on: SC().on, from: null }; save(); drawScene(); renderGen(); };
    $('#scSave').onclick = async () => {
        const sc = SC(); if (!String(sc.t).trim()) { toast('固定提示词还是空的'); return; }
        if (savedOf().some(f => f.t === sc.t && (f.neg || '') === (sc.neg || ''))) { toast('这段已经存过了', { icon: 'info' }); return; }
        let guess = sc.n || ''; if (!guess && AI.currentApi()) guess = await AI.nameFor(sc.t).catch(() => '');
        const n = await ask({ title: '给这段起个名字', ok: '存下', input: guess || sc.t.slice(0, 10) }); if (!n) { openSheet('fixed2'); return; }
        const tags = [...new Set([...autoTags(sc.t), ...(scSel.length && scTab === 'saved' ? scSel : [])])];
        const f = { id: M.uid('f'), n, t: sc.t, neg: sc.neg || '', tags }; savedOf().unshift(f); sc.n = n; sc.from = f.id; scTab = 'saved'; save(); openSheet('fixed2'); toast(`存好了：「${n}」${tags.length ? '，标签 ' + tags.join(' ') : ''}`);
    };
    $('#scOver').onclick = () => { const sc = SC(), f = savedOf().find(x => x.id === sc.from); if (!f) return; f.t = sc.t; f.neg = sc.neg || ''; save(); drawScene(); toast('覆盖好了：「' + f.n + '」'); };
    $('#fxWrite').onclick = async () => {
        const t = $('#fxAsk').value.trim(); if (!t) { toast('先写一句想要的场景'); return; }
        const b = $('#fxWrite'); if (b.disabled) return; b.disabled = true;
        try { const tags = await AI.fixedFromText(t); const n = await AI.nameFor(tags).catch(() => ''); A().scene = { n, t: tags, neg: SC().neg || '', on: true, from: null, tags: autoTags(tags + ' ' + t) }; $('#fxAsk').value = ''; save(); drawScene(); renderGen(); toast('写好了，满意就点「存下这段」'); }
        catch (e) { toast(errText(e)); } finally { b.disabled = false; }
    };
    // 库
    $('#scTab').onclick = e => { const b = e.target.closest('button'); if (!b) return; scTab = b.dataset.v; scSel = []; scOpen = null; drawScene(); };
    $('#scQ').addEventListener('input', () => { scQ = $('#scQ').value.trim(); drawScene(); });
    $('#scTags').onclick = e => { const b = e.target.closest('[data-tg]'); if (!b) return; const t = b.dataset.tg; scSel = scSel.includes(t) ? scSel.filter(x => x !== t) : [...scSel, t]; drawScene(); };
    $('#scRand').onclick = () => { const L = scFiltered(); if (!L.length) return; useScene(L[Math.floor(Math.random() * L.length)]); };
    $('#scList').addEventListener('click', async e => {
        const w = e.target.closest('[data-i]'); if (!w) return; const p = $('#scList')._L[+w.dataset.i]; if (!p) return;
        if (e.target.closest('[data-use]')) { useScene(p); return; }
        if (e.target.closest('[data-keep]')) { if (savedOf().some(f => f.t === p.t)) { toast('已经存过了', { icon: 'info' }); return; } savedOf().unshift({ id: M.uid('f'), n: p.n, t: p.t, neg: p.neg, tags: [...p.tags] }); save(); drawScene(); toast('已存一份到「我存的」，可以改'); return; }
        if (e.target.closest('[data-ex]')) { scOpen = scOpen === p.id ? null : p.id; drawScene(); return; }
        const f = savedOf().find(x => x.id === p.id); if (!f) return;
        if (e.target.closest('[data-share]')) { import('./extra.js').then(m => m.shareSheet({ kind: 'fixed', item: f })); return; }
        if (e.target.closest('[data-del]')) { if (!(await ask({ title: `删掉「${f.n}」？`, ok: '删除', danger: true }))) { openSheet('fixed2'); return; } const { trashPut, trashRestore } = await import('./extra.js'); const i = savedOf().indexOf(f); savedOf().splice(i, 1); const tid = trashPut({ kind: 'fixed', name: f.n, payload: { f, i } }); save(); openSheet('fixed2'); toast('已放进回收站', { action: '撤销', onAction: () => { trashRestore(tid); drawScene(); } }); }
    });
    $('#scList').addEventListener('change', e => {
        const w = e.target.closest('[data-i]'); const p = w && $('#scList')._L[+w.dataset.i]; const f = p && savedOf().find(x => x.id === p.id); if (!f) return;
        if (e.target.matches('[data-fn]')) f.n = e.target.value.trim() || f.n;
        if (e.target.matches('[data-ft]')) { f.t = e.target.value.trim(); f.tags = [...new Set([...(f.tags || []), ...autoTags(f.t)])]; }
        if (e.target.matches('[data-fg]')) f.neg = e.target.value.trim();
        if (e.target.matches('[data-fl]')) f.tags = [...new Set(e.target.value.split(/[\s,，#]+/).map(x => x.trim()).filter(Boolean))];
        if (SC().from === f.id) { SC().n = f.n; SC().t = f.t; SC().neg = f.neg; }
        save(); drawScene(); renderGen();
    });
    // 负面
    onSheet.neg = () => {
        $('#negThis').value = G().neg || '';
        const s = naiCfg(), d = D(), aneg = d.active && M.resolveTicket(d, d.active) ? M.ticketNeg(d, d.active) : '';
        $('#negRows').innerHTML = row({ ic: 'neg', t: '负面预设', v: UCPS.find(x => x[0] === String(s.UCP_novelai))?.[1] || s.UCP_novelai, attrs: ' data-n="ucp"' }) + row({ ic: 'list', t: '这串的负面', v: esc(aneg || '没写'), attrs: ' data-n="str"' }) + row({ ic: 'book', t: '固定负面', v: fixedOn().filter(f => f.neg).length ? fixedOn().filter(f => f.neg).length + ' 条' : '没有', attrs: ' data-n="fx"' });
    };
    $('#negThis').addEventListener('input', () => { G().neg = $('#negThis').value; save(); renderGen(); });
    $('#negRows').onclick = async e => {
        const b = e.target.closest('[data-n]'); if (!b) return;
        if (b.dataset.n === 'str') { openStr(); return; }
        if (b.dataset.n === 'fx') { openSheet('fixed2'); return; }
        const v = await pick('负面预设', UCPS.map(([v, t]) => ({ v, t, ic: 'neg' })), String(naiCfg().UCP_novelai)); if (v !== undefined) { (A().nai ||= {}).UCP_novelai = v; save(); }
        openSheet('neg');
    };
    // 垫图：点一下在卡片里展开快捷按钮
    $('#entRefB').onclick = () => { const q = $('#refQ'); q.hidden = !q.hidden; $('#ipQ').hidden = true; drawRefQ(); };
    // 重绘：挑一张图进局部重绘（和垫图分开）
    $('#entIpB').onclick = () => { const q = $('#ipQ'); q.hidden = !q.hidden; $('#refQ').hidden = true; renderStrLine(); };
    $('#ipQ').addEventListener('click', e => {
        const b = e.target.closest('[data-iq]'); if (!b) return;
        if (b.dataset.iq === 'last') { const p = heroNow(); if (!p) { toast('还没有出过图'); return; } push('inpaint', { path: p }); }
        if (b.dataset.iq === 'his') pickFromHistory(path => push('inpaint', { path }), '挑一张来重绘');
    });
    $('#iqFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const im = await db.putImage(f); push('inpaint', { path: im.path }); } catch (er) { toast(errText(er)); } };
    $('#refQ').addEventListener('click', e => {
        const b = e.target.closest('[data-rq]'); if (!b) return; const k = b.dataset.rq;
        if (k === 'draw') push('draw');
        if (k === 'his') pickFromHistory(path => { A().ref = { path, strength: A().ref?.strength ?? 0.7 }; save(); renderGen(); drawRefQ(); toast('已放进垫图'); }, '挑一张当垫图');
        if (k === 'last') { const p = heroNow(); if (!p) { toast('还没有出过图'); return; } A().ref = { path: p, strength: A().ref?.strength ?? 0.7 }; save(); renderGen(); drawRefQ(); toast('已放进垫图'); }
        if (k === 'x') { A().ref = null; save(); renderGen(); drawRefQ(); }
    });
    $('#refQ').addEventListener('change', async e => { if (!e.target.matches('#rqFile')) return; const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const im = await db.putImage(f); A().ref = { path: im.path, strength: 0.7 }; save(); renderGen(); drawRefQ(); toast('已放进垫图'); } catch (er) { toast(errText(er)); } });
    $('#shpSeg').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; const o = b.dataset.v, g = G();
        if (orientOf(g.size) === o) { push0Params(); return; }
        const [w, h] = sizeOf(); let k = null;
        if (o === '方') k = '1024x1024'; else { const flip = SIZE_LIST.find(x => x.o === o && x.w === h && x.h === w); k = flip ? flip.k : (o === '竖' ? '832x1216' : '1216x832'); }
        g.size = k; save(); renderGen(); toast(sizeName(k) + '　' + SIZES2(k), { icon: 'shape' }); };
    // 垫图（面板，参考图入口还在）
    $('#refDraw').onclick = () => { closeSheet(); push('draw'); };
    $('#refHis').onclick = () => pickFromHistory(path => { A().ref = { path, strength: A().ref?.strength ?? 0.7 }; save(); renderGen(); toast('已放进垫图'); });
    $('#refLast').onclick = () => { const p = heroNow(); if (!p) { toast('还没有出过图'); return; } A().ref = { path: p, strength: A().ref?.strength ?? 0.7 }; save(); renderGen(); closeSheet(); toast('已放进垫图'); };
    // 自己画
    onPage.draw = () => openDraw();
    const dc = $('#dwCanvas');
    dc.addEventListener('pointerdown', e => { dw.drawing = true; dc.setPointerCapture(e.pointerId); dw.undo.push(dw.ctx.getImageData(0, 0, dc.width, dc.height)); if (dw.undo.length > 30) dw.undo.shift(); dw.last = cpt(dc, e); dwLine(dw.last, dw.last); });
    dc.addEventListener('pointermove', e => { if (!dw.drawing) return; const p = cpt(dc, e); dwLine(dw.last, p); dw.last = p; });
    const dwEnd = () => { if (!dw.drawing) return; dw.drawing = false; clearTimeout(dw.saveT); dw.saveT = setTimeout(() => kvSet('drawDraft', { w: dc.width, h: dc.height, url: dc.toDataURL('image/png') }).catch(() => {}), 500); };
    dc.addEventListener('pointerup', dwEnd); dc.addEventListener('pointercancel', dwEnd);
    $('#dwUndo').onclick = () => { const s = dw.undo.pop(); if (s) dw.ctx.putImageData(s, 0, 0); };
    $('#dwClear').onclick = async () => { if (!(await ask({ title: '清空这张？', ok: '清空', danger: true }))) return; dw.undo.push(dw.ctx.getImageData(0, 0, dc.width, dc.height)); dw.ctx.fillStyle = '#fff'; dw.ctx.fillRect(0, 0, dc.width, dc.height); kvSet('drawDraft', null).catch(() => {}); };
    $('#dwColors').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; dw.color = b.dataset.c; dw.mode = 'pen'; $$('#dwMode button').forEach(x => x.classList.toggle('on', x.dataset.v === 'pen')); $$('#dwColors button').forEach(x => x.classList.toggle('on', x === b)); };
    $('#dwMode').onclick = e => { const b = e.target.closest('button'); if (!b) return; dw.mode = b.dataset.v; $$('#dwMode button').forEach(x => x.classList.toggle('on', x === b)); };
    knob($('#dwSize'), 2, 80, 8, v => { dw.size = v; });
    $('#dwUse').onclick = async () => { try { const im = await db.putImage(dc.toDataURL('image/png')); A().ref = { path: im.path, strength: 0.8, drawn: true }; save(); renderGen(); back(); toast('已放进垫图，重绘强度调大一点，画得粗也没关系'); } catch (e) { toast(errText(e)); } };
    // 局部重绘
    onPage.inpaint = ({ path }) => {
        const it = D().history.find(h => h.url === path);
        ip = { vers: [{ path, label: '原图', sent: it?.sent }], cur: 0, mode: 'draw', size: 40, str: 0.7, data: null, hist: [], busy: false };
        // 这张本身是重画出来的：把它的原图和别的版本也找回来
        if (it?.sent?.inpaintOf) { const chain = []; let p = it.sent.inpaintOf, guard = 0; while (p && guard++ < 20) { const h = D().history.find(x => x.url === p); if (!h) break; chain.unshift(h); p = h.sent?.inpaintOf; } if (chain.length) ip.vers = [...chain.map((h, i) => ({ path: h.url, label: i ? '第 ' + i + ' 次' : '原图', sent: h.sent })), { path, label: '第 ' + chain.length + ' 次', sent: it.sent }]; ip.cur = ip.vers.length - 1; }
        $('#ipText').value = ''; $$('#ipMode button').forEach(x => x.classList.toggle('on', x.dataset.v === 'draw'));
        drawVers(); ipLoad(ip.cur);
    };
    $('#ipVers').onclick = e => { const b = e.target.closest('[data-v]'); if (b && ip && !ip.busy) ipLoad(+b.dataset.v); };
    const mc = $('#ipMask');
    mc.addEventListener('pointerdown', e => { if (!ip?.data) return; ip.drawing = true; mc.setPointerCapture(e.pointerId); ip.hist.push(ip.data.getContext('2d').getImageData(0, 0, ip.data.width, ip.data.height)); if (ip.hist.length > 30) ip.hist.shift(); ip.last = cpt(mc, e); ipStroke(ip.last, ip.last); });
    mc.addEventListener('pointermove', e => { if (!ip?.drawing) return; const p = cpt(mc, e); ipStroke(ip.last, p); ip.last = p; });
    for (const t of ['pointerup', 'pointercancel']) mc.addEventListener(t, () => { if (ip) ip.drawing = false; });
    $('#ipUndo').onclick = () => { const s = ip?.hist.pop(); if (s) { ip.data.getContext('2d').putImageData(s, 0, 0); redrawMask(); } };
    $('#ipClear').onclick = () => { if (!ip?.data) return; const x = ip.data.getContext('2d'); ip.hist.push(x.getImageData(0, 0, ip.data.width, ip.data.height)); x.fillStyle = '#000'; x.fillRect(0, 0, ip.data.width, ip.data.height); redrawMask(); };
    $('#ipMode').onclick = e => { const b = e.target.closest('button'); if (!b || !ip) return; ip.mode = b.dataset.v; $$('#ipMode button').forEach(x => x.classList.toggle('on', x === b)); };
    knob($('#ipSize'), 8, 160, 40, v => { if (ip) ip.size = v; });
    $('#ipStr').onclick = async () => { if (!ip) return; const v = await pick('改多少', [{ v: 0.4, t: '改一点点（修细节）', ic: 'sliders' }, { v: 0.7, t: '正常', ic: 'sliders' }, { v: 0.9, t: '大改', ic: 'sliders' }], ip.str); if (v) { ip.str = v; $('#ipStr').lastChild.textContent = { 0.4: '改一点', 0.7: '改多少', 0.9: '大改' }[v]; } };
    $('#ipGo').onclick = ipGo;
    window.addEventListener('resize', () => { if ($('#draw').classList.contains('on')) fitCanvas($('#dwCanvas'), $('#dwStage')); if ($('#inpaint').classList.contains('on')) { fitCanvas($('#ipImg'), $('#ipStage')); fitCanvas($('#ipMask'), $('#ipStage')); } });
}
export function renderStrLine() {
    const d = D(), r = d.active, t = r && M.resolveTicket(d, r);
    $('#strTxt').textContent = t ? M.ticketString(d, r) + (M.ticketNeg(d, r) ? '　负面：' + M.ticketNeg(d, r) : '') : '还没选画师串，点「改」直接写一串';
    const scOn = fixedOn().length > 0, cOn = G().comboOn && GC().some(x => x.it); $('#entFixed').textContent = scOn && SC().n ? SC().n : '固定提示词'; $('#entFixedB').classList.toggle('on', scOn || cOn);
    $$('#shpSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === orientOf(G().size)));
    drawRefQ();
    $('#entNeg').textContent = G().neg ? '负面 改了' : '负面'; $('#entNegB').classList.toggle('on', !!G().neg);
    $('#entRefB').classList.toggle('on', !!A().ref || !$('#refQ').hidden);
    $('#entIpB').classList.toggle('on', !$('#ipQ').hidden);
}

let rqSet = null;
export function drawRefQ() {
    const q = $('#refQ'); if (q.hidden) return;
    const r = A().ref;
    if (r) {
        q.innerHTML = `<img id="rqImg" alt="底图"><div class="flex1" style="display:flex;flex-direction:column;gap:0"><div class="knobrow"><span class="sub sm" style="width:56px">重绘强度</span><div class="knob" id="rqK" role="slider" tabindex="0" aria-label="重绘强度，越大越不像底图" aria-valuemin="1" aria-valuemax="99"><i></i><b></b><span></span></div><span class="knobn" id="rqN">${Math.round((r.strength ?? 0.7) * 100)}</span></div><div class="knobrow"><span class="sub sm" style="width:56px">噪声</span><div class="knob" id="rqZ" role="slider" tabindex="0" aria-label="噪声，加一点多些细节" aria-valuemin="0" aria-valuemax="99"><i></i><b></b><span></span></div><span class="knobn" id="rqZN">${Math.round((r.noise ?? 0) * 100)}</span></div></div><button class="ib sm" data-rq="x" aria-label="不用垫图">${ico('x', 20)}</button>`;
        db.thumbUrl(r.path).then(t => { const i = $('#rqImg'); if (i) i.src = t.url; }).catch(() => {});
        rqSet = knob($('#rqK'), 1, 99, Math.round((r.strength ?? 0.7) * 100), v => { if (A().ref) { A().ref.strength = v / 100; $('#rqN').textContent = v; save(); } });
        knob($('#rqZ'), 0, 99, Math.round((r.noise ?? 0) * 100), v => { if (A().ref) { A().ref.noise = v / 100; $('#rqZN').textContent = v; save(); } });
    } else {
        q.innerHTML = `<label class="rq">${ico('img', 20)}相册<input type="file" id="rqFile" accept="image/*" hidden></label><button class="rq" data-rq="draw">${ico('pen', 20)}自己画</button><button class="rq" data-rq="his">${ico('clock', 20)}历史</button><button class="rq" data-rq="last">${ico('refresh', 20)}刚出的</button>`;
    }
}

/** 批量用：固定提示词库现在的筛选（哪一页、选了哪些标签、搜了什么）和筛出来的那些 */
export function sceneFilter() { scTab ||= savedOf().length ? 'saved' : 'builtin'; return { tab: { saved: '我存的', builtin: '内置', recent: '最近用过' }[scTab], tags: [...scSel], q: scQ, list: scFiltered() }; }
