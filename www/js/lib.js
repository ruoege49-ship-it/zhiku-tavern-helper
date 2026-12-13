// 画师库：画师串 / 单个画师 / 收藏，两列瀑布流；新建、编辑、随机一串、长按多选组成画师串、例图
import { $, $$, esc, D, A, save, toast, errText, onPage, onTab, push, back, ask, menu, longPress, M, db } from './ui.js';
import * as N from './lib/nai.js';
import { renderGen } from './app.js';
import { extras, isBlocked, setBlocked, unblock, putTrash, restoreTrash, recordVersion } from './lib/extras.js';
import { shareItem } from './code-share.js';
import { openBlock } from './block-ui.js';

let kind = 'str', q = '', shown = 0, list = [], hA = 0, hB = 0, obs = null, gen = 0, loading = false;
const sel = new Set(); let selecting = false;

export function setActive(ref, { quiet = false } = {}) {
    const d = D(); d.active = ref; if (ref) M.touchRecent(d, ref); save(); renderGen();
    $$('#lib .art').forEach(b => b.classList.toggle('cur', !!ref && b.dataset.t === ref.type && b.dataset.id === ref.id));
    if (!quiet && ref) toast('已换成 ' + M.ticketName(d, ref));
}
const nameOf = (d, r) => M.ticketName(d, r);
function itemsFor() {
    const d = D(), ql = q.toLowerCase();
    const hay = (r, it) => (nameOf(d, r) + ' ' + (it.note || '') + ' ' + (r.type === 'group' ? M.ticketString(d, r) : it.tag)).toLowerCase();
    let out;
    if (kind === 'one') out = Object.values(d.artists).map(a => ({ type: 'artist', id: a.id, it: a })).sort((x, y) => x.it.tag.localeCompare(y.it.tag));
    else if (kind === 'fav') out = [...Object.values(d.groups).filter(g => g.fav).map(g => ({ type: 'group', id: g.id, it: g })), ...Object.values(d.artists).filter(a => a.fav).map(a => ({ type: 'artist', id: a.id, it: a }))];
    else out = Object.values(d.groups).map(g => ({ type: 'group', id: g.id, it: g })).sort((x, y) => (y.it.usedAt || y.it.createdAt || 0) - (x.it.usedAt || x.it.createdAt || 0));
    return ql ? out.filter(x => hay(x, x.it).includes(ql)) : out;
}
function counts() {
    const d = D();
    const fav = Object.values(d.groups).filter(g => g.fav).length + Object.values(d.artists).filter(a => a.fav).length;
    const [a, b, c] = $$('#libTabs button');
    a.textContent = `画师串 ${Object.keys(d.groups).length}`; b.textContent = `单个画师 ${Object.keys(d.artists).length}`; c.textContent = `收藏 ${fav}`;
}
export function renderLib() {
    counts(); list = itemsFor(); shown = 0; hA = hB = 0; gen++; loading = false;
    $('#lib .cols').classList.toggle('list-mode', A().libView === 'list');
    $('#libView').setAttribute('aria-label',A().libView === 'list' ? '切换大图视图' : '切换列表视图');
    $('#colA').innerHTML = ''; $('#colB').innerHTML = '';
    $('#libMore').textContent = list.length ? '' : (q ? '没找到「' + q + '」' : kind === 'fav' ? '还没有收藏' : '画师库还是空的');
    more();
}
async function more() {
    if (loading || shown >= list.length) return;
    loading = true; const my = gen;
    const d = D(), part = list.slice(shown, shown + 30);
    // 先把这一批的缩略图都拿到，再一次性按顺序插进去（中途重新渲染了就丢掉）
    const rows = await Promise.all(part.map(async x => {
        const r = { type: x.type, id: x.id }, cov = (x.it.cover && x.it.images.find(i => i.path === x.it.cover)) || M.ticketCover(d, r);
        const t = cov ? await db.thumbUrl(cov.path).catch(() => null) : null;
        return { x, r, cov, t };
    }));
    if (my !== gen) return;
    shown += part.length;
    let left = '', right = '';
    for (const { x, r, cov, t } of rows) {
        const ratio = t?.w && t?.h ? t.h / t.w : 1.33;
        const cur = M.sameRef(r, d.active), s = sel.has(x.type + ':' + x.id);
        const sub = x.type === 'group' ? [`${x.it.members.length} 位`, x.it.model ? modelShort(x.it.model) : '', x.it.note || ''].filter(Boolean).join('　') : [x.it.note || '', x.it.images.length ? x.it.images.length + ' 张例图' : ''].filter(Boolean).join('　');
        const ph = t?.url ? `<span class="ph" style="aspect-ratio:${(1 / ratio).toFixed(4)}"><img src="${t.url}" alt="" loading="lazy"></span>` : `<span class="ph noimg">${cov ? '例图在酒馆里' : '没有例图'}</span>`;
        const blocked = !!extras(d).blocked[`${x.type}:${x.id}`];
        const html = `<button class="art${cur ? ' cur' : ''}${s ? ' sel' : ''}" data-t="${x.type}" data-id="${esc(x.id)}">${ph}${blocked ? '<span class="blocked-mark" aria-label="已拉黑">⊘</span>' : ''}${s ? '<span class="tick">✓</span>' : ''}<b>${esc(nameOf(d, r))}</b><small>${esc(sub)}</small></button>`;
        const h = ratio * 170 + 64 + Math.ceil(nameOf(d, r).length / 9) * 20;
        if (A().libView === 'list' || hA <= hB) { left += html; hA += h; } else { right += html; hB += h; }
    }
    $('#colA').insertAdjacentHTML('beforeend', left); $('#colB').insertAdjacentHTML('beforeend', right);
    loading = false;
    // 还没填满一屏就接着加载
    const m = $('#libMore').getBoundingClientRect(); if (m.top < innerHeight + 600) more();
}
const modelShort = m => (N.MODELS.find(x => x[0] === m)?.[1] || m).replace('NAI Diffusion ', 'NAI ');

