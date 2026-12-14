import assert from 'node:assert/strict';
// 0.9.31：导出改成「完整备份」——画师库 + 例图一起打成 zip，换酒馆、换设备导入后例图还在。
// 以前导出的 .json 只有画师串文字，例图只是路径（user/images/piaoce/… 或 idb:…），拿到别的酒馆就全是空图；
// 同一个酒馆里画师库本来就存在服务器上，所以那个导出等于没用。
// 导入同时认 .zip（新备份）和 .json（旧导出）；zip 里的图按原来的位置放回：原图还在就不重复上传。
export function applyBackupCompatibility(s) {
    const patch = (a, b) => { assert.equal(s.split(a).length, 2, 'anchor: ' + a.slice(0, 90)); s = s.replace(a, () => b); };
    const start = s.indexOf('function exportData() {');
    const end = s.indexOf('\n}\n', start) + 3;
    assert(start > 0 && end > start, 'exportData');
    s = s.slice(0, start) + `/** 0.9.31：数据里所有例图地址（服务器路径 / idb: 本地图），导出时一起打包 */
function pcImageRefs(d) {
    const out = new Map();
    const walk = o => {
        if (!o || typeof o !== 'object') return;
        if (Array.isArray(o)) { o.forEach(walk); return; }
        for (const [k, v] of Object.entries(o)) {
            if (typeof v === 'string') {
                if (k === 'path' && /^\\/?user\\/images\\//.test(v)) out.set(v, 'path');
                else if (k === 'url' && (/^idb:/.test(v) || /^\\/user\\/images\\//.test(v))) out.set(v, 'url');
            } else walk(v);
        }
    };
    walk(d);
    return out;
}
async function pcRefBytes(ref) {
    const u = ref.startsWith('idb:') ? await pcLocal.url(ref) : '/' + ref.replace(/^\\/+/, '');
    if (!u) throw new Error('这台设备上没有这张图');
    const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status);
    return new Uint8Array(await r.arrayBuffer());
}
let pcBackupBusy = false;
async function exportData() {
    if (pcBackupBusy) return;
    pcBackupBusy = true;
    try {
        try { await pcHist.load(); } catch { /* 历史读不到就只备份画师库 */ }
        const d = getData(), history = [...(pcHist.all?.() || [])], nai = { ...(__mod_nai.settings() || {}) };
        const refs = [...pcImageRefs({ d, history })], enc = new TextEncoder(), files = [], images = [];
        let failed = 0;
        toastr.info(\`正在打包：画师库、\${history.length} 条生图历史、设置，共 \${refs.length} 张图…\`, '导出', { timeOut: 2500 });
        for (const [i, [ref, key]] of refs.entries()) {
            try {
                const bytes = await pcRefBytes(ref);
                const ext = (/\\.(png|jpe?g|webp)$/i.exec(ref)?.[1] || (bytes[0] === 0xff ? 'jpg' : bytes[0] === 0x52 ? 'webp' : 'png')).toLowerCase();
                const file = \`images/\${String(i + 1).padStart(4, '0')}.\${ext}\`;
                files.push({ name: file, data: bytes }); images.push({ ref, key, file });
            } catch (e) { failed++; console.warn('[智库] 备份例图失败', ref, e); }
            if (i && i % 50 === 0) toastr.info(\`已打包 \${i}/\${refs.length} 张\`, '导出', { timeOut: 1500 });
        }
        files.unshift({ name: 'data.json', data: enc.encode(JSON.stringify({ app: 'piaoce', kind: 'backup', version: globalThis.__PC_VERSION || '', exportedAt: new Date().toISOString(), images, data: d, history, nai })) });
        saveBlob(makeZip(files), \`智库备份_\${new Date().toISOString().slice(0, 10)}.zip\`);
        if (failed) toastr.warning(\`有 \${failed} 张图读不到，没打进去（多半是存在别的设备的浏览器里）\`, '导出', { timeOut: 7000 });
    } catch (e) { toastr.error(e.message || String(e), '导出失败'); }
    finally { pcBackupBusy = false; }
}
/** 0.9.31：读 zip（存储 / deflate 都认） */
async function pcUnzip(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('压缩包坏了');
    const count = dv.getUint16(eocd + 10, true), out = new Map();
    let p = dv.getUint32(eocd + 16, true);
    for (let n = 0; n < count; n++) {
        if (dv.getUint32(p, true) !== 0x02014b50) break;
        const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
        const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commentLen = dv.getUint16(p + 32, true), local = dv.getUint32(p + 42, true);
        const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nameLen));
        p += 46 + nameLen + extraLen + commentLen;
        out.set(name, async () => {
            const st = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true), data = u8.subarray(st, st + csize);
            if (method === 0) return data;
            if (method === 8) return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
            throw new Error('不认识的压缩方式 ' + method);
        });
    }
    return out;
}
/** 0.9.31：导入备份 zip：图放回去（原图还在就不重复上传），地址换成新的，再替换画师库 */
async function pcImportBackup(file) {
    const zip = await pcUnzip(new Uint8Array(await file.arrayBuffer()));
    if (!zip.has('data.json')) throw new Error('这不是智库的备份包（里面没有 data.json）');
    const json = JSON.parse(new TextDecoder().decode(await zip.get('data.json')()));
    const imgs = json.images || [];
    if (!(await confirmBox(\`用这个备份替换现在的数据？里面有画师库\${json.history ? '、' + json.history.length + ' 条生图历史' : ''}\${json.nai ? '、生图设置' : ''}，共 \${imgs.length} 张图。（现在已经存好的图片文件不会被删）\`))) return false;
    const map = new Map(); let failed = 0, kept = 0;
    toastr.info(\`正在放回 \${imgs.length} 张图…\`, '导入', { timeOut: 2000 });
    for (const [i, im] of imgs.entries()) {
        try {
            if (!im.ref.startsWith('idb:')) { const r = await fetch('/' + im.ref.replace(/^\\/+/, ''), { method: 'HEAD' }).catch(() => null); if (r?.ok) { kept++; continue; } }
            else if (await pcLocal.url(im.ref)) { kept++; continue; }
            const bytes = await zip.get(im.file)?.();
            if (!bytes) throw new Error('包里少了 ' + im.file);
            const ext = /\\.(\\w+)$/.exec(im.file)[1].replace('jpg', 'jpeg');
            let bin = ''; for (let k = 0; k < bytes.length; k += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(k, k + 0x8000));
            const dataUrl = \`data:image/\${ext};base64,\${btoa(bin)}\`;
            if (im.ref.startsWith('idb:')) map.set(im.ref, { url: await pcLocal.put(dataUrl) });
            else { const r = await __mod_store.uploadImage(dataUrl, 'restore_' + Date.now().toString(36) + '_' + i); map.set(im.ref, r); }
        } catch (e) { failed++; console.warn('[智库] 放回例图失败', im, e); }
        if (i && i % 50 === 0) toastr.info(\`已放回 \${i}/\${imgs.length} 张\`, '导入', { timeOut: 1500 });
    }
    const fix = o => {
        if (!o || typeof o !== 'object') return;
        if (Array.isArray(o)) { o.forEach(fix); return; }
        for (const [k, v] of Object.entries(o)) {
            if (typeof v === 'string' && map.has(v) && (k === 'path' || k === 'url')) { const n = map.get(v); if (k === 'path') { if (n.path) o.path = n.path; else { delete o.path; o.url = n.url; } } else o.url = n.url || ('/' + n.path); }
            else fix(v);
        }
    };
    fix(json.data); fix(json.history);
    await replaceData(json.data);
    let hn = 0;
    if (Array.isArray(json.history) && json.history.length) {
        try { await pcHist.load(); const have = new Set((pcHist.all() || []).map(x => x.id || x.url)); for (const h of [...json.history].reverse()) { if (have.has(h.id || h.url)) continue; await pcHist.add(h); hn++; } }
        catch (e) { console.warn('[智库] 放回生图历史失败', e); }
    }
    if (json.nai && typeof json.nai === 'object') { Object.assign(__mod_nai.settings(), json.nai); __mod_nai.save(); }
    toastr.success(\`导入好了\${hn ? \`，生图历史加回 \${hn} 条\` : ''}\${json.nai ? '，生图设置也换上了' : ''}。\${imgs.length - failed} 张图都在\${kept ? \`（\${kept} 张原图本来就在）\` : ''}\${failed ? \`，\${failed} 张没放回去\` : ''}\`, '导入', { timeOut: 6000 });
    return true;
}
` + s.slice(end);
    // 导入：认 zip
    patch(`<label class="pc-btn">导入<input type="file" accept=".json,application/json" data-importdata hidden></label>`,
        `<label class="pc-btn">导入<input type="file" accept=".zip,.json,application/zip,application/json" data-importdata hidden></label>`);
    patch(`            const json = JSON.parse(await f.text());
            if (!(await confirmBox('用这个文件替换现在的画师库？（已经存好的例图文件不会被删）'))) return;`,
        `            if (/\\.zip$/i.test(f.name) || f.type.includes('zip')) { await pcImportBackup(f); el.value = ''; return; }
            const json = JSON.parse(await f.text());
            if (!(await confirmBox('这是旧版导出的 .json，只有画师串文字，例图要原来的酒馆里还有才看得到。用它替换现在的画师库？'))) return;`);
    patch(`<button class="pc-btn" data-act="exportdata">导出</button>`, `<button class="pc-btn" data-act="exportdata">导出全部数据</button>`);
    patch(`<label class="pc-btn">导入<input type="file" accept=".zip`, `<label class="pc-btn">导入备份<input type="file" accept=".zip`);
    return s;
}
