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
    // 0.9.31：不认字段名，凡是酒馆图片路径（user/images/…，带不带 / 都算）或 idb: 本地图都收：例图 path、衣服 image、角色 image、Vibe thumb、历史 url…
    const out = new Map();
    const walk = o => {
        if (typeof o === 'string') { if (/^\\/?user\\/images\\/[^\\s"'<>]+$/.test(o) || /^idb:[\\w-]+$/.test(o)) out.set(o, 1); return; }
        if (!o || typeof o !== 'object') return;
        for (const v of Array.isArray(o) ? o : Object.values(o)) walk(v);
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
/** 0.9.31：这台设备浏览器里的全部图（聊天插图、漫画、历史…），按原来的编号读写，聊天里的地址不用改 */
const pcIdbAll = (mode, fn) => pcLocal.transaction(mode, fn);
const pcVolumeLimit = 192 * 1024 * 1024;
async function pcRestoreLocal(zip, locals) {
    let added = 0, kept = 0, failed = 0;
    for (const im of locals) {
        try {
            if (!/^idb:[a-z0-9_-]+$/i.test(im.id) || !/^image[/]/i.test(im.type || 'image/png')) throw Error('图片记录格式不对');
            if (await pcIdbAll('readonly', st => st.count(im.id))) { kept++; continue; }
            const bytes = await zip.get(im.file)?.();
            if (!bytes?.length || (im.size != null && bytes.length !== im.size)) throw Error('图片缺失或不完整');
            await pcIdbAll('readwrite', st => st.add(new Blob([bytes], { type: im.type || 'image/png' }), im.id));
            added++;
        } catch (e) {
            failed++;
            console.warn('[智库] 放回本机图失败', im.id, e);
            if (e?.name === 'QuotaExceededError') throw Error('浏览器存储空间不足，已恢复 ' + added + ' 张。腾出空间后重新导入，已有图会跳过。');
        }
    }
    if (failed) throw Error('本机图新增 ' + added + ' 张，跳过已有 ' + kept + ' 张，失败 ' + failed + ' 张。请保留原备份。');
    return {added, kept};
}
let pcBackupBusy = false;
async function exportData(mode = 'full') {
    const lite = mode === 'lite';
    if (pcBackupBusy) return;
    pcBackupBusy = true;
    try {
        try { await pcHist.load(); } catch { /* 历史读不到就只备份画师库 */ }
        const d = getData(), history = [...(pcHist.all?.() || [])], nai = { ...(__mod_nai.settings() || {}) };
        const enc = new TextEncoder(), files = [], images = [], local = [];
        const ids = lite ? [] : await pcIdbAll('readonly', st => st.getAllKeys());
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        let volume = 0, size = 0, packed = 0;
        let folder = null;
        const writePart = async (archive,label) => {
            if (!folder) return saveBlob(archive,label);
            const handle = await folder.getFileHandle(label,{create:true});
            const out = await handle.createWritable();
            try { await out.write(archive); await out.close(); }
            catch (e) { await out.abort().catch(()=>{}); throw e; }
            if ((await handle.getFile()).size !== archive.size) throw Error('图片包写入不完整：' + label);
        };
        const flush = async () => {
            if (!local.length) return;
            const part = volume + 1;
            const label = '智库本机图_' + stamp + '_' + String(part).padStart(3,'0') + '.zip';
            const manifest = enc.encode(JSON.stringify({app:'piaoce',kind:'local-volume',stamp,part,local}));
            const archive = makeZip([{name:'data.json',data:manifest}, ...files]);
            if (!volume && typeof P.showDirectoryPicker === 'function' && await confirmBox('本机图库较大，建议选一个空文件夹，自动保存所有分包和主备份。请勿公开分享主备份。',{ok:'选择文件夹',cancel:'逐包下载'})) {
                try { folder = await P.showDirectoryPicker({mode:'readwrite'}); }
                catch (e) { if (e.name === 'AbortError') throw Error('已取消选择。未导出备份。'); toastr.warning('无法直接写入文件夹，改为逐包下载','备份'); }
            }
            if (!folder && !await confirmBox('本机图库较大。第 ' + part + ' 包含 ' + local.length + ' 张，约 ' + Math.ceil(size/1048576) + ' MB。已读取 ' + (packed+local.length) + '/' + ids.length + ' 张。请保存每个图片包和最后的主备份。', {ok:'下载第 '+part+' 包',cancel:'停止打包'})) throw Error('已停止，未生成主备份。请保留原浏览器数据。');
            await writePart(archive,label);
            volume = part; packed += local.length; size = 0; files.length = local.length = 0;
        };
        const refs = lite ? [] : [...pcImageRefs({ d, history })].filter(([r]) => !r.startsWith('idb:'));
        let failed = 0;
        if (lite) toastr.info('正在简单打包：只要数据，不带图', '导出', { timeOut: 1500 });
        else toastr.info(\`正在打包：画师库、\${history.length} 条生图历史、设置、这台设备上的 \${ids.length} 张图和 \${refs.length} 张例图…\`, '导出', { timeOut: 3000 });
        for (const [i, id] of ids.entries()) {
            const blob = await pcIdbAll('readonly', st => st.get(id));
            if (!blob?.size) throw Error('本机图片读取失败：' + id + '。请保留原浏览器数据，重新打包。');
            if (blob.size > pcVolumeLimit) throw Error('单张图片超过分包上限：' + id);
            if (size + blob.size > pcVolumeLimit || local.length >= 10000) await flush();
            const bytes = new Uint8Array(await blob.arrayBuffer());
            const ext = /jpe?g/.test(blob.type) ? 'jpg' : /webp/.test(blob.type) ? 'webp' : 'png';
            const file = 'local/' + String(id).replace(/[^a-z0-9_-]/gi, '_') + '.' + ext;
            files.push({ name:file, data:bytes });
            local.push({id,file,type:blob.type || 'image/png',size:bytes.length});
            size += bytes.length;
            if (i && i % 100 === 0) toastr.info(\`本机图已打包 \${i}/\${ids.length}\`, '导出', { timeOut: 1500 });
        }
        if (volume) await flush();
        for (const [i, [ref]] of refs.entries()) {
            try {
                const bytes = await pcRefBytes(ref);
                const ext = (/\\.(png|jpe?g|webp)$/i.exec(ref)?.[1] || (bytes[0] === 0xff ? 'jpg' : bytes[0] === 0x52 ? 'webp' : 'png')).toLowerCase();
                const file = \`images/\${String(i + 1).padStart(4, '0')}.\${ext}\`;
                files.push({ name: file, data: bytes }); images.push({ ref, file });
            } catch (e) { failed++; console.warn('[智库] 备份例图失败', ref, e); }
            if (i && i % 50 === 0) toastr.info(\`已打包 \${i}/\${refs.length} 张\`, '导出', { timeOut: 1500 });
        }
        files.unshift({ name: 'data.json', data: enc.encode(JSON.stringify({ app: 'piaoce', kind: lite ? 'backup-lite' : 'backup', version: globalThis.__PC_VERSION || '', exportedAt: new Date().toISOString(), stamp, volume, localCount:ids.length, images, local, data: d, history, nai })) });
        const label = volume ? '主备份_另有' + volume + '个本机图包' : lite ? '简单备份' : '全部备份';
        if (volume && !folder && !await confirmBox('已请求下载 ' + volume + ' 个本机图包，共 ' + packed + ' 张。请核对下载列表，主备份不重复包含这些图片。',{ok:'保存主备份'})) throw Error('未保存主备份');
        await writePart(makeZip(files), '智库' + label + '_' + stamp + '.zip');
        if (!lite) toastr.info((folder ? '已写入文件夹，图片包 ' + volume + ' 个，本机图 ' : '已请求下载，本机图 ') + ids.length + ' 张，例图 ' + images.length + ' 张。请核对下载文件后再换设备。','导出');
        if (failed) toastr.warning(\`有 \${failed} 张图读不到，没打进去\`, '导出', { timeOut: 7000 });
    } catch (e) { toastr.error(e.message || String(e), '导出失败'); }
    finally { pcBackupBusy = false; }
}
/** 0.9.31：读 zip（存储 / deflate 都认） */
async function pcUnzip(u8) {
    const table = new Uint32Array(256);
    for (let i=0;i<256;i++) { let c=i; for (let j=0;j<8;j++) c=c&1?0xedb88320^(c>>>1):c>>>1; table[i]=c; }
    const file = u8 instanceof Uint8Array ? new Blob([u8]) : u8;
    const read = async (offset,length) => {
        if (offset < 0 || offset+length > file.size) throw Error('备份不完整，请重新传输原 ZIP');
        return new Uint8Array(await file.slice(offset,offset+length).arrayBuffer());
    };
    const tail = Math.min(file.size,65557);
    const end = new DataView((await read(file.size-tail,tail)).buffer);
    let eocd = -1;
    for (let i=tail-22;i>=0;i--) {
        if (end.getUint32(i,true)===0x06054b50 && i+22+end.getUint16(i+20,true)===tail) { eocd=i; break; }
    }
    if (eocd<0) throw Error('找不到 ZIP 目录，请确认已下载完整');
    const wide=(dv,at)=>{
        const n=Number(dv.getBigUint64(at,true));
        if (!Number.isSafeInteger(n)) throw Error('ZIP 文件位置超出可读范围');
        return n;
    };
    const eocdAt=file.size-tail+eocd, stride=4294967296;
    let count=end.getUint16(eocd+10,true), offset=end.getUint32(eocd+16,true), length=end.getUint32(eocd+12,true);
    let dirEnd=eocdAt, wrapped=false;
    if(end.getUint16(eocd+4,true)||end.getUint16(eocd+6,true)) throw Error('请先合并跨盘压缩包');
    const locator=eocdAt>=20 ? new DataView((await read(eocdAt-20,20)).buffer) : null;
    if (locator?.getUint32(0,true)===0x07064b50) {
        dirEnd=wide(locator,8);
        const z=new DataView((await read(dirEnd,56)).buffer);
        if (z.getUint32(0,true)!==0x06064b50 || dirEnd+12+wide(z,4)!==eocdAt-20 || z.getUint32(16,true) || z.getUint32(20,true) || wide(z,24)!==wide(z,32)) throw Error('ZIP64 目录异常');
        count=wide(z,32);length=wide(z,40);offset=wide(z,48);
    } else if (file.size>=stride || count===65535) {
        // Old makeZip wrote low 32 bits only. Its stored entries were contiguous and in directory order.
        const actual=eocdAt-length;
        if (actual%stride!==offset) throw Error('旧备份的目录位置不匹配');
        wrapped=true;offset=actual;
    }
    if(length>64*1024*1024 || offset+length!==dirEnd) throw Error('ZIP 目录异常或过大');
    const out=new Map(),directory=await read(offset,length), dv=new DataView(directory.buffer);
    let p=0, next=0, seen=0;
    while(p<length){
        if (p+46>length || dv.getUint32(p,true)!==0x02014b50) throw Error('备份目录不完整');
        const crc=dv.getUint32(p+16,true), method=dv.getUint16(p+10,true);
        let size=dv.getUint32(p+24,true), csize=dv.getUint32(p+20,true), local=dv.getUint32(p+42,true);
        const nameLen=dv.getUint16(p+28,true), extraLen=dv.getUint16(p+30,true), commentLen=dv.getUint16(p+32,true);
        const ext=p+46+nameLen, name=new TextDecoder().decode(directory.subarray(p+46,ext));
        if (dv.getUint16(p+8,true)&1) throw Error('请先解除 ZIP 密码');
        if (!wrapped && [size,csize,local].includes(0xffffffff)) {
            let q=ext;
            while(q+4<=ext+extraLen && dv.getUint16(q,true)!==1) q+=4+dv.getUint16(q+2,true);
            if(q+4>ext+extraLen) throw Error('缺少 ZIP64 文件位置');
            const stop=q+4+dv.getUint16(q+2,true);q+=4;
            const take=()=>{if(q+8>stop || stop>ext+extraLen)throw Error('ZIP64 扩展不完整');q+=8;return wide(dv,q-8);};
            if(size===0xffffffff)size=take();
            if(csize===0xffffffff)csize=take();
            if(local===0xffffffff)local=take();
        }
        if(wrapped){
            if(method!==0 || size!==csize || local!==next%stride) throw Error('旧版大包文件位置异常：'+name);
            local=next;next+=30+nameLen+csize;
        }
        p=ext+extraLen+commentLen;seen++;
        if(p>length || out.has(name))throw Error('目录重复或损坏：'+name);
        out.set(name, async () => {
            const header=new DataView((await read(local,30)).buffer);
            if (header.getUint32(0,true)!==0x04034b50 || header.getUint16(8,true)!==method || header.getUint16(26,true)!==nameLen || new TextDecoder().decode(await read(local+30,nameLen))!==name) throw Error('文件头损坏：'+name);
            const st=local+30+nameLen+header.getUint16(28,true);
            if(st+csize>offset) throw Error('文件不完整：'+name);
            const data=await read(st,csize);
            if (method !== 0 && method !== 8) throw Error('不认识的压缩方式 ' + method);
            const bytes = method === 0 ? data : new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
            let check=0xffffffff;
            for (let i=0;i<bytes.length;i++) check=table[(check^bytes[i])&255]^(check>>>8);
            if (size !== bytes.length || ((check^0xffffffff)>>>0) !== crc) throw Error('备份内容损坏：'+name);
            return bytes;
        });
    }
    if(wrapped ? next!==offset || seen%65536!==count : seen!==count)throw Error("ZIP 目录数量不一致");
    return out;
}
/** 0.9.31：导入备份 zip：图放回去（原图还在就不重复上传），地址换成新的，再替换画师库 */
async function pcImportBackup(file) {
    const zip = await pcUnzip(file);
    if (!zip.has('data.json') && zip.has('智库画师串包.json')) throw Error('这是批量生图包，请解压后用「导入画师串包」选择智库画师串包.json');
    if (!zip.has('data.json')) throw new Error('这不是智库的备份包（里面没有 data.json）');
    const json = JSON.parse(new TextDecoder().decode(await zip.get('data.json')()));
    if (json.app === 'piaoce' && json.kind === 'local-volume') {
        if (!Array.isArray(json.local) || !json.local.length) throw Error('图片包清单为空');
        if (!await confirmBox('第 ' + json.part + ' 个本机图包，共 ' + json.local.length + ' 张。只补回缺图，保留已有图片和设置。',{ok:'恢复本机图'})) return false;
        const result = await pcRestoreLocal(zip,json.local);
        toastr.success('第 ' + json.part + ' 包新增 ' + result.added + ' 张，已有 ' + result.kept + ' 张。','导入');
        return true;
    }
    if (!json.data || typeof json.data !== 'object') throw Error('备份缺少智库数据');
    if (json.volume && !await confirmBox('主备份另有 ' + json.volume + ' 个图片包，共 ' + json.localCount + ' 张。请在「导入备份」逐个导入图片包。',{ok:'继续导入主备份'})) return false;
    const imgs = [], localById = new Map((json.local || []).map(im=>[im.id,im]));
    for(const im of json.images || []){
        if (!im.ref.startsWith('idb:')) { imgs.push(im); continue; }
        if (!localById.has(im.ref)) {
            const type = /[.]jpe?g$/i.test(im.file) ? 'image/jpeg' : /[.]webp$/i.test(im.file) ? 'image/webp' : 'image/png';
            localById.set(im.ref,{id:im.ref,file:im.file,type});
        }
    }
    const locals = [...localById.values()];
    if (!(await confirmBox(\`用这个备份替换现在的数据？里面有画师库\${json.history ? '、' + json.history.length + ' 条生图历史' : ''}\${json.nai ? '、生图设置' : ''}，共 \${imgs.length + locals.length} 张图。（现在已经存好的图片文件不会被删）\`))) return false;
    const map = new Map(); let failed = 0, kept = 0;
    toastr.info(\`正在放回 \${imgs.length} 张图…\`, '导入', { timeOut: 2000 });
    for (const [i, im] of imgs.entries()) {
        try {
            { const r = await fetch('/' + im.ref.replace(/^\\/+/, ''), { method: 'HEAD' }).catch(() => null); if (r?.ok) { kept++; continue; } }
            const bytes = await zip.get(im.file)?.();
            if (!bytes) throw new Error('包里少了 ' + im.file);
            const ext = /\\.(\\w+)$/.exec(im.file)[1].replace('jpg', 'jpeg');
            let bin = ''; for (let k = 0; k < bytes.length; k += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(k, k + 0x8000));
            const dataUrl = \`data:image/\${ext};base64,\${btoa(bin)}\`;
            { const r = await __mod_store.uploadImage(dataUrl, 'restore_' + Date.now().toString(36) + '_' + i); map.set(im.ref, r); }
        } catch (e) { failed++; console.warn('[智库] 放回例图失败', im, e); }
        if (i && i % 50 === 0) toastr.info(\`已放回 \${i}/\${imgs.length} 张\`, '导入', { timeOut: 1500 });
    }
    const restored = await pcRestoreLocal(zip, locals);
    kept += restored.kept;
    const newRef = v => { const n = map.get(v); return v.startsWith('idb:') ? n.url : v.startsWith('/') ? '/' + String(n.path).replace(/^\\/+/, '') : String(n.path).replace(/^\\/+/, ''); };
    const fix = o => {
        if (!o || typeof o !== 'object') return;
        const ks = Array.isArray(o) ? o.keys() : Object.keys(o);
        for (const k of ks) { const v = o[k]; if (typeof v === 'string') { if (map.has(v)) o[k] = newRef(v); } else fix(v); }
    };
    fix(json.data); fix(json.history);
    await replaceData(json.data);
    let hn = 0;
    if (Array.isArray(json.history) && json.history.length) {
        try { await pcHist.load(); const have = new Set((pcHist.all() || []).map(x => x.id || x.url)); for (const h of [...json.history].reverse()) { if (have.has(h.id || h.url)) continue; await pcHist.add(h); hn++; } }
        catch (e) { console.warn('[智库] 放回生图历史失败', e); }
    }
    if (json.nai && typeof json.nai === 'object') { Object.assign(__mod_nai.settings(), json.nai); __mod_nai.save(); }
    toastr.success(\`导入好了\${hn ? \`，生图历史加回 \${hn} 条\` : ''}\${json.nai ? '，生图设置也换上了' : ''}。\${imgs.length + locals.length - failed} 张图都在\${kept ? \`（\${kept} 张原图本来就在）\` : ''}\${failed ? \`，\${failed} 张没放回去\` : ''}\`, '导入', { timeOut: 6000 });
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
    patch(`<button class="pc-btn" data-act="exportdata">导出</button>`, `<button class="pc-btn" data-act="exportdata" data-mode="full" title="画师库、角色、设置、生图历史，加上例图和这台设备上的聊天插图、漫画、历史图">全部打包</button>
        <button class="pc-btn" data-act="exportdata" data-mode="lite" title="画师库、角色、设置、生图历史，不带图，很小">简单打包</button>`);
    patch(`            case 'exportdata': exportData(); break;`, `            case 'exportdata': exportData(el.dataset.mode); break;`);
    patch(`<label class="pc-btn">导入<input type="file" accept=".zip`, `<label class="pc-btn">导入备份<input type="file" accept=".zip`);
    // 别的设备上的图：告诉人去哪台设备点哪里
    assert(s.includes('这张图存在别的设备 / 浏览器里，这里看不到'));
    s = s.split('这张图存在别的设备 / 浏览器里，这里看不到').join('这张图只存在当初生图的那台设备上。在那台设备的智库设置 → 管理 → 存储与备份 点「全部打包」，到这里点「导入备份」就能看到');
    patch('application/json" data-importdata hidden', 'application/json" data-importdata multiple hidden');
    patch('await pcImportBackup(f); el.value', 'for (const part of Array.from(el.files)) { if (!await pcImportBackup(part)) break; } el.value');
    patch("if (/\\.zip$/i.test(f.name) || f.type.includes('zip'))", "if (/\\.zip$/i.test(f.name) || f.type.includes('zip') || await f.slice(0,2).text() === 'PK')");
    patch("toastr.error('文件不对：' + e.message, '智库');", "toastr.error('导入失败：' + (e.message || String(e)), '智库', {timeOut:12000});");
    patch('        isLocal,\n        async put(dataUrl)', '        isLocal, transaction: run,\n        async put(dataUrl)');
    return s;
}