function selUi() { $('#selBar').hidden = !selecting; $('#selN').textContent = `选了 ${sel.size} 位`; }
function toggleSel(b, on) { const k = b.dataset.t + ':' + b.dataset.id; if (on ?? !sel.has(k)) sel.add(k); else sel.delete(k); const has = sel.has(k); b.classList.toggle('sel', has); b.querySelector('.tick')?.remove(); if (has) b.insertAdjacentHTML('afterbegin', '<span class="tick">✓</span>'); selUi(); }
function endSel() { selecting = false; sel.clear(); $$('#lib .art.sel').forEach(b => { b.classList.remove('sel'); b.querySelector('.tick')?.remove(); }); selUi(); }

export function initLib() {
    $('#libImport').onclick=()=>document.dispatchEvent(new Event('zk-import-data'));
    $('#libView').onclick = () => { A().libView = A().libView === 'list' ? 'grid' : 'list'; save(); renderLib(); };
    onTab.lib = () => { if (!list.length || $('#colA').children.length === 0) renderLib(); };
    $('#libQ').addEventListener('input', () => { q = $('#libQ').value.trim(); renderLib(); });
    $('#libTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $$('#libTabs button').forEach(x => x.classList.toggle('on', x === b)); kind = b.dataset.t; endSel(); renderLib(); $('#libScroll').scrollTop = 0; });
    obs = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) more(); }, { root: $('#libScroll'), rootMargin: '600px' });
    obs.observe($('#libMore'));
    const cols = $('#lib .cols');
    cols.addEventListener('click', e => {
        const b = e.target.closest('.art'); if (!b) return;
        const r = { type: b.dataset.t, id: b.dataset.id };
        if (selecting) { if (r.type === 'artist') toggleSel(b); return; }
        setActive(r);
    });
    // 长按：单个画师进入多选（按住滑动连选）；画师串弹菜单
    let sweep = null;
    longPress(cols, '.art', async (e, b) => {
        if (b.dataset.t === 'artist') {
            const action = await menu('单个画师', [{ t: '多选组成画师串' }, { t: '画师操作' }]);
            if (action === 0) { selecting = true; toggleSel(b, true); sweep = { on: true }; try { cols.setPointerCapture(e.pointerId); } catch {} }
            if (action === 1) groupMenu({ type: 'artist', id: b.dataset.id });
            return;
        }
        groupMenu({ type: b.dataset.t, id: b.dataset.id });
    });
    cols.addEventListener('pointermove', e => { if (!sweep) return; const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.art[data-t=artist]'); if (el && !sel.has('artist:' + el.dataset.id)) toggleSel(el, true); });
    const stop = () => { sweep = null; }; cols.addEventListener('pointerup', stop); cols.addEventListener('pointercancel', stop);
    $('#selClear').onclick = endSel;
    $('#selAll').onclick = () => { $$('#lib .art[data-t=artist]').forEach(b => toggleSel(b, true)); for (const x of list) if (x.type === 'artist') sel.add('artist:' + x.id); selUi(); };
    $('#selMake').onclick = async () => {
        const d = D(); const tags = [...sel].map(k => d.artists[k.split(':')[1]]?.tag).filter(Boolean);
        if (tags.length < 2) { toast('至少选 2 位'); return; }
        const name = await ask({ title: '组成画师串', ok: '保存', input: tags.slice(0, 2).map(t => t.replace(/^artist:/, '')).join(' + ') }); if (!name) return;
        const r = M.createFromString(d, { name, text: tags.join(', '), forceGroup: true }); if (r?.type === 'group') d.groups[r.id].name = name;
        endSel(); setActive(r, { quiet: true }); save(); kind = 'str'; $$('#libTabs button').forEach(x => x.classList.toggle('on', x.dataset.t === 'str')); renderLib(); toast('已保存，正在用');
    };
    $('#rnd').onclick = () => {
        const d = D(); let pool = (kind === 'one' || q ? list.filter(x => x.type === 'artist').map(x => x.it) : Object.values(d.artists));
        if (kind === 'fav') pool = list.flatMap(x => x.type === 'artist' ? [x.it] : x.it.members.map(m => d.artists[m.artistId]).filter(Boolean));
        pool = pool.filter(a => !M.banInfo(d, a.tag) && !isBlocked(d, 'artist', a.id, 'random') && !isBlocked(d,'tag',a.tag,'random'));
        if (pool.length < 2) { toast('画师太少了，先导入或新建几位'); return; }
        const n = Math.min(pool.length, 4 + Math.floor(Math.random() * 3));
        const pick = [...pool].sort(() => Math.random() - .5).slice(0, n).map(a => a.tag);
        const short = pick.map(t => t.replace(/^artist:/, ''));
        const r = M.createFromString(d, { name: '随机 ' + short.slice(0, 2).join(' + '), text: pick.join(', '), note: '随机抽的', forceGroup: true });
        if (r?.type === 'group') d.groups[r.id].name = '随机 ' + short.slice(0, 2).join(' + ');
        setActive(r, { quiet: true }); save(); if (kind === 'str') renderLib(); else counts(); toast('抽到 ' + short.join('、'));
    };
    $('#libNew').onclick = () => push('artEdit', null);
    initEdit();
}
async function groupMenu(r) {
    const d = D(), t = M.resolveTicket(d, r); if (!t) return;
    const blocked = !!extras(d).blocked[`${r.type}:${r.id}`];
    const acts = [{ t: t.item.fav ? '取消收藏' : '收藏' }, { t: '编辑' }, { t: '出一张例图' }, { t: blocked ? '解除拉黑' : '拉黑' }, { t: '分享口令' }, { t: '删除', danger: true }];
    const i = await menu(nameOf(d, r), acts);
    if (i === 0) { t.item.fav = !t.item.fav; save(); renderLib(); toast(t.item.fav ? '已收藏' : '已取消收藏'); }
    if (i === 1) push('artEdit', r);
    if (i === 2) sampleFor(r);
    if (i === 3) {
        if (blocked) { unblock(d, r.type, r.id); save(); renderLib(); toast('已解除拉黑'); }
        else openBlock(r.type,r.id,nameOf(d,r),renderLib);
    }
    if (i === 4) shareItem(r.type,r.id);
    if (i === 5) {
        if (!(await ask({ title: `删除「${nameOf(d, r)}」？`, desc: t.item.images.length ? `连同 ${t.item.images.length} 张例图` : '', ok: '删除', danger: true }))) return;
        const old = r.type === 'artist' ? { item: structuredClone(t.item), memberships: Object.values(d.groups).filter(g => g.members.some(m => m.artistId === r.id)).map(g => ({ id: g.id, members: structuredClone(g.members) })) } : structuredClone(t.item);
        const row = putTrash(d, r.type, r.id, nameOf(d, r), old);
        r.type === 'group' ? M.deleteGroup(d, r.id) : M.deleteArtist(d, r.id);
        save(); renderLib(); renderGen(); toast('已放进回收站', () => {
            const restored = restoreTrash(d, row.id); if (!restored) return;
            (r.type === 'group' ? d.groups : d.artists)[r.id] = r.type === 'artist' ? restored.value.item : restored.value;
            if (r.type === 'artist') for (const m of restored.value.memberships) if (d.groups[m.id]) d.groups[m.id].members = m.members;
            save(); renderLib(); renderGen();
        });
    }
}
/** 用默认模板（胸像）给这串出一张例图 */
async function sampleFor(r) {
    const d = D(), tpl = d.templates.bust || Object.values(d.templates)[0];
    if (isBlocked(d, r.type, r.id, 'batch')) { toast('这个画师串已设为批量跳过'); return; }
    toast('在出例图…');
    try {
        const pos = [M.ticketString(d, r), tpl.positive].filter(Boolean).join(', ');
        const res = await N.generate({ positive: pos, negative: [tpl.negative, M.ticketNeg(d, r)].filter(Boolean).join(', '), width: 832, height: 1216 });
        const im = await db.putImage(res.image);
        M.resolveTicket(d, r).item.images.push({ id: M.uid('i'), path: im.path, nsfw: false, template: 'bust', createdAt: Date.now() });
        d.history.unshift({ id: M.uid('h'), url: im.path, thumb: im.path, w: im.w, h: im.h, sent: res.sent, from: '例图', at: Date.now() });
        save(); renderLib(); toast('已出好例图');
    } catch (e) { toast(errText(e)); }
}

// ── 新建 / 编辑画师串 ──
let editing = null;
function initEdit() {
    onPage.artEdit = r => {
        editing = r; const d = D(), t = r && M.resolveTicket(d, r);
        $('#aeVersions').hidden = r?.type !== 'group';
        $('#aeTitle').textContent = r ? (r.type === 'group' ? '编辑画师串' : '单个画师') : '新建画师串';
        const it = t?.item || {};
        $('#aeForm').innerHTML = `
          ${r?.type === 'artist' ? `<div class="fld"><label>画师</label><div>${esc(it.tag)}</div></div>` : `<div class="fld"><label for="aeName">名字</label><input id="aeName" class="line" value="${esc(it.name || '')}" placeholder="不填就用前两位画师的名字"></div>
          <div class="fld"><label for="aeStr">画师串</label><textarea id="aeStr" class="line" rows="4" placeholder="artist:xxx, 1.2::artist:yyy::">${esc(r ? M.ticketString(d, r) : '')}</textarea></div>
          <div class="fld"><label for="aeNeg">负面</label><textarea id="aeNeg" class="line" rows="2">${esc(it.neg || '')}</textarea></div>`}
          <div class="fld"><label for="aeNote">备注</label><input id="aeNote" class="line" value="${esc(it.note || '')}"></div>
          ${r?.type === 'artist' ? '' : `<button class="srow" id="aeModel"><span style="flex:1">绑定模型</span><span class="v">${esc(it.model ? modelShort(it.model) : '跟着设置')}</span></button>`}
          ${r ? `<div class="rowb"><h2>例图</h2><label class="tb">从相册加<input type="file" id="aeAdd" accept="image/*" multiple hidden></label></div>` : ''}`;
        $('#aeForm').dataset.model = it.model || '';
        if ($('#aeStr')) $('#aeStr').insertAdjacentHTML('beforebegin', '<button type="button" class="tb" data-expand-editor="aeStr">展开编辑画师串</button>');
        if ($('#aeNeg')) $('#aeNeg').insertAdjacentHTML('beforebegin', '<button type="button" class="tb" data-expand-editor="aeNeg">展开编辑负面</button>');
        $('#aeModel')?.addEventListener('click', async () => { const { pick } = await import('./ui.js'); const v = await pick('绑定模型', [{ v: '', t: '跟着设置' }, ...N.MODELS.map(([v, t]) => ({ v, t }))], $('#aeForm').dataset.model); if (v === undefined) return; $('#aeForm').dataset.model = v; $('#aeModel .v').textContent = v ? modelShort(v) : '跟着设置'; });
        $('#aeAdd')?.addEventListener('change', async e => { const fs = [...e.target.files]; e.target.value = ''; const item = M.resolveTicket(D(), editing)?.item; if (!item) return; for (const f of fs) { try { const im = await db.putImage(f); item.images.push({ id: M.uid('i'), path: im.path, nsfw: false, template: '', createdAt: Date.now() }); } catch (er) { toast(errText(er)); } } save(); drawImgs(); toast(`已加 ${fs.length} 张`); });
        drawImgs();
    };
    $('#aeSave').onclick = () => {
        const d = D(); const note = $('#aeNote')?.value.trim() || '';
        if (editing?.type === 'artist') { d.artists[editing.id].note = note; save(); back(); renderLib(); toast('已保存'); return; }
        const text = $('#aeStr').value.trim(); if (!text) { toast('画师串是空的'); return; }
        const neg = $('#aeNeg').value.trim(); let name = $('#aeName').value.trim();
        const p = M.parseArtistString(text); if (!name) name = p.members.slice(0, 2).map(m => m.tag.replace(/^artist:/, '')).join(' + ') || '新画师串';
        let r = editing;
        const before = r?.type === 'group' && d.groups[r.id] ? structuredClone(d.groups[r.id]) : null;
        if (r) { M.overwriteGroup(d, r, text, neg); const g = d.groups[r.id]; if (g) { g.name = name; g.note = note; } }
        else { r = M.createFromString(d, { name, text, note, neg, forceGroup: true }); if (r?.type === 'group') d.groups[r.id].name = name; }
        const g = r?.type === 'group' && d.groups[r.id]; if (g) { if ($('#aeForm').dataset.model) g.model = $('#aeForm').dataset.model; else delete g.model; }
        if (g) recordVersion(d, g, before);
        save(); back(); renderLib(); renderGen(); if (!editing && r) setActive(r, { quiet: true }); toast('已保存');
    };
    $('#aeVersions').onclick = () => { if (editing?.type === 'group') push('versions', editing.id); };
    onPage.versions = id => renderVersions(id);
}
let versionSelection = null;
function renderVersions(id) {
    const g = D().groups[id], rows = extras(D()).versions[id] || [], box = $('#versionsBody');
    if (!g) { box.innerHTML = '<p class="empty">画师串已删除</p>'; return; }
    if (versionSelection == null || versionSelection >= rows.length) versionSelection = rows.length - 1;
    const stringOf = value => M.ticketString({ ...D(), groups:{...D().groups,[id]:{...g,...value,id}} },{type:'group',id});
    const chosen = rows[versionSelection], old = chosen ? M.tokenize(stringOf(chosen.value)) : [], current = M.tokenize(stringOf(g));
    const key=t=>`${t.text.toLowerCase()}@${t.weight}`;
    const oldSet=new Set(old.map(key)),currentSet=new Set(current.map(key));
    const removed=old.filter(t=>!currentSet.has(key(t))).map(t=>`<del>${esc(t.raw || t.text)}</del>`);
    const added=current.filter(t=>!oldSet.has(key(t))).map(t=>`<ins>${esc(t.raw || t.text)}</ins>`);
    box.innerHTML = rows.length ? `<div class="card list mt20">${rows.toReversed().map((v, i) => `<div class="srow version-row${versionSelection === rows.length - 1 - i ? ' selected' : ''}"><button class="version-select" data-version="${rows.length - 1 - i}"><time>${new Date(v.at).toLocaleString('zh-CN')}</time><span>${esc(v.summary)}</span></button>${i === 0 ? '<span class="v">在用</span>' : `<button class="tb" data-restore="${rows.length - 1 - i}">回到这版</button>`}</div>`).join('')}</div><div class="version-diff card"><h2>这版和现在比</h2><p>${[...removed,...added].join('，') || '内容相同'}</p></div>` : '<p class="empty">还没有改动记录</p>';
    box.onclick = async e => {
        const s=e.target.closest('[data-version]'); if(s){versionSelection=+s.dataset.version;renderVersions(id);return;}
        const b = e.target.closest('[data-restore]'); if (!b) return;
        const v = rows[+b.dataset.restore]; if (!v) return;
        if (!(await ask({ title: '回到这版画师串？', ok: '恢复' }))) return;
        const old = structuredClone(g), next = structuredClone(v.value);
        Object.assign(g, next); recordVersion(D(), g, old, Date.now() + 30001);
        save(); renderVersions(id); renderLib(); renderGen(); toast('已恢复这版');
    };
}
async function drawImgs() {
    const box = $('#aeImgs'); const item = editing && M.resolveTicket(D(), editing)?.item;
    if (!item) { box.innerHTML = ''; return; }
    box.innerHTML = item.images.length ? `<div class="imgs">${item.images.map(i => `<button data-p="${esc(i.path)}" aria-label="例图"></button>`).join('')}</div>` : '<p class="sub" style="padding:0 20px">还没有例图</p>';
    for (const b of box.querySelectorAll('[data-p]')) db.thumbUrl(b.dataset.p).then(t => { b.style.backgroundImage = `url("${t.url}")`; });
    box.onclick = async e => {
        const b = e.target.closest('[data-p]'); if (!b) return;
        const i = await menu('这张例图', [{ t: '设为封面' }, { t: '删掉', danger: true }]);
        if (i === 0) { item.cover = b.dataset.p; save(); renderLib(); toast('已设为封面'); }
        if (i === 1) { const im = item.images.find(x => x.path === b.dataset.p); const row = putTrash(D(), 'image', im?.id || b.dataset.p, '例图', { owner: editing, image: im }); if (item.cover === b.dataset.p) delete item.cover; item.images = item.images.filter(x => x.path !== b.dataset.p); save(); drawImgs(); renderLib(); toast('已放进回收站', () => { const restored = restoreTrash(D(), row.id); if (!restored) return; item.images.push(restored.value.image); save(); drawImgs(); renderLib(); }); }
    };
}
