import assert from 'node:assert/strict';

export function applyFullTransferCompatibility(source) {
  let s = source;
  const patch = (before, after) => { assert(s.includes(before), `full transfer anchor: ${before.slice(0, 60)}`); s = s.replace(before, after); };
  patch('<button class="pc-btn" data-act="exportdata">导出</button>', '<button class="pc-btn" data-act="exportdata">导出</button><button class="pc-btn" data-act="exportall">导出全部（含原图）</button><label class="pc-btn">导入全部<input type="file" accept=".zip,application/zip" data-importall hidden></label>');
  patch("case 'exportdata': exportData(); break;", "case 'exportdata': exportData(); break;\n            case 'exportall': void exportAll().catch(e => toastr.error('导出全部失败：' + e.message, '智库')); break;");
  patch("    if (el.matches('[data-importdata]')) {", "    if (el.matches('[data-importall]')) { const file = el.files[0]; el.value = ''; if (file) void importAll(file).catch(e => toastr.error('导入全部失败：' + e.message, '智库')); return; }\n    if (el.matches('[data-importdata]')) {");
  patch('function exportData() {', `async function exportAll() {
    const data = JSON.parse(JSON.stringify(getData()));
    const values = new Set();
    const walk = value => {
        if (typeof value === 'string' && /^(idb:|data:image\\/|\\/?user\\/(?:files|images)\\/)/.test(value)) values.add(value);
        else if (Array.isArray(value)) value.forEach(walk);
        else if (value && typeof value === 'object') Object.values(value).forEach(walk);
    };
    walk(data);
    const files = [], images = [];
    for (const value of values) {
        const url = value.startsWith('idb:') ? await pcLocal.url(value) : value.startsWith('user/') ? '/' + value : value;
        if (!url) throw new Error('原图已丢失：' + value);
        const response = await fetch(url);
        if (!response.ok) throw new Error('原图读取失败：' + value);
        const bytes = new Uint8Array(await response.arrayBuffer());
        const type = response.headers.get('content-type') || (url.match(/\\.(png|jpe?g|webp)/i)?.[1] === 'jpg' ? 'image/jpeg' : 'image/png');
        const ext = /webp/.test(type) ? 'webp' : /jpe?g/.test(type) ? 'jpg' : 'png';
        const name = 'images/' + String(images.length + 1).padStart(5, '0') + '.' + ext;
        images.push({ source: value, file: name, type });
        files.push({ name, data: bytes });
    }
    files.unshift({ name: 'zhiku-full.json', data: new TextEncoder().encode(JSON.stringify({ app: 'zhiku-full', version: 1, exportedAt: new Date().toISOString(), data, images })) });
    saveBlob(makeZip(files), '智库_全部数据_' + new Date().toISOString().slice(0, 10) + '.zip');
    toastr.success('已打包画师库和 ' + images.length + ' 张原图', '智库');
}
function readFullZip(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) throw new Error('ZIP 结尾不存在');
    const count = dv.getUint16(end + 10, true), out = new Map();
    let p = dv.getUint32(end + 16, true);
    for (let i = 0; i < count; i++) {
        if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('ZIP 目录损坏');
        const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true);
        const nameLen = dv.getUint16(p + 28, true), extra = dv.getUint16(p + 30, true), comment = dv.getUint16(p + 32, true), local = dv.getUint32(p + 42, true);
        const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
        p += 46 + nameLen + extra + comment;
        if (method !== 0 || !/^(zhiku-full\\.json|images\\/[0-9]{5}\\.(png|jpg|webp))$/.test(name)) throw new Error('包内文件格式不对：' + name);
        const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
        if (start + size > bytes.length) throw new Error('ZIP 文件不完整');
        out.set(name, bytes.slice(start, start + size));
    }
    return out;
}
async function importAll(file) {
    const archive = readFullZip(new Uint8Array(await file.arrayBuffer()));
    const manifest = JSON.parse(new TextDecoder().decode(archive.get('zhiku-full.json') || new Uint8Array()));
    if (manifest.app !== 'zhiku-full' || manifest.version !== 1 || !manifest.data || !Array.isArray(manifest.images)) throw new Error('不是智库完整数据包');
    if (!(await confirmBox('导入全部会替换当前画师库和图片引用，继续吗？'))) return;
    const mapping = new Map();
    for (const image of manifest.images) {
        const bytes = archive.get(image.file);
        if (!bytes) throw new Error('缺少图片：' + image.file);
        let binary = ''; for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
        const body = { image: btoa(binary), format: image.file.split('.').pop() === 'jpg' ? 'jpeg' : image.file.split('.').pop(), ch_name: 'piaoce', filename: 'import_' + crypto.randomUUID() };
        const response = await fetch('/api/images/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (!response.ok) throw new Error('上传图片失败 HTTP ' + response.status);
        mapping.set(image.source, '/' + String((await response.json()).path).replace(/^\\/+/, ''));
    }
    const rewrite = value => {
        if (typeof value === 'string') return mapping.get(value) || value;
        if (Array.isArray(value)) return value.map(rewrite);
        if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, val]) => [key, rewrite(val)]));
        return value;
    };
    await replaceData(rewrite(manifest.data));
    toastr.success('已导入画师库和 ' + mapping.size + ' 张原图', '智库');
}
function exportData() {`);
  return s;
}
