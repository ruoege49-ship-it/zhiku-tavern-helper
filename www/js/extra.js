// 撤销重做、回收站、拉黑和黑名单、画师串改动记录、常用片段、随机词库、提示词体检、口令分享、看图找画师、第一次打开
import { $, $$, esc, D, A, save, toast, errText, onSheet, onPage, openSheet, closeSheet, push, back, tab, ask, menu, pick, longPress, dayLabel, saveFile, M, db } from './ui.js';
import { ico, row, boxEl } from './kit.js';
import { renderGen, showHero, setPos, posUndo, G, snapshot, genOne, hasKey, renderFix } from './app.js';
import { renderLib, setActive } from './lib.js';
import { copyText, readClip, addLog } from './log.js';
import qrcode from './vendor/qrcode.mjs';
import { stringToBytes } from './vendor/qrcode_UTF8.mjs';
qrcode.stringToBytes = stringToBytes;

// ═════ 撤销 重做 ═════
export class Undo {
    constructor(get, set) { this.get = get; this.set = set; this.u = []; this.r = []; this.last = null; this.burst = false; this.timer = 0; this.onState = null; }
    init() { if (this.last == null) this.last = this.get(); }
    push(v) { this.u.push(v); if (this.u.length > 50) this.u.shift(); this.r = []; }
    typed() { this.init(); if (!this.burst) { this.push(this.last); this.burst = true; } clearTimeout(this.timer); this.timer = setTimeout(() => { this.burst = false; this.last = this.get(); this.onState?.(); }, 1000); this.onState?.(); }
    mark() { this.init(); clearTimeout(this.timer); this.burst = false; const v = this.get(); if (v !== this.last) { if (this.u.at(-1) !== this.last) this.push(this.last); this.last = v; } this.onState?.(); }
    undo() { this.mark(); if (!this.u.length) return; this.r.push(this.get()); const v = this.u.pop(); this.last = v; this.set(v); this.onState?.(); }
    redo() { this.mark(); if (!this.r.length) return; this.u.push(this.get()); const v = this.r.pop(); this.last = v; this.set(v); this.onState?.(); }
    canUndo() { return this.u.length > 0 || (this.burst && this.get() !== this.last); }
    canRedo() { return this.r.length > 0; }
}

// ═════ 回收站 ═════
const TR = () => (A().trash ||= []);
export function trashPut({ kind, name, cover = '', payload }) {
    const id = M.uid('t'); TR().unshift({ id, kind, name, cover, at: Date.now(), payload }); save();
    addLog({ kind: 'data', title: `删除 ${name}`, ok: true, detail: '放进回收站，手动清理' });
    return id;
}
const KIND = { artBatch:'批量',group: '画师串', artist: '画师', img: '图', fixed: '固定提示词', char: '角色', outfit: '衣服', wild: '词卡', snip: '片段' };
export function trashRestore(id) {
    const i = TR().findIndex(t => t.id === id); if (i < 0) return;
    const t = TR()[i], d = D(), p = t.payload;
    if(t.kind==='artBatch'){
        for(const a of p.artists)d.artists[a.id]??=a;
        for(const g of p.groups)d.groups[g.id]??=g;
        for(const {gid,m,idx} of p.links){
            const g=d.groups[gid];if(g&&!g.members.some(x=>x.artistId===m.artistId))g.members.splice(idx,0,m);
        }
        if(!d.active&&p.active&&M.resolveTicket(d,p.active))d.active=p.active;
    }
    if (t.kind === 'group') d.groups[p.g.id] = p.g;
    if (t.kind === 'artist') { d.artists[p.a.id] = p.a; for (const { gid, m, idx } of p.members || []) { const g = d.groups[gid]; if (g && !g.members.some(x => x.artistId === p.a.id)) g.members.splice(Math.min(idx, g.members.length), 0, m); } }
    if (t.kind === 'img') { if (p.image && p.owner) { const owner = M.resolveTicket(d, p.owner)?.item; if (owner && !owner.images?.some(i => i.path === p.image.path)) (owner.images ||= []).push(p.image); } else { const have = new Set(d.history.map(h => h.id)); for (const h of p.items || []) if (!have.has(h.id)) d.history.push(h); d.history.sort((a, b) => (b.at || 0) - (a.at || 0)); showHero(); } }
    if (t.kind === 'fixed') { A().fixed.splice(Math.min(p.i, A().fixed.length), 0, p.f); renderFix(); }
    if (t.kind === 'char') d.characters[p.c.key] = p.c;
    if (t.kind === 'outfit') {
        (d.outfits ||= {})[p.o.id] = p.o;
        for(const id of p.parents||[])if(d.outfits[id])d.outfits[id].accessories=[...new Set([...(d.outfits[id].accessories||[]),p.o.id])];
        for(const link of p.owners||[]){
            const c=d.characters[link.key];if(!c)continue;
            if(!c.outfits.some(o=>o.id===p.o.id))c.outfits.push(structuredClone(p.o));
            if(link.active&&!c.outfitId){c.outfitId=p.o.id;c.outfitMode='fixed';}
            if(link.extra)c.accessoryIds=[...new Set([...(c.accessoryIds||[]),p.o.id])];
        }
    }
    if (t.kind === 'wild') (A().wild ||= {})[p.w.id] = p.w;
    if (t.kind === 'snip') (A().snips ||= []).splice(Math.min(p.i, A().snips.length), 0, p.s);
    TR().splice(i, 1); save(); renderLib(); renderGen();
    toast('已恢复 ' + t.name);
}
function pathsOf(t) { const p = t.payload; if(t.kind==='artBatch')return [...p.groups,...p.artists].flatMap(x=>(x.images||[]).map(i=>i.path)); if (t.kind === 'group') return (p.g.images || []).map(i => i.path); if (t.kind === 'artist') return (p.a.images || []).map(i => i.path); if (t.kind === 'img') return p.image?.path ? [p.image.path] : (p.items || []).map(h => h.url); if (t.kind === 'char') return [p.c.avatar, p.c.image].filter(Boolean); if (t.kind === 'outfit') return [p.o.image].filter(Boolean); return []; }
function usedPaths() { const d = D(), s = new Set(); for (const it of [...Object.values(d.groups), ...Object.values(d.artists)]) for (const i of it.images || []) s.add(i.path); for (const h of d.history){s.add(h.url);if(h.thumb)s.add(h.thumb);} for (const c of Object.values(d.characters || {})) { if (c.avatar) s.add(c.avatar); if (c.image) s.add(c.image); } for (const o of Object.values(d.outfits || {})) if (o.image) s.add(o.image); for (const b of d.comicStudio?.books || []) for (const p of b.pages || []) if (p.image) s.add(p.image); if (A().ref) s.add(A().ref.path); for(const p of A().brush?.palettes||[])if(p.path)s.add(p.path);for(const g of Object.values(d.vibeGroups||{}))for(const v of g.vibes||[]){if(v?.path)s.add(v.path);if(v?.thumb)s.add(v.thumb);} for (const t of TR()) for (const p of pathsOf(t)) s.add(p); return s; }
async function hardDelete(list) { const ids = new Set(list.map(t => t.id)); A().trash = TR().filter(t => !ids.has(t.id)); const used = usedPaths(); for (const t of list) for (const p of pathsOf(t)) if (!used.has(p)) await db.deleteImage(p).catch(() => {}); save(); }
let trTab = 'all';
function renderTrash() {
    const L = TR().filter(t => trTab === 'all' || t.kind === trTab || (trTab === 'group' && ['artist','artBatch'].includes(t.kind)));
    if (!L.length) { $('#trBody').innerHTML = '<div class="empty"><p>回收站是空的</p></div>'; return; }
    const today = L.filter(t => dayLabel(t.at) === '今天'), older = L.filter(t => dayLabel(t.at) !== '今天');
    const r = t => `<div class="srow static" data-tr="${t.id}"><i class="th" data-cv="${esc(t.cover || '')}"></i><span class="t">${esc(t.name)}</span><span class="v">${KIND[t.kind] || ''}</span><button class="mini" data-rs="${t.id}">${ico('undo', 16)}恢复</button></div>`;
    $('#trBody').innerHTML = (today.length ? `<div class="sec"><h2>今天删的</h2></div><div class="list">${today.map(r).join('')}</div>` : '') + (older.length ? `<div class="sec"><h2>更早</h2></div><div class="list">${older.map(r).join('')}</div>` : '');
    paintThumbs($('#trBody'));
}
export async function paintThumbs(root) { for (const i of root.querySelectorAll('[data-cv]')) { const p = i.dataset.cv; if (!p) continue; db.thumbUrl(p).then(t => { i.style.backgroundImage = `url("${t.url}")`; }).catch(() => {}); } }

