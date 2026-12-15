// 存储：画师库等数据存 IndexedDB（结构和酒馆版 piaoce_data.json 一样）；
// 原图在 APP 里存 Filesystem（App 私有目录），浏览器调试时存 IndexedDB；缩略图单独存一份小图。
// 图片路径写成 app:<id>，和酒馆版的 /user/images/... 区分开。
const DB = 'zhiku-app', VER = 1;
let dbp = null;
function open() {
    return dbp ||= new Promise((ok, bad) => {
        const r = indexedDB.open(DB, VER);
        r.onupgradeneeded = () => {
            const d = r.result;
            for (const s of ['kv', 'img', 'thumb', 'backup']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s);
        };
        r.onsuccess = () => ok(r.result);
        r.onerror = () => bad(r.error);
    });
}
async function tx(store, mode, fn) {
    const d = await open();
    return new Promise((ok, bad) => {
        const t = d.transaction(store, mode), s = t.objectStore(store);
        let out; const req = fn(s);
        if (req) req.onsuccess = () => { out = req.result; };
        t.oncomplete = () => ok(out);
        t.onerror = () => bad(t.error); t.onabort = () => bad(t.error || new Error('存储被中断'));
    });
}
export const kvGet = k => tx('kv', 'readonly', s => s.get(k));
export const kvSet = (k, v) => tx('kv', 'readwrite', s => s.put(v, k));

// ───── 数据（整份） ─────
export async function loadData() { return (await kvGet('data')) || null; }
let saveTimer = null, pending = null, lastSaved = Promise.resolve();
/** 存数据：合并 0.4 秒内的多次修改；flush=true 立刻存 */
export function saveData(data, { flush = false } = {}) {
    pending = data;
    clearTimeout(saveTimer);
    const run = () => { const v = pending; pending = null; if (!v) return lastSaved; v.options ||= {}; v.options.savedAt = Date.now(); lastSaved = lastSaved.then(() => kvSet('data', JSON.parse(JSON.stringify(v)))).catch(e => { console.error('[智库] 存数据失败', e); return false; }); return lastSaved; };
    if (flush) return run();
    saveTimer = setTimeout(run, 400);
    return lastSaved;
}
addEventListener('pagehide', () => { if (pending) saveData(pending, { flush: true }); });
document.addEventListener('visibilitychange', () => { if (document.hidden && pending) saveData(pending, { flush: true }); });

// ───── 自动备份（大改动之前存一份，留最近 12 份） ─────
export async function backup(data, reason) {
    const id = 'b' + Date.now();
    const json = JSON.stringify(data);
    await tx('backup', 'readwrite', s => s.put({ id, at: Date.now(), reason, size: json.length, json }, id));
    const keys = (await tx('backup', 'readonly', s => s.getAllKeys())).sort();
    for (const k of keys.slice(0, Math.max(0, keys.length - 12))) await tx('backup', 'readwrite', s => s.delete(k));
    return id;
}
export async function listBackups() {
    const all = await tx('backup', 'readonly', s => s.getAll());
    return all.map(({ json, ...b }) => b).sort((a, b) => b.at - a.at);
}
export async function readBackup(id) { const b = await tx('backup', 'readonly', s => s.get(id)); return b ? JSON.parse(b.json) : null; }

// ───── 图片 ─────
const FS = () => (window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.Filesystem : null);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const dataUrlToBlob = u => { const [h, b] = String(u).split(','); const m = /data:([^;]+)/.exec(h)?.[1] || 'image/png'; const s = atob(b); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new Blob([a], { type: m }); };
export const blobToDataUrl = b => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => bad(r.error); r.readAsDataURL(b); });
const loadImg = src => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('图片打不开')); i.src = src; });

