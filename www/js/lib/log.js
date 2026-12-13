import { kvGet, kvSet } from './db.js';

const KEY = 'activity-log';
const MAX_AGE = 7 * 86400000;
let queue = Promise.resolve();
const clean = rows => (Array.isArray(rows) ? rows : []).filter(x => x && x.at >= Date.now() - MAX_AGE).slice(-500);
const safeText = value => {
    const s = String(value);
    if (/prompt|positive|negative|authorization|api[_ -]?key|bearer/i.test(s)) return '请求失败（已隐藏请求内容）';
    return s.replace(/\b(?:pst|sk)-[A-Za-z0-9_-]{8,}\b/g, '[已隐藏 key]').slice(0, 160);
};
export async function listLogs() { return clean(await kvGet(KEY)); }
export function addLog(kind, title, details = {}, error = false) {
    const safe = {};
    for (const key of ['service', 'model', 'status', 'reason', 'retry', 'preset', 'characters']) {
        if (details[key] == null) continue;
        safe[key] = safeText(details[key]);
    }
    queue = queue.then(async () => {
        const rows = clean(await kvGet(KEY));
        rows.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), kind, title: String(title).slice(0, 80), error: !!error, details: safe });
        await kvSet(KEY, clean(rows));
    }).catch(e => console.error('[智库] 日志写入失败', e));
    return queue;
}
export function clearLogs() { queue = queue.then(() => kvSet(KEY, [])); return queue; }