// ═════ 拉黑 ═════
const REASONS = ['手总画坏', '脸崩', '画风太油', '太像别人', '不稳定', '颜色脏', '和别的串打架', '不喜欢'];
const BG = () => (A().blockGroups ||= {});
const BM = () => (A().blockMeta ||= {});
export function blockInfo(ref) {
    const d = D(); if (!ref) return null;
    if (ref.type === 'group') return BG()[ref.id] || null;
    const a = d.artists[ref.id]; if (!a) return null; const b = M.banInfo(d, a.tag); if (!b) return null;
    return { ...b, ...(BM()[M.artistKey(a.tag)] || {}) };
}
export const isBlocked = ref => !!blockInfo(ref);
/** 这个地方要不要跳过：随机 rnd、批量 batch、共享 share */
export function skipIn(ref, where) { const b = blockInfo(ref); if (!b) return false; const s = b.skip || {}; return where === 'share' ? !!s.share : s[where] !== false; }
export const artistSkip = (tag, where) => { const d = D(); const b = M.banInfo(d, tag); if (!b) return false; const s = BM()[M.artistKey(M.normalizeArtistTag(tag))]?.skip || {}; return where === 'share' ? !!s.share : s[where] !== false; };
let bkRefs = [], bkSel = new Set(), bkSkip = { rnd: true, batch: true, share: false };
/** 拉黑面板：传一个或一组 { type, id } */
export function blockSheet(refs) {
    bkRefs = Array.isArray(refs) ? refs : [refs]; bkSel = new Set(); bkSkip = { rnd: true, batch: true, share: false };
    const d = D(), ref = bkRefs[0];
    $('#bkTitle').textContent = '拉黑 ' + (bkRefs.length > 1 ? bkRefs.length + ' 位画师' : M.ticketName(d, ref));
    const cov = M.ticketCover(d, ref); $('#bkSw').style.backgroundImage = ''; if (cov) db.thumbUrl(cov.path).then(t => { $('#bkSw').style.backgroundImage = `url("${t.url}")`; }).catch(() => {});
    $('#bkNote').value = ''; drawReasons(); drawSkip(); openSheet('block');
}
function drawReasons() { const all = [...REASONS, ...(A().myReasons || [])]; $('#bkReasons').innerHTML = all.map(t => `<button class="rc${bkSel.has(t) ? ' on' : ''}" data-r="${esc(t)}">${esc(t)}</button>`).join(''); }
function drawSkip() { $('#bkSkip').innerHTML = [['rnd', 'dice', '随机一串'], ['batch', 'compare', '批量出例图'], ['share', 'share', '共享里推荐']].map(([k, ic, t]) => row({ ic, t, go: false, tail: boxEl(bkSkip[k]), attrs: ` data-sk="${k}"` })).join(''); }
function doBlock() {
    const d = D(); if (!bkRefs.length) return;
    const own = $('#bkNote').value.trim();
    if (own) { const my = A().myReasons ||= []; if (!REASONS.includes(own) && !my.includes(own)) { my.unshift(own); A().myReasons = my.slice(0, 12); } }
    const reasons = [...bkSel, ...(own ? [own] : [])]; const note = reasons.join(' ');
    for (const ref of bkRefs) {
        if (ref.type === 'group') BG()[ref.id] = { note, reasons, skip: { ...bkSkip }, at: Date.now() };
        else { const a = d.artists[ref.id]; if (!a) continue; M.setBan(d, a.tag, note); BM()[M.artistKey(M.normalizeArtistTag(a.tag))] = { reasons, skip: { ...bkSkip } }; }
    }
    const refs = [...bkRefs];
    save(); closeSheet(); renderLib(); renderGen();
    toast('已拉黑 ' + (refs.length > 1 ? refs.length + ' 位' : M.ticketName(d, refs[0])), { action: '撤销', onAction: () => refs.forEach(unblock) });
}
export function unblock(ref) { const d = D(); if (ref.type === 'group') delete BG()[ref.id]; else { const a = d.artists[ref.id]; if (a) { M.unBan(d, a.tag); delete BM()[M.artistKey(M.normalizeArtistTag(a.tag))]; } } save(); renderLib(); renderGen(); }
let blTab = 'group';
function renderBlack() {
    const d = D(); let rows = [];
    if (blTab === 'group') rows = Object.entries(BG()).filter(([id]) => d.groups[id]).map(([id, b]) => ({ ref: { type: 'group', id }, n: d.groups[id].name, note: b.note, at: b.at }));
    if (blTab === 'artist') rows = Object.values(d.blacklist || {}).map(b => { const a = M.findArtistByTag(d, b.tag); return { ref: a ? { type: 'artist', id: a.id } : null, n: b.tag.replace(/^artist:/, ''), note: b.note, tag: b.tag, at: b.at }; });
    if (blTab === 'tag') rows = (d.blockedTags || []).map(t => ({ tag: String(t), n: String(t), note: '' }));
    const counts = { group: Object.keys(BG()).filter(id => d.groups[id]).length, artist: Object.keys(d.blacklist || {}).length, tag: (d.blockedTags || []).length };
    $$('#blTabs button').forEach(b => { b.textContent = { group: '画师串', artist: '画师', tag: '标签' }[b.dataset.v] + (counts[b.dataset.v] ? ' ' + counts[b.dataset.v] : ''); });
    rows.sort((a, b) => (b.at || 0) - (a.at || 0));
    const swipeRow = (r, i) => `<div class="swp" data-i="${i}"><div class="srow static"><i class="th" data-cv="${esc(r.ref ? M.ticketCover(d, r.ref)?.path || '' : '')}"${blTab === 'tag' ? ' hidden' : ''}></i>${blTab === 'tag' ? ico('tag', 22) : ''}<span class="t">${esc(r.n)}</span><span class="v">${esc(r.note || '')}</span>${r.ref ? `<button class="mini" data-gen="${i}">${ico('star', 16)}生图</button>` : ''}</div><button class="unb" data-un="${i}">${ico('undo', 18)}解除</button></div>`;
    $('#blList').innerHTML = rows.length ? rows.map(swipeRow).join('') : `<div class="empty1">没有拉黑的${{ group: '画师串', artist: '画师', tag: '标签' }[blTab]}</div>`;
    if (blTab === 'tag') $('#blList').insertAdjacentHTML('beforeend', row({ ic: 'plus', t: '加一个要拉黑的标签', go: false, attrs: ' id="blAddTag"' }));
    $('#blList')._rows = rows; paintThumbs($('#blList'));
}
function swipeList(L, sel) {
    let sw = null;
    L.addEventListener('touchstart', e => { const r = e.target.closest(sel); if (!r || e.target.closest('button.mini')) return; sw = { r: r.firstElementChild, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0 }; }, { passive: true });
    L.addEventListener('touchmove', e => { if (!sw) return; const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y; if (Math.abs(dy) > Math.abs(dx) && !sw.dx) { sw = null; return; } sw.dx = Math.min(0, Math.max(-88, dx)); sw.r.style.transition = 'none'; sw.r.style.transform = `translateX(${sw.dx}px)`; }, { passive: true });
    L.addEventListener('touchend', () => { if (!sw) return; const open = sw.dx < -44; sw.r.style.transition = ''; sw.r.style.transform = open ? 'translateX(-88px)' : ''; L.querySelectorAll(sel).forEach(x => { if (x.firstElementChild !== sw.r) x.firstElementChild.style.transform = ''; }); sw = null; });
}

