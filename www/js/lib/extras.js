// App 私有功能数据。画师库原字段保持酒馆格式。
export const extras = data => {
    const app = data.app ||= {};
    app.blocked ||= {};
    app.trash ||= [];
    app.versions ||= {};
    app.snippets ||= [];
    return app;
};

export const blockKey = (type, id) => `${type}:${id}`;
export const isBlocked = (data, type, id, scope = 'random') => {
    const row = extras(data).blocked[blockKey(type, id)];
    return !!row && row.scopes?.[scope] !== false;
};
export function setBlocked(data, type, id, name, reasons = [], note = '', scopes = {}) {
    extras(data).blocked[blockKey(type, id)] = {
        type, id, name, reasons: [...reasons], note: String(note).slice(0, 200),
        scopes: { random: true, batch: true, share: false, ...scopes }, at: Date.now()
    };
}
export function unblock(data, type, id) { delete extras(data).blocked[blockKey(type, id)]; }

export function putTrash(data, type, id, name, value) {
    const row = { id: `trash-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, type, sourceId: id,
        name, value: structuredClone(value), at: Date.now() };
    extras(data).trash.unshift(row);
    return row;
}
export function restoreTrash(data, rowId) {
    const rows = extras(data).trash, i = rows.findIndex(x => x.id === rowId);
    if (i < 0) return null;
    return rows.splice(i, 1)[0];
}
export function expireTrash(data, days = 7, now = Date.now()) {
    const rows = extras(data).trash, cutoff = now - Math.max(3, Math.min(30, +days || 7)) * 86400000;
    const expired = rows.filter(x => x.at < cutoff);
    data.app.trash = rows.filter(x => x.at >= cutoff);
    return expired;
}

export function recordVersion(data, group, before = null, now = Date.now()) {
    const rows = extras(data).versions[group.id] ||= [];
    const value = structuredClone({ name: group.name, members: group.members, neg: group.neg,
        note: group.note, model: group.model, extra: group.extra });
    if (JSON.stringify(rows.at(-1)?.value) === JSON.stringify(value)) return;
    const label = id => data.artists?.[id]?.tag?.replace(/^artist:/,'') || id;
    let summary='新建';
    if (before) {
        const old=new Map((before.members||[]).map(x=>[x.artistId,Number(x.weight ?? 1)]));
        const next=new Map((value.members||[]).map(x=>[x.artistId,Number(x.weight ?? 1)]));
        const changes=[];
        for(const [id,w] of next) { if(!old.has(id))changes.push(`加 ${label(id)}`);else if(old.get(id)!==w)changes.push(`${label(id)} ${old.get(id)}→${w}`); }
        for(const [id] of old)if(!next.has(id))changes.push(`删 ${label(id)}`);
        if(before.name!==value.name)changes.push('改名');
        if(before.neg!==value.neg)changes.push('改负面');
        summary=changes.slice(0,2).join('，') || '修改备注或参数';
    }
    if (rows.length && now - rows.at(-1).at < 30000) rows[rows.length - 1] = { at: now, summary, value };
    else rows.push({ at: now, summary, value });
    if (rows.length > 30) rows.splice(0, rows.length - 30);
}

export const retryable = error => error?.status === 429 || error?.status >= 500 && error?.status < 600 ||
    error?.retryable === true || !error?.status && error?.name !== 'AbortError';
export async function retryGenerate(fn, { count = 2, onRetry = () => {}, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
    const max = Math.max(0, Math.min(3, Number(count) || 0));
    for (let attempt = 0;; attempt++) {
        try { return await fn(); }
        catch (error) {
            if (attempt >= max || !retryable(error)) throw error;
            const delay = [3000, 8000, 15000][attempt];
            onRetry(attempt + 1, max, error, delay);
            await sleep(delay);
        }
    }
}