/** 缩略图：长边 360，JPEG */
async function makeThumb(src, max = 360) {
    const im = await loadImg(src);
    const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    return { blob: await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.84)), w: im.naturalWidth, h: im.naturalHeight };
}
/** 存一张图（dataURL 或 Blob），返回 { path:'app:id', w, h } */
export async function putImage(src) {
    const id = uid();
    const dataUrl = typeof src === 'string' ? src : await blobToDataUrl(src);
    const t = await makeThumb(dataUrl);
    const fs = FS();
    if (fs) await fs.writeFile({ path: `img/${id}.png`, data: dataUrl.split(',')[1], directory: 'DATA', recursive: true });
    else await tx('img', 'readwrite', s => s.put(dataUrlToBlob(dataUrl), id));
    await tx('thumb', 'readwrite', s => s.put({ blob: t.blob, w: t.w, h: t.h }, id));
    urlCache.delete('app:' + id);
    return { path: 'app:' + id, w: t.w, h: t.h };
}
const urlCache = new Map(), thumbCache = new Map();
let tavernBase = '';
/** 酒馆版导进来的图（/user/images/...）：填了酒馆地址就从酒馆拿 */
const unavailable=new Set();
export function historyPath(h){
    return [h.url,h.thumb].find(p=>canResolve(p)&&!unavailable.has(p));
}
export function missing(path){unavailable.add(path);}
export function setTavernBase(u) {unavailable.clear(); tavernBase = String(u || '').trim().replace(/\/+$/, ''); }
const appId = p => (String(p || '').startsWith('app:') ? String(p).slice(4) : null);
/** 原图地址（给 <img> 用） */
export function canResolve(path){
    return typeof path==='string'&&!!path&&(/^(?:app:|https?:|data:image\/|blob:)/i.test(path)||!!tavernBase&&!/^idb:/.test(path));
}
export async function hasOriginal(path){
    const id=appId(path);if(!id)return false;
    const fs=FS();
    if(!fs)return !!(await tx('img','readonly',s=>s.getKey(id)));
    try{return (await fs.stat({path:`img/${id}.png`,directory:'DATA'})).size>0;}catch{return false;}
}
export async function preview(path){
    if(!canResolve(path))return '';
    try{
        const t=await thumbUrl(path);
        if(!t?.url)return '';
        if(!t.w)await loadImg(t.url);
        return t.url;
    }catch{return '';}
}
export async function imageUrl(path) {
    if(!canResolve(path))return '';
    const id = appId(path);
    if (!id) return /^(https?:|data:|blob:)/.test(path) ? path : (tavernBase && path ? tavernBase + '/' + String(path).replace(/^\/+/, '') : '');
    if (urlCache.has(path)) return urlCache.get(path);
    const fs = FS();
    let url = '';
    if (fs) { const r = await fs.getUri({ path: `img/${id}.png`, directory: 'DATA' }); url = window.Capacitor.convertFileSrc(r.uri); }
    else { const b = await tx('img', 'readonly', s => s.get(id)); url = b ? URL.createObjectURL(b) : ''; }
    urlCache.set(path, url);
    return url;
}
/** 缩略图地址和原图尺寸 { url, w, h } */
export async function thumbUrl(path) {
    const id = appId(path);
    if (!id) { const u = await imageUrl(path); return { url: u, w: 0, h: 0 }; }
    if (thumbCache.has(id)) return thumbCache.get(id);
    let t = await tx('thumb', 'readonly', s => s.get(id));
    if (!t) { try { const m = await makeThumb(await imageDataUrl(path)); t = { blob: m.blob, w: m.w, h: m.h }; await tx('thumb', 'readwrite', s => s.put(t, id)); } catch { /* 原图也没了 */ } }
    const out = t ? { url: URL.createObjectURL(t.blob), w: t.w, h: t.h } : { url: await imageUrl(path), w: 0, h: 0 };
    thumbCache.set(id, out);
    return out;
}
/** 原图的 dataURL（垫图、上传用） */
export async function imageDataUrl(path) {
    const id = appId(path);
    if (!id) { const u = await imageUrl(path); if (!u) throw new Error('这张图在酒馆里，没填酒馆地址拿不到'); if (u.startsWith('data:')) return u; const r = await fetch(u); return blobToDataUrl(await r.blob()); }
    const fs = FS();
    if (fs) { const r = await fs.readFile({ path: `img/${id}.png`, directory: 'DATA' }); return 'data:image/png;base64,' + r.data; }
    const b = await tx('img', 'readonly', s => s.get(id));
    if (!b) throw new Error('这张图找不到了');
    return blobToDataUrl(b);
}
export async function deleteImage(path) {
    const id = appId(path); if (!id) return;
    const fs = FS();
    try { if (fs) await fs.deleteFile({ path: `img/${id}.png`, directory: 'DATA' }); else await tx('img', 'readwrite', s => s.delete(id)); } catch { /* 已经没了 */ }
    await tx('thumb', 'readwrite', s => s.delete(id));
    urlCache.delete(path); thumbCache.delete(id);
}
/** 占用空间（估算） */
export async function usage() {
    try { const e = await navigator.storage?.estimate?.(); return e?.usage || 0; } catch { return 0; }
}
/** 清空缩略图（要用时重新生成） */
export async function clearThumbs() { await tx('thumb', 'readwrite', s => s.clear()); thumbCache.clear(); }