// ═════ 画师串改动记录 ═════
const VS = () => (A().versions ||= {});
function summarize(oldT, newT) {
    if (oldT == null) return '新建';
    const m = t => { const o = {}; for (const x of M.parseArtistString(t).members) o[x.tag.replace(/^artist:/, '')] = x.weight; return o; };
    const a = m(oldT), b = m(newT), out = [];
    for (const k of Object.keys(b)) if (!(k in a)) out.push('加 ' + k);
    for (const k of Object.keys(a)) if (!(k in b)) out.push('删 ' + k);
    for (const k of Object.keys(b)) if (k in a && Math.abs(a[k] - b[k]) > 0.001) out.push(`${k} ${M.fmtWeight(a[k])}→${M.fmtWeight(b[k])}`);
    return out.length ? out.slice(0, 2).join(' ') + (out.length > 2 ? ` 等 ${out.length} 处` : '') : '改了负面或写法';
}
/** 保存画师串时调用：oldText 是改之前的（新建传 null） */
export function recordVersion(gid, oldText, oldNeg, newText, newNeg, sumOver) {
    const list = VS()[gid] ||= [];
    if (!list.length && oldText != null) list.push({ at: Date.now() - 1, text: oldText, neg: oldNeg || '', sum: '以前的样子' });
    if (list[0]?.text === newText && (list[0]?.neg || '') === (newNeg || '')) return;
    const sum = sumOver || summarize(list[0]?.text ?? oldText, newText);
    const v = { at: Date.now(), text: newText, neg: newNeg || '', sum };
    if (list[0] && Date.now() - list[0].at < 30000 && list.length > 1) { list[0] = { ...v, sum: summarize(list[1].text, newText) }; }
    else list.unshift(v);
    if (list.length > 30) list.length = 30; save();
}
function verOrder(gid) { const l = VS()[gid] || []; return [...l].sort((a, b) => b.at - a.at); }
let verGid = null, verSel = -1;
function renderVersions() {
    const d = D(), g = d.groups[verGid]; if (!g) return;
    $('#verTitle').textContent = g.name + ' 改动记录';
    const L = verOrder(verGid);
    const tl = at => dayLabel(at) === '今天' ? new Date(at).toTimeString().slice(0, 5) : dayLabel(at) === '昨天' ? '昨天 ' + new Date(at).toTimeString().slice(0, 5) : dayLabel(at);
    $('#verList').innerHTML = L.length ? L.map((v, i) => `<div class="srow" data-v="${i}"><span class="vt">${i ? tl(v.at) : '现在'}</span><span class="t">${esc(v.sum)}</span>${i ? `<button class="mini" data-rv="${i}">${ico('undo', 16)}回到这版</button>` : '<span class="nowtag">在用</span>'}</div>`).join('') : '<div class="empty1">还没有改动记录，保存一次就会有</div>';
    const cur = M.ticketString(d, { type: 'group', id: verGid });
    if (verSel > 0 && L[verSel]) {
        const a = M.tokenize(L[verSel].text).map(t => t.raw || t.text), b = M.tokenize(cur).map(t => t.raw || t.text);
        const lines = [...a.filter(x => !b.includes(x)).map(x => `<span class="dm">− ${esc(x)}</span>`), ...b.filter(x => !a.includes(x)).map(x => `<span class="dp">+ ${esc(x)}</span>`)];
        $('#verDiff').hidden = false; $('#verDiff').innerHTML = `<b>${esc(tl(L[verSel].at))} 这版和现在比</b><pre>${lines.length ? lines.join('\n') : '画师一样，只是负面或写法不同'}</pre>`;
    } else $('#verDiff').hidden = true;
}

