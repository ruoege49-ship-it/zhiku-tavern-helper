import {exportImage} from './watermark.js';
// 公用：状态、存盘、导航（标签页 / 推入页 / 底部面板）、提示、确认框、滑块
import * as db from './lib/db.js';
import * as M from './lib/model.js';
import { ico, watchIcons } from './kit.js';
export { ico };

export const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const S = { data: null };
export const D = () => S.data;
/** APP 自己的设置放在 data.app 里（酒馆版不认这个字段，导回去会忽略） */
export const A = () => (S.data.app ||= {});
export const save = (o) => db.saveData(S.data, o);

let tt;
/** 提示条：toast('已删除', { action: '撤销', onAction, err }) */
export const toast = (m, o = {}) => {
    const t = $('#toast'), a = $('#toastA');
    const isErr = o.err ?? /失败|出错|不行|连不上|没填|不能|坏了|读不出|太少|是空的|不是智库|没拿到|存不进/.test(String(m));
    t.classList.toggle('err', !!isErr);
    $('#toastT').textContent = m;
    t.querySelector('svg.i')?.remove(); t.insertAdjacentHTML('afterbegin', ico(isErr ? 'alert' : o.icon || (/重试|在出|在打包|在用|在比|先把|…$/.test(String(m)) ? 'clock' : 'check'), 18));
    a.hidden = !o.action; a.innerHTML = o.action ? ico(o.actionIcon || 'undo', 16) + o.action : '';
    a.onclick = () => { t.classList.remove('on'); o.onAction?.(); };
    t.classList.add('on'); clearTimeout(tt);
    tt = setTimeout(() => t.classList.remove('on'), o.action ? 5000 : Math.max(1800, String(m).length * 100));
};
export const errText = e => {
    const m = String(e?.message || e || '出错了');
    if (/Missing the following permissions|permission/i.test(m)) return 'APP 没拿到相册权限，存不进相册';
    if (/User cancelled|canceled|AbortError/i.test(m)) return '取消了';
    if (/Failed to fetch|NetworkError|Network request failed/i.test(m)) return '连不上网络，看看网或者代理';
    return /[\u4e00-\u9fa5]/.test(m) ? m : '出错了：' + m;
};

