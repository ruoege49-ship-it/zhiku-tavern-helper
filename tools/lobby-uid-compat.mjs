import assert from 'node:assert/strict';
// 0.9.31：共享的身份以前只存在这台设备的浏览器（localStorage piaoce_uid），
// 手机和电脑是两个人：电脑上分享的，手机上改不了、删不了，「我分享的」也看不到；清浏览器数据就永远丢了。
// 现在身份存进画师库（酒馆服务器上，导出备份也带着），同一个酒馆的设备都是同一个人；
// 这台设备以前的旧身份记下来，服务器支持时把旧身份的分享并过来。
export function applyLobbyUidCompatibility(s) {
    const patch = (a, b) => { assert.equal(s.split(a).length, 2, 'anchor: ' + a.slice(0, 90)); s = s.replace(a, () => b); };
    patch(`function userId() {
    let id = localStorage.getItem('piaoce_uid');
    if (!id) {
        id = (crypto.randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).slice(2))).replace(/[^\\w-]/g, '');
        localStorage.setItem('piaoce_uid', id);
    }
    return id;
}`, `function userId() {
    const lb = getData().lobby;
    let local = ''; try { local = localStorage.getItem('piaoce_uid') || ''; } catch { /* 存不了就只用画师库里的 */ }
    if (lb.uid) {
        if (local && local !== lb.uid) {
            lb.oldUids = [...new Set([...(lb.oldUids || []), local])].slice(-10);
            __mod_store.commit();
            try { localStorage.setItem('piaoce_uid', lb.uid); } catch {}
        }
        return lb.uid;
    }
    if (!local) {
        local = (crypto.randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).slice(2))).replace(/[^\\w-]/g, '');
        try { localStorage.setItem('piaoce_uid', local); } catch {}
    }
    lb.uid = local; __mod_store.commit();
    return local;
}
let mergeTried = false;
/** 把这台设备旧身份的分享并到现在的身份上（服务器 0.9.31 起支持；旧服务器就留着下次再试） */
async function mergeOldUids() {
    const lb = getData().lobby, old = (lb.oldUids || []).filter(x => x && x !== lb.uid);
    if (mergeTried || !old.length) return;
    mergeTried = true;
    try {
        const r = await fetch(serverBase() + '/lobby/merge-uid', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Piaoce-Uid': userId(), ...(lb.invite ? { 'X-Invite': lb.invite } : {}) }, body: JSON.stringify({ old }) });
        if (!r.ok) return;
        const j = await r.json().catch(() => ({}));
        lb.oldUids = []; __mod_store.commit();
        if (j.moved) toastr.success(\`这台设备以前分享的 \${j.moved} 条已经并到一起，在哪台设备都能改、能删\`, '共享', { timeOut: 6000 });
    } catch { /* 连不上下次再试 */ }
}`);
    patch(`async function call(path, { method = 'GET', body } = {}) {
    const base = serverBase();`, `async function call(path, { method = 'GET', body } = {}) {
    if (path !== '/lobby/merge-uid') void mergeOldUids();
    const base = serverBase();`);
    return s;
}