// ═════ 随机词库 ═════
const WL = () => (A().wild ||= {});
export const wildNames = () => Object.values(WL()).map(w => w.name);
export function expandWild(text) { return String(text || '').replace(/__([^_\s][^_]*?)__/g, (m, n) => { const w = Object.values(WL()).find(x => x.name === n); const ls = (w?.lines || []).filter(Boolean); return ls.length ? ls[Math.floor(Math.random() * ls.length)] : m; }); }
export const hasWild = text => /__([^_\s][^_]*?)__/.test(String(text || '')) && Object.values(WL()).some(w => String(text).includes(`__${w.name}__`));
let weId = null;
function renderWild() { const L = Object.values(WL()); $('#wildList').innerHTML = L.length ? L.map(w => row({ ic: 'braces', t: '__' + esc(w.name) + '__', v: (w.lines || []).length + ' 条', attrs: ` data-w="${w.id}"` })).join('') : '<div class="empty1">还没有词卡，点右上角新建</div>'; }

// ═════ 提示词体检 ═════
export function lintPrompt(t) {
    t = String(t || ''); const out = [];
    const sd = t.match(/\(([^():]+):\s*(\d+(?:\.\d+)?)\)/g);
    if (sd) out.push({ msg: `有 ${sd.length} 处 SD 写法的权重`, fix: '换成 NovelAI 写法', run: s => s.replace(/\(([^():]+):\s*(\d+(?:\.\d+)?)\)/g, (m, a, w) => `${w}::${a.trim()}::`) });
    const n = (t.match(/::/g) || []).length; if (n % 2) out.push({ msg: '有一个 :: 没关上' });
    const bl = (D().blockedTags || []).map(String).filter(x => x && new RegExp(`(^|[,\\s])${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[,\\s])`, 'i').test(t));
    if (bl.length) out.push({ msg: '用了拉黑的标签 ' + bl.slice(0, 3).join(' ') });
    return out;
}
function drawLint() { const L = lintPrompt($('#pePos').value), el = $('#peLint'); el.hidden = !L.length; if (!L.length) return; const f = L.find(x => x.run); el.innerHTML = ico('alert', 18) + esc(L.map(x => x.msg).join('　')) + (f ? `<button class="mini" id="lintFix">${ico('wand', 16)}${esc(f.fix)}</button>` : ''); $('#lintFix')?.addEventListener('click', () => { setPos(f.run($('#pePos').value), '改写法'); drawLint(); }); }

// ═════ 常用片段 ═════
const SN = () => (A().snips ||= []);
function renderSnips() {
    $('#snipList').innerHTML = SN().length ? SN().map((s, i) => `<button class="snp" data-s="${i}">${esc(s.n)}</button>`).join('') : '<div class="empty1">选中一段文字，点上面存成片段</div>';
    const ws = Object.values(WL()); $('#wildChips').innerHTML = ws.length ? ws.map(w => `<button class="snp" data-wc="${esc(w.name)}">__${esc(w.name)}__</button>`).join('') : '<div class="empty1">没有词卡</div>';
}
function insertAtCursor(txt) {
    const ta = $('#pePos'), v = ta.value; let s = ta.selectionStart ?? v.length, e = ta.selectionEnd ?? v.length;
    if (document.activeElement !== ta && s === 0 && e === 0) { s = e = v.length; }
    const before = v.slice(0, s).replace(/\s+$/, ''), after = v.slice(e).replace(/^\s+/, '');
    const sepB = before && !/[,，]$/.test(before) ? ', ' : before ? ' ' : '', sepA = after && !/^[,，]/.test(after) ? ', ' : after ? '' : '';
    const nv = before + sepB + txt + sepA + after; setPos(nv, '插片段');
    const pos = (before + sepB + txt).length; ta.focus(); ta.setSelectionRange(pos, pos);
}