// ───── 导航 ─────
const stack = [];
export const onSheet = {}, onPage = {}, onTab = {};
let curSheet = null, curTab = 'gen';
export const tab = id => { curTab = id; $$('.view').forEach(v => v.classList.toggle('on', v.id === id)); $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === id)); onTab[id]?.(); };
export const currentTab = () => curTab;
export const openSheet = (id, arg) => { closeSheet(); curSheet = $('#sh-' + id); curSheet.classList.add('on'); $('#shade').classList.add('on'); onSheet[id]?.(arg); };
export function closeSheet() { if (!curSheet) return; const s = curSheet; curSheet = null; s.classList.remove('on'); $('#shade').classList.remove('on'); s.dispatchEvent(new Event('closed')); }
export const sheetOpen = () => !!curSheet;
export const push = (id, arg) => { closeSheet(); const p = $('#' + id); if (stack.at(-1)) $('#' + stack.at(-1)).classList.add('under'); stack.push(id); p.style.zIndex = 20 + stack.length; p.classList.add('on'); onPage[id]?.(arg); };
export const back = () => { const id = stack.pop(); if (!id) return false; $('#' + id).dispatchEvent(new Event('leaving')); $('#' + id).classList.remove('on'); const prev = stack.at(-1); if (prev) { $('#' + prev).classList.remove('under'); onPage[prev + ':back']?.(); } else onTab[curTab + ':back']?.(); return true; };
export const topPage = () => stack.at(-1);
/** 系统返回键：先关面板，再退推入页，再回到生图页，最后才退出 */
export function handleBack() {
    if ($('#models') && !$('#models').hidden) { $('#models').hidden = true; return true; }
    if (curSheet) { closeSheet(); return true; }
    if (back()) return true;
    if (curTab !== 'gen') { tab('gen'); return true; }
    return false;
}
export function initNav() {
    watchIcons();
    $$('#tabs button').forEach(b => b.onclick = () => tab(b.dataset.tab));
    $('#shade').onclick = () => closeSheet();
    document.addEventListener('click', e => {
        const s = e.target.closest('[data-sheet]'); if (s) { openSheet(s.dataset.sheet); return; }
        const p = e.target.closest('[data-page]'); if (p) { push(p.dataset.page); return; }
        if (e.target.closest('[data-back]')) back();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') handleBack(); });
    // 面板往下拉关掉
    $$('.sheet').forEach(sh => { let y0 = null; sh.addEventListener('pointerdown', e => { if (e.target.closest('.grab') || (e.target === sh)) y0 = e.clientY; }); sh.addEventListener('pointerup', e => { if (y0 !== null && e.clientY - y0 > 60) closeSheet(); y0 = null; }); });
    const app = window.Capacitor?.Plugins?.App;
    if (app && window.Capacitor.isNativePlatform?.()) app.addListener('backButton', () => { if (!handleBack()) app.minimizeApp?.() ?? app.exitApp(); });
}

// ───── 确认框（底部面板）。返回 true / false；input 时返回填的字 ─────
export function ask({ title, desc = '', ok = '确定', danger = false, input = null, placeholder = '' }) {
    return new Promise(resolve => {
        $('#askT').textContent = title; $('#askD').textContent = desc; $('#askD').hidden = !desc;
        $('#askIn').innerHTML = input != null ? `<input class="line mt16" id="askField" placeholder="${esc(placeholder)}">` : '';
        if (input != null) $('#askField').value = input;
        $('#askNo').innerHTML = ico('x', 18) + '取消';
        const y = $('#askYes'); y.innerHTML = ico(danger ? 'trash' : 'check', 18) + esc(ok); y.style.background = danger ? 'var(--danger)' : ''; y.style.color = danger ? '#fff' : '';
        let done = false;
        const fin = v => { if (done) return; done = true; sh.removeEventListener('closed', onClose); closeSheet(); resolve(v); };
        const sh = $('#sh-ask'); const onClose = () => { if (!done) { done = true; resolve(input != null ? null : false); } };
        $('#askNo').onclick = () => fin(input != null ? null : false);
        y.onclick = () => fin(input != null ? ($('#askField').value.trim()) : true);
        openSheet('ask'); sh.addEventListener('closed', onClose);
        if (input != null) setTimeout(() => $('#askField')?.focus(), 320);
    });
}
/** 选一个：items [{v, t, sub?}]，返回选中的 v（关掉返回 undefined） */
export function pick(title, items, cur) {
    return new Promise(resolve => {
        $('#pickT').textContent = title;
        $('#pickList').innerHTML = items.map((it, i) => `<button class="pick${it.v === cur ? ' on' : ''}${it.danger ? ' danger' : ''}" data-i="${i}">${it.ic ? ico(it.ic, 22) : '<span class="box"></span>'}<span>${esc(it.t)}</span>${it.sub ? `<span class="sub sm">${esc(it.sub)}</span>` : ''}${it.ic && it.v === cur ? '<span class="box on"></span>' : ''}</button>`).join('');
        let done = false;
        const sh = $('#sh-pick');
        const onClose = () => { if (!done) { done = true; resolve(undefined); } };
        $('#pickList').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; done = true; sh.removeEventListener('closed', onClose); closeSheet(); resolve(items[+b.dataset.i].v); };
        openSheet('pick'); sh.addEventListener('closed', onClose);
    });
}
/** 操作菜单：acts [{t, danger?}]，返回下标 */
export function menu(title, acts) {
    return pick(title, acts.map((a, i) => ({ v: i, t: a.t, ic: a.ic || 'go', danger: a.danger }))).then(v => v);
}

// ───── 圆形滑块 ─────
export function knob(el, min, max, val, fn) {
    const set = (v, silent) => { v = Math.max(min, Math.min(max, Math.round(v))); const p = (v - min) / (max - min) * 100; el.querySelector('b').style.width = p + '%'; el.querySelector('span').style.left = p + '%'; el.setAttribute('aria-valuenow', v); if (!silent) fn(v); return v; };
    const at = e => { const r = el.getBoundingClientRect(); set(min + (e.clientX - r.left) / r.width * (max - min)); };
    el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); at(e); el.onpointermove = at; });
    el.addEventListener('pointerup', () => el.onpointermove = null);
    el.addEventListener('keydown', e => { const v = +el.getAttribute('aria-valuenow'); if (e.key === 'ArrowRight' || e.key === 'ArrowUp') set(v + 1); if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') set(v - 1); });
    set(val, true);
    return set;
}
/** 文字分段选择 */
export const seg = (el, fn) => el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; [...el.children].forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset.v ?? b.dataset.t); });
export const segSet = (el, v) => [...el.children].forEach(x => x.classList.toggle('on', (x.dataset.v ?? x.dataset.t) === String(v)));