// ═════ 口令分享 ═════
const b64u = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); const b = atob(s + '==='.slice((s.length + 3) % 4)); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
async function pack(obj) { const raw = new TextEncoder().encode(JSON.stringify(obj)); const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); return b64u(z); }
async function unpack(s) { const z = unb64u(s); const raw = await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); return JSON.parse(new TextDecoder().decode(raw)); }
const CODE_RE = /#ZK2[^#]{0,80}#([A-Za-z0-9_-]{8,})/;
const KDESC = { group: '画师串', artist: '画师', character: '角色', outfit: '衣服', fixed: '固定提示词', snip: '片段', wild: '词卡' };
async function smallJpeg(path) { const src = await db.imageDataUrl(path); const im = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; }); const w = 192, h = Math.round(im.naturalHeight / im.naturalWidth * w); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h); return c.toDataURL('image/jpeg', 0.6); }
let scObj = null, scImg = false, scCover = null, scView = 'text', scQrData = '';
const loadPicture = src => new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => bad(new Error('图片打不开')); im.src = src; });
/** 打开分享面板。what：{ kind, ref?, item? } */
export async function shareSheet({ kind, ref, item }) {
    const d = D(); let o;
    if (kind === 'group' || kind === 'artist') { const t = M.resolveTicket(d, ref); o = { k: ref.type, n: M.ticketName(d, ref), t: M.ticketString(d, ref), neg: M.ticketNeg(d, ref) || '', note: t.item.note || '', model: t.item.model || '' }; scCover = M.ticketCover(d, ref)?.path || null; }
    if (kind === 'fixed') { o = { k: 'fixed', n: item.n, t: item.t }; scCover = null; }
    if (kind === 'snip') { o = { k: 'snip', n: item.n, t: item.t }; scCover = null; }
    if (kind === 'wild') { o = { k: 'wild', n: item.name, t: (item.lines || []).join('\n') }; scCover = null; }
    if (kind === 'character') { const { name, aliases, gender, appearance, outfits, negative, work, canonTag } = item; o = { k: 'character', n: name, t: JSON.stringify({ name, aliases, gender, appearance, outfits: (outfits || []).map(({ name, tags }) => ({ name, tags })), negative, work, canonTag }) }; scCover = item.avatar || item.image || null; }
    if (kind === 'outfit') { const { name, tags } = item; o = { k: 'outfit', n: name, t: JSON.stringify({ name, tags }) }; scCover = item.image || null; }
    scObj = o; scImg = false; scView = 'text';
    $('#scTitle').textContent = '分享 ' + o.n; $('#scSw').style.backgroundImage = ''; $('#scSw').hidden = !scCover;
    if (scCover) db.thumbUrl(scCover).then(t => { $('#scSw').style.backgroundImage = `url("${t.url}")`; }).catch(() => {});
    await drawCode(); openSheet('shareCode');
}
async function drawCode() {
    const o = { v: 2, ...scObj };
    if (scImg && scCover) { try { o.img = await smallJpeg(scCover); } catch { } }
    const n = o.k === 'group' ? M.parseArtistString(o.t).members.length + '位' : KDESC[o.k];
    $('#scCode').textContent = `智库口令 #ZK2 ${o.n.replace(/#/g, '')} ${n}#${await pack(o)}`;
    $('#scOpts').innerHTML = scCover ? row({ ic: 'img', t: '带一张小例图', go: false, tail: boxEl(scImg), attrs: ' id="scImgT"' }) : '';
    $$('#scTabs button').forEach(b => b.classList.toggle('on', b.dataset.v === scView));
    $('#scCode').hidden = scView !== 'text'; $('#scQr').hidden = scView !== 'qr'; $('#scCard').hidden = scView !== 'card';
    $('#scNote').textContent = ''; scQrData = '';
    if (scView === 'text') return;
    try {
        let qr = qrcode(0, 'L'); qr.addData($('#scCode').textContent); qr.make();
        scQrData = qr.createDataURL(5, 4);
        if (scView === 'qr') { $('#scQr').innerHTML = `<img src="${scQrData}" alt="智库口令二维码">`; return; }
        const c = $('#scCard'), x = c.getContext('2d'), im = await loadPicture(scQrData); c.width = 720; c.height = 920;
        x.fillStyle = '#F3F2EF'; x.fillRect(0, 0, 720, 920); x.fillStyle = '#1E1B18';
        x.font = '600 48px sans-serif'; x.fillText('智库', 56, 92);
        let fs = 38; do { x.font = `600 ${fs}px sans-serif`; fs -= 2; } while (x.measureText(scObj.n).width > 600 && fs >= 24);
        x.fillText(scObj.n, 56, 168); x.drawImage(im, 70, 210, 580, 580);
        x.font = '26px sans-serif'; x.fillText('扫码收下这份分享', 56, 850);
    } catch { $('#scQr').innerHTML = ''; $('#scNote').textContent = '内容太长，二维码放不下；请用文字口令分享'; }
}
let ciObj = null;
export async function checkClipboardCode(manual = false) {
    let t = ''; try { t = await readClip(); } catch { if (manual) toast('读不了剪贴板，长按粘贴到输入框里'); }
    if (!t && manual) { t = await ask({ title: '粘贴口令', ok: '认一下', input: '', placeholder: '智库口令 #ZK2' }) || ''; }
    return openCodeText(t, manual);
}
async function openCodeText(t, manual = false) {
    const m = CODE_RE.exec(t || ''); if (!m) { if (manual && t) toast('这不是智库口令'); return; }
    if (!manual && A().lastCode === m[1]) return;
    A().lastCode = m[1]; save();
    try { ciObj = await unpack(m[1]); } catch { toast('口令坏了，可能没复制全'); return; }
    if (!ciObj?.k || !ciObj?.t) return;
    $('#ciName').textContent = ciObj.n || '没起名';
    $('#ciMeta').textContent = KDESC[ciObj.k] + (ciObj.k === 'group' ? `　${M.parseArtistString(ciObj.t).members.length} 位` : '');
    $('#ciText').textContent = ciObj.t.length > 400 ? ciObj.t.slice(0, 400) + '…' : ciObj.t;
    $('#ciSw').style.backgroundImage = ciObj.img ? `url("${ciObj.img}")` : ''; $('#ciSw').hidden = !ciObj.img;
    $('#ciTry').hidden = !(ciObj.k === 'group' || ciObj.k === 'artist');
    $('#ciSave').lastChild.textContent = { group: '收进画师库', artist: '收进画师库', character: '收进角色', outfit: '收进衣柜', fixed: '收进固定提示词', snip: '收进片段', wild: '收进词卡' }[ciObj.k] || '收下';
    openSheet('codeIn');
}
async function saveCode() {
    const d = D(), o = ciObj; if (!o) return;
    if (o.k === 'group' || o.k === 'artist') {
        const r = M.createFromString(d, { name: o.n, text: o.t, note: o.note || '口令导入', neg: o.neg || '', forceGroup: o.k === 'group' });
        if (r?.type === 'group') { d.groups[r.id].name = o.n || d.groups[r.id].name; if (o.model) d.groups[r.id].model = o.model; }
        if (r && o.img) { try { const im = await db.putImage(o.img); M.resolveTicket(d, r).item.images.push({ id: M.uid('i'), path: im.path, nsfw: false, template: '', createdAt: Date.now() }); } catch { } }
        save(); renderLib(); closeSheet(); toast('已收进画师库', { action: '用它', actionIcon: 'star', onAction: () => { setActive(r); tab('gen'); } });
    }
    if (o.k === 'fixed') { A().fixed.unshift({ id: M.uid('f'), n: o.n, t: o.t, on: false }); renderFix(); save(); closeSheet(); toast('已收进固定提示词'); }
    if (o.k === 'snip') { SN().push({ id: M.uid('s'), n: o.n, t: o.t }); save(); closeSheet(); toast('已收进片段'); }
    if (o.k === 'wild') { const id = M.uid('w'); WL()[id] = { id, name: o.n, lines: o.t.split('\n').map(s => s.trim()).filter(Boolean) }; save(); closeSheet(); toast('已收进词卡'); }
    if (o.k === 'character') { const c = JSON.parse(o.t), key = M.uid('c_'); (d.characters ||= {})[key] = { ...c, key, name: o.n, outfits: c.outfits || [], createdAt: Date.now() }; save(); closeSheet(); toast('已收进角色'); }
    if (o.k === 'outfit') { const it = JSON.parse(o.t), id = M.uid('o_'); (d.outfits ||= {})[id] = { ...it, id, name: o.n, createdAt: Date.now() }; save(); closeSheet(); toast('已收进衣柜'); }
    addLog({ kind: 'data', title: '口令导入 ' + o.n, ok: true, detail: KDESC[o.k] });
}
async function tryCode() {
    const o = ciObj; if (!o) return; closeSheet(); tab('gen');
    if (!hasKey()) { toast('先到设置 → NovelAI 填 key'); push('nai'); return; }
    toast('在用 ' + o.n + ' 试一张…');
    $('#hero').classList.add('busy');
    try { const it = await genOne({ ...snapshot(), active: null, artistText: o.t, artistNeg: o.neg || '' }); showHero(it.url); toast('出好了', { action: '收进画师库', actionIcon: 'download', onAction: () => { ciObj = o; saveCode(); } }); }
    catch (e) { toast(errText(e)); } finally { $('#hero').classList.remove('busy'); }
}

// ═════ 看图找画师（本地比画风：颜色分布 + 线条方向，不用 AI） ═════
let feats = null, featDirty = false;
async function loadFeats() { if (!feats) { try { feats = (await db.kvGet('feat')) || {}; } catch { feats = {}; } } return feats; }
const saveFeats = () => { if (featDirty) { featDirty = false; db.kvSet('feat', feats).catch(() => {}); } };
async function featOf(path, srcUrl) {
    await loadFeats(); if (feats[path]) return feats[path];
    const url = srcUrl || (await db.thumbUrl(path)).url;
    const im = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('图打不开')); i.src = url; });
    const S = 48, c = document.createElement('canvas'); c.width = S; c.height = S; const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0, S, S); const px = x.getImageData(0, 0, S, S).data;
    const hist = new Array(72 + 8 + 4).fill(0), g = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) {
        const r = px[i * 4] / 255, gg = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255; const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), v = mx, s = mx ? (mx - mn) / mx : 0;
        let h = 0; if (mx !== mn) { h = mx === r ? (gg - b) / (mx - mn) : mx === gg ? 2 + (b - r) / (mx - mn) : 4 + (r - gg) / (mx - mn); h = ((h * 60) + 360) % 360; }
        hist[Math.min(7, Math.floor(h / 45)) * 9 + Math.min(2, Math.floor(s * 3)) * 3 + Math.min(2, Math.floor(v * 3))]++;
        g[i] = 0.299 * r + 0.587 * gg + 0.114 * b;
    }
    let edge = 0;
    for (let y = 1; y < S - 1; y++) for (let x2 = 1; x2 < S - 1; x2++) { const i = y * S + x2; const gx = g[i + 1] - g[i - 1], gy = g[i + S] - g[i - S]; const m = Math.hypot(gx, gy); if (m < 0.04) continue; edge += m; const a = (Math.atan2(gy, gx) + Math.PI) % Math.PI; hist[72 + Math.min(7, Math.floor(a / Math.PI * 8))] += m * 12; }
    let mean = 0; for (const v of g) mean += v; mean /= g.length; let sd = 0; for (const v of g) sd += (v - mean) ** 2; sd = Math.sqrt(sd / g.length);
    hist[80] = mean * 300; hist[81] = sd * 600; hist[82] = edge / 3; hist[83] = 0;
    const tot = hist.reduce((a, b) => a + b, 0) || 1; const f = hist.map(v => Math.round(v / tot * 1e4) / 1e4);
    if (!srcUrl) { feats[path] = f; featDirty = true; }
    return f;
}
const simil = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.min(a[i], b[i]); return s; };
let faPath = null, faUrl = null, faTab = 'all', faRun = 0;
async function runFind() {
    const my = ++faRun, d = D();
    $('#faBody').innerHTML = `<div class="fsrc"><img id="faImg" alt=""></div><div class="seg2 mx16 mt16" id="faTabs"><button data-v="all"${faTab === 'all' ? ' class="on"' : ''}>我的例图</button><button data-v="fav"${faTab === 'fav' ? ' class="on"' : ''}>收藏的</button></div><p class="ctr sub" id="faProg">在比…</p><div class="bgrid" id="faGrid"></div>`;
    $('#faImg').src = faUrl || (await db.thumbUrl(faPath)).url;
    let target; try { target = await featOf(faPath || 'tmp', faUrl || (await db.thumbUrl(faPath)).url); } catch (e) { $('#faProg').textContent = errText(e); return; }
    const items = [...Object.values(d.groups).map(g => ({ ref: { type: 'group', id: g.id }, it: g })), ...Object.values(d.artists).map(a => ({ ref: { type: 'artist', id: a.id }, it: a }))].filter(x => (x.it.images || []).some(i => String(i.path).startsWith('app:')) && (faTab === 'all' || x.it.fav));
    if (!items.length) { $('#faProg').textContent = faTab === 'fav' ? '收藏里还没有带例图的' : '画师库里还没有例图，先出几张例图再来找'; return; }
    const res = []; let n = 0;
    for (const x of items) {
        if (my !== faRun) return;
        let best = 0; for (const im of x.it.images.filter(i => String(i.path).startsWith('app:')).slice(-3)) { try { best = Math.max(best, simil(target, await featOf(im.path))); } catch { } }
        res.push({ ...x, s: best }); n++;
        if (n % 20 === 0) { $('#faProg').textContent = `在比 ${n} / ${items.length}`; await new Promise(r => setTimeout(r, 0)); }
    }
    saveFeats();
    res.sort((a, b) => b.s - a.s); const top = res.slice(0, 12);
    $('#faProg').textContent = '';
    $('#faGrid').innerHTML = top.map((x, i) => `<button class="bt" data-fi="${i}"><span class="bimg ok" data-cv="${esc(M.ticketCover(d, x.ref)?.path || '')}"><span class="pct">${Math.round(x.s * 100)}%</span></span><b>${esc(M.ticketName(d, x.ref))}</b></button>`).join('');
    $('#faGrid')._top = top;
    for (const s of $$('#faGrid [data-cv]')) if (s.dataset.cv) db.thumbUrl(s.dataset.cv).then(t => { s.style.backgroundImage = `url("${t.url}")`; }).catch(() => {});
}