/** 长按：返回 cleanup。onLong(e, target)；按住期间手指移动超过 8px 取消 */
export function longPress(root, sel, onLong, ms = 450) {
    const protect = () => root.querySelectorAll('img:not([draggable="false"])').forEach(i => i.draggable=false);
    protect();
    new MutationObserver(protect).observe(root,{childList:true,subtree:true});
    root.addEventListener('dragstart',e=>e.preventDefault());
    let p = null;
    root.addEventListener('pointerdown', e => { const t = e.target.closest(sel); if (!t) return; p = { t, x: e.clientX, y: e.clientY, fired: false, timer: setTimeout(() => { if (!p) return; p.fired = true; navigator.vibrate?.(12); onLong(e, t); }, ms) }; });
    root.addEventListener('pointermove', e => { if (p && !p.fired && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) { clearTimeout(p.timer); p = null; } });
    const end = () => { if (p) clearTimeout(p.timer); };
    root.addEventListener('pointerup', end); root.addEventListener('pointercancel', () => { end(); p = null; });
    // 长按后松手的那次 click 不算点
    root.addEventListener('click', e => { if (p?.fired && e.target.closest(sel) === p.t) { e.stopPropagation(); e.preventDefault(); } p = null; }, true);
    root.addEventListener('contextmenu', e => { if (e.target.closest(sel)) e.preventDefault(); });
}

/** 日期写成人话（不给用户看乱码文件名） */
export function dayLabel(at) {
    const d = new Date(at), now = new Date();
    const same = (a, b) => a.toDateString() === b.toDateString();
    if (same(d, now)) return '今天';
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (same(d, y)) return '昨天';
    return d.getFullYear() === now.getFullYear() ? `${d.getMonth() + 1} 月 ${d.getDate()} 日` : `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}
export const fmtSize = n => n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';

/** 存文件：APP 里写到缓存再弹系统分享（能存到文件、发给别人），浏览器里直接下载 */
export async function saveFile(name, blob) {
    const cap = window.Capacitor;
    if (cap?.isNativePlatform?.()) {
        const fs = cap.Plugins.Filesystem, share = cap.Plugins.Share;
        const b64 = (await db.blobToDataUrl(blob)).split(',')[1];
        const r = await fs.writeFile({ path: name, data: b64, directory: 'CACHE' });
        await share.share({ title: name, url: r.uri, dialogTitle: '保存到' });
        return;
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
/** 图片存到相册：APP 里用系统相册插件，浏览器里下载 */
export async function saveToAlbum(dataUrl, name, { quiet = false } = {}) {
    dataUrl=await exportImage(dataUrl);
    const cap = window.Capacitor;
    const media = cap?.Plugins?.Media;
    if (cap?.isNativePlatform?.() && media?.savePhoto && !saveToAlbum.broken) {
        try {
            let album;
            try { const r = await media.getAlbums(); album = r.albums?.find(a => a.name === '智库'); if (!album) { await media.createAlbum({ name: '智库' }); album = (await media.getAlbums()).albums?.find(a => a.name === '智库'); } } catch { /* 没有相册也能存 */ }
            await media.savePhoto({ path: dataUrl, albumIdentifier: album?.identifier, fileName: name.replace(/\.png$/, '') });
            return 'album';
        } catch (e) {
            // 相册权限没给（0.2.7 及以前的 APK 清单里少写了权限，或者被拒了）：改用系统分享面板，不再一直报英文
            console.warn('[智库] 存相册失败', e);
            saveToAlbum.broken = true;
        }
    }
    if (quiet && cap?.isNativePlatform?.()) throw new Error('APP 没拿到相册权限，存不进相册');
    const blob = await (await fetch(dataUrl)).blob();
    await saveFile(name, blob);
    return 'share';
}
export { M, db };