// ═════ 第一次打开 ═════
function renderWelcome() {
    const ai = D().options?.apis?.length;
    const n = Object.keys(D().groups).length;
    $('#welList').innerHTML = [
        row({ ic: 'key', t: '填 NovelAI key', v: hasKey() ? '已填' : '出图要用', attrs: ' data-wg="nai"' }),
        row({ ic: 'download', t: '导入酒馆版的数据', v: n ? `已有 ${n} 串` : '可以之后再弄', attrs: ' data-wg="data"' }),
        row({ ic: 'wand', t: '加一个 AI 接口', v: ai ? '已加' : '写成标签要用', attrs: ' data-wg="preset"' }),
    ].join('');
}

export function initExtra() {
    posUndo.onState = () => { for (const [u, r] of [['#posUndo', '#posRedo'], ['#peUndo', '#peRedo']]) { $(u).disabled = !posUndo.canUndo(); $(r).disabled = !posUndo.canRedo(); } };
    // 回收站
    onPage.trash = renderTrash;
    $('#trTabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; trTab = b.dataset.v; $$('#trTabs button').forEach(x => x.classList.toggle('on', x === b)); renderTrash(); };
    $('#trBody').onclick = async e => {
        const r = e.target.closest('[data-rs]'); if (r) { trashRestore(r.dataset.rs); renderTrash(); return; }
        const row0 = e.target.closest('[data-tr]'); if (!row0) return; const t = TR().find(x => x.id === row0.dataset.tr); if (!t) return;
        const i = await menu(t.name, [{ t: '恢复', ic: 'undo' }, { t: '彻底删除', ic: 'trash', danger: true }]);
        if (i === 0) { trashRestore(t.id); renderTrash(); }
        if (i === 1 && await ask({ title: `彻底删除「${t.name}」？`, desc: '删了就找不回来了', ok: '彻底删除', danger: true })) { await hardDelete([t]); renderTrash(); toast('已彻底删除'); }
    };
    $('#trClear').onclick = async () => { if (!TR().length) return; if (!(await ask({ title: `清空回收站里的 ${TR().length} 项？`, desc: '删了就找不回来了', ok: '清空', danger: true }))) return; await hardDelete([...TR()]); renderTrash(); toast('已清空'); };
    // 拉黑
    $('#bkReasons').onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; const t = b.dataset.r; bkSel.has(t) ? bkSel.delete(t) : bkSel.add(t); b.classList.toggle('on', bkSel.has(t)); };
    longPress($('#bkReasons'), '[data-r]', async (e, b) => { const t = b.dataset.r; if (REASONS.includes(t)) return; if (await ask({ title: `删掉原因「${t}」？`, ok: '删除', danger: true })) { A().myReasons = (A().myReasons || []).filter(x => x !== t); save(); drawReasons(); } });
    $('#bkSkip').onclick = e => { const b = e.target.closest('[data-sk]'); if (!b) return; bkSkip[b.dataset.sk] = !bkSkip[b.dataset.sk]; drawSkip(); };
    $('#bkGo').onclick = doBlock;
    onPage.blacklist = () => renderBlack(); onPage['blacklist:back'] = renderBlack;
    $('#blTabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; blTab = b.dataset.v; $$('#blTabs button').forEach(x => x.classList.toggle('on', x === b)); renderBlack(); };
    swipeList($('#blList'), '.swp');
    $('#blList').onclick = async e => {
        const rows = $('#blList')._rows || [];
        if (e.target.closest('#blAddTag')) { const t = await ask({ title: '拉黑一个标签', ok: '拉黑', input: '', placeholder: 'english tag' }); if (!t) return; const d = D(); d.blockedTags ||= []; if (!d.blockedTags.includes(t)) d.blockedTags.push(t); save(); renderBlack(); return; }
        const g = e.target.closest('[data-gen]'); if (g) { const r = rows[+g.dataset.gen]; setActive(r.ref); while (back()); tab('gen'); return; }
        const u = e.target.closest('[data-un]'); if (u) { const r = rows[+u.dataset.un]; if (blTab === 'tag') { D().blockedTags = (D().blockedTags || []).filter(x => String(x) !== r.tag); save(); } else if (r.ref) unblock(r.ref); else { M.unBan(D(), r.tag); save(); } renderBlack(); toast('已解除'); return; }
        const s = e.target.closest('.swp'); if (!s) return; const r = rows[+s.dataset.i];
        const i = await menu(r.n, [...(r.ref ? [{ t: '拿去生图', ic: 'star' }] : []), { t: '解除拉黑', ic: 'undo' }]);
        if (i == null) return; if (r.ref && i === 0) { setActive(r.ref); while (back()); tab('gen'); return; }
        if (blTab === 'tag') D().blockedTags = (D().blockedTags || []).filter(x => String(x) !== r.tag); else if (r.ref) unblock(r.ref); else M.unBan(D(), r.tag);
        save(); renderBlack(); toast('已解除');
    };
    // 改动记录
    onPage.versions = gid => { verGid = gid; verSel = -1; renderVersions(); };
    $('#verList').onclick = async e => {
        const L = verOrder(verGid), d = D();
        const rv = e.target.closest('[data-rv]'); if (rv) {
            const v = L[+rv.dataset.rv]; const r = { type: 'group', id: verGid }; const old = M.ticketString(d, r), oldNeg = d.groups[verGid].neg || '';
            M.overwriteGroup(d, r, v.text, v.neg); recordVersion(verGid, old, oldNeg, v.text, v.neg, '回到 ' + (dayLabel(v.at) === '今天' ? new Date(v.at).toTimeString().slice(0, 5) : dayLabel(v.at)) + ' 那版');
            save(); renderLib(); renderGen(); verSel = -1; renderVersions(); toast('已回到那一版'); return;
        }
        const r = e.target.closest('[data-v]'); if (r) { verSel = +r.dataset.v === verSel ? -1 : +r.dataset.v; renderVersions(); }
    };
    // 随机词库
    onPage.wild = renderWild; onPage['wild:back'] = renderWild;
    $('#wildNew').onclick = () => push('wildEdit', null);
    $('#wildList').onclick = e => { const b = e.target.closest('[data-w]'); if (b) push('wildEdit', b.dataset.w); };
    onPage.wildEdit = id => { weId = id; const w = id && WL()[id]; $('#weTitle').textContent = w ? '__' + w.name + '__' : '新建词卡'; $('#weName').value = w?.name || ''; $('#weText').value = (w?.lines || []).join('\n'); $('#weDel').hidden = !w; };
    $('#weSave').onclick = () => { const n = $('#weName').value.trim().replace(/^_+|_+$/g, '').replace(/\s+/g, '_'); if (!n) { toast('先起个名字'); return; } const lines = $('#weText').value.split('\n').map(s => s.trim()).filter(Boolean); if (!lines.length) { toast('一行写一个，至少一行'); return; } const id = weId || M.uid('w'); WL()[id] = { id, name: n, lines }; save(); back(); toast('已保存，提示词里写 __' + n + '__ 就会随机抽一条'); };
    $('#weDel').onclick = () => { const w = WL()[weId]; if (!w) return; delete WL()[weId]; const tid = trashPut({ kind: 'wild', name: '__' + w.name + '__', payload: { w } }); back(); toast('已放进回收站', { action: '撤销', onAction: () => { trashRestore(tid); renderWild(); } }); };
    // 正面提示词编辑页：撤销 重做 片段 词卡 体检
    onPage.posEdit = () => { $('#pePos').value = G().pos; posUndo.onState(); renderSnips(); drawLint(); setTimeout(() => $('#pePos').focus(), 460); };
    onPage['posEdit:back'] = () => renderSnips();
    $('#pePos').addEventListener('input', () => { G().pos = $('#pePos').value; $('#pos').value = G().pos; posUndo.typed(); save(); drawLint(); });
    $('#peUndo').onclick = () => { posUndo.undo(); drawLint(); }; $('#peRedo').onclick = () => { posUndo.redo(); drawLint(); };
    $('#snipSave').onclick = async () => { const ta = $('#pePos'); const t = ta.value.slice(ta.selectionStart, ta.selectionEnd).trim(); if (!t) { toast('先在上面选中一段'); return; } const n = await ask({ title: '存成片段', ok: '保存', input: t.slice(0, 8) }); if (!n) return; SN().push({ id: M.uid('s'), n, t }); save(); renderSnips(); toast('已存成片段'); };
    $('#snipList').addEventListener('pointerdown', e => { if (e.target.closest('[data-s]')) e.preventDefault(); });
    $('#wildChips').addEventListener('pointerdown', e => { if (e.target.closest('[data-wc]')) e.preventDefault(); });
    $('#snipList').onclick = e => { const b = e.target.closest('[data-s]'); if (b) insertAtCursor(SN()[+b.dataset.s].t); };
    $('#wildChips').onclick = e => { const b = e.target.closest('[data-wc]'); if (b) insertAtCursor('__' + b.dataset.wc + '__'); };
    longPress($('#snipList'), '[data-s]', async (e, b) => {
        const i = +b.dataset.s, s = SN()[i];
        const k = await menu(s.n, [{ t: '改名', ic: 'edit' }, { t: '改内容', ic: 'pen' }, { t: '分享口令', ic: 'share' }, { t: '往前挪', ic: 'back' }, { t: '删除', ic: 'trash', danger: true }]);
        if (k === 0) { const v = await ask({ title: '改名', ok: '保存', input: s.n }); if (v) s.n = v; }
        if (k === 1) { const v = await ask({ title: s.n, ok: '保存', input: s.t }); if (v) s.t = v; }
        if (k === 2) { shareSheet({ kind: 'snip', item: s }); return; }
        if (k === 3 && i > 0) { SN().splice(i - 1, 0, SN().splice(i, 1)[0]); }
        if (k === 4) { SN().splice(i, 1); const tid = trashPut({ kind: 'snip', name: s.n, payload: { s, i } }); toast('已放进回收站', { action: '撤销', onAction: () => { trashRestore(tid); renderSnips(); } }); }
        save(); renderSnips();
    });
    // 口令
    $('#scTabs').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; scView = b.dataset.v; drawCode().catch(er => toast(errText(er))); };
    $('#scOpts').onclick = e => { if (e.target.closest('#scImgT')) { scImg = !scImg; drawCode().catch(er => toast(errText(er))); } };
    $('#scCopy').onclick = async () => { try { await copyText($('#scCode').textContent); A().lastCode = CODE_RE.exec($('#scCode').textContent)?.[1]; save(); closeSheet(); toast('已复制口令，发给别人粘贴就行'); } catch { toast('复制不了'); } };
    $('#scSend').onclick = async () => { const t = $('#scCode').textContent; const sh = window.Capacitor?.Plugins?.Share; try { if (scView === 'card' && scQrData) { await saveFile('智库分享.png', await new Promise(ok => $('#scCard').toBlob(ok, 'image/png'))); return; } if (scView === 'qr' && scQrData) { await saveFile('智库二维码.png', await (await fetch(scQrData)).blob()); return; } if (sh && window.Capacitor.isNativePlatform?.()) await sh.share({ text: t, dialogTitle: '发给' }); else if (navigator.share) await navigator.share({ text: t }); else { await copyText(t); toast('已复制口令'); } } catch (e) { if (e?.name !== 'AbortError') toast(errText(e)); } };
    $('#ciFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const im = await loadPicture(await db.blobToDataUrl(f)), c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const code = globalThis.jsQR?.(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height); if (!code) throw new Error('图片里没有识别到二维码'); await openCodeText(code.data, true); } catch (er) { toast(errText(er)); } };
    $('#ciSave').onclick = () => saveCode().catch(e => toast(errText(e)));
    $('#ciTry').onclick = tryCode;
    // 找画师
    onPage.findArt = async ({ path } = {}) => { faPath = path || null; faUrl = null; if (!faPath) { $('#faBody').innerHTML = '<div class="empty"><p>选一张图，看你库里哪些画师串画风最像</p></div>'; $('#faFile').click(); return; } runFind(); };
    $('#faFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; faPath = null; faUrl = await db.blobToDataUrl(f); runFind(); };
    $('#faBody').onclick = e => { const t = e.target.closest('#faTabs button'); if (t) { faTab = t.dataset.v; runFind(); return; } const b = e.target.closest('[data-fi]'); if (b) { const x = $('#faGrid')._top[+b.dataset.fi]; setActive(x.ref); while (back()); tab('gen'); } };
    // 第一次打开
    onPage.welcome = renderWelcome; onPage['welcome:back'] = renderWelcome;
    $('#welList').onclick = e => { const b = e.target.closest('[data-wg]'); if (b) push(b.dataset.wg); };
    $('#welGo').onclick = () => { A().welcomed = true; save(); back(); renderGen(); };
}
