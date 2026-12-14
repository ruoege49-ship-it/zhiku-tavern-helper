// 日志：每次出图、AI 请求、批量、导入都记一条。只留 7 天或 500 条；不记 key 和完整提示词
import { $, $$, esc, toast, onPage, dayLabel, ask, db } from './ui.js';
import { ico, row } from './kit.js';
import { httpHooks } from './lib/http.js';

let logs = [], timer = null, tabv = 'all', open = null;
const keep = () => { const cut = Date.now() - 7 * 864e5; logs = logs.filter(l => l.at > cut).slice(0, 500); };
const persist = () => { clearTimeout(timer); timer = setTimeout(() => db.kvSet('log', logs).catch(() => {}), 600); };
export function addLog(e) { logs.unshift({ id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), ...e }); keep(); persist(); }
export const errCount = () => logs.filter(l => !l.ok).length;
export const allLogs = () => logs;

function fromHttp({ url, body, status, ms, errText, error, aborted }) {
    let host = ''; try { host = new URL(url).host; } catch { }
    let j = null; try { j = typeof body === 'string' ? JSON.parse(body) : body; } catch { }
    const isNai = /novelai\.net/.test(host) || /generate-image|\/ai\//.test(url);
    if (/user\/subscription|\/models$/.test(url) && status >= 200 && status < 300) return; // 查点数、拉模型列表成功就不记了
    const ok = status >= 200 && status < 300;
    const p = j?.parameters || {};
    const what = isNai ? (/subscription/.test(url) ? '查点数' : /augment/.test(url) ? '扩图 修图' : /encode-vibe/.test(url) ? '氛围编码' : '出图' + (p.width ? ` ${p.width}×${p.height}` : '')) : /chat\/completions/.test(url) ? 'AI ' + (j?.model || '') : 'AI 请求';
    const lines = [`${host}${j?.model ? '  ' + j.model : ''}`];
    if (isNai && p.width) lines.push(`${p.steps || ''} 步  ${p.sampler || ''}  ${p.n_samples || 1} 张`);
    if (!isNai && Array.isArray(j?.messages)) lines.push(`发了 ${j.messages.length} 条  共 ${j.messages.reduce((a, m) => a + String(m.content || '').length, 0).toLocaleString('zh-CN')} 字`);
    lines.push(ok ? `返回 ${status}  用了 ${(ms / 1000).toFixed(1)} 秒` : aborted ? '自己停掉了' : error ? `连不上  ${error}` : `返回 ${status}  ${String(errText || '').replace(/\s+/g, ' ').slice(0, 160)}`);
    addLog({ kind: isNai ? 'nai' : 'ai', title: what + (ok ? '' : aborted ? ' 停了' : ' 失败'), ok: ok || aborted, detail: lines.join('\n') });
}

export async function initLog() {
    try { logs = (await db.kvGet('log')) || []; } catch { logs = []; }
    keep();
    httpHooks.onDone = fromHttp;
    onPage.log = () => { open = null; render(); };
    $('#logTabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; tabv = b.dataset.v; $$('#logTabs button').forEach(x => x.classList.toggle('on', x === b)); render(); };
    $('#logBody').onclick = e => { const b = e.target.closest('[data-l]'); if (!b) return; open = open === b.dataset.l ? null : b.dataset.l; render(); };
    $('#logCopy').onclick = async () => { const txt = shown().map(l => `[${new Date(l.at).toLocaleString('zh-CN')}] ${l.title}\n${l.detail || ''}`).join('\n\n'); try { await copyText(txt); toast('已复制 ' + shown().length + ' 条'); } catch { toast('复制不了'); } };
    $('#logClear').onclick = async () => { if (!(await ask({ title: '清空日志？', ok: '清空', danger: true }))) return; logs = []; persist(); render(); toast('已清空'); };
}
const shown = () => logs.filter(l => tabv === 'all' || (tabv === 'err' ? !l.ok : l.kind === tabv));
const kindIc = l => !l.ok ? 'alert' : l.kind === 'nai' ? 'star' : l.kind === 'ai' ? 'wand' : l.kind === 'batch' ? 'layers' : l.kind === 'data' ? (/^删除/.test(l.title) ? 'trash' : /导出/.test(l.title) ? 'upload' : 'download') : 'log';
function render() {
    const n = errCount(); $('#logTabs [data-v=err]').textContent = n ? '出错 ' + n : '出错';
    const L = shown();
    if (!L.length) { $('#logBody').innerHTML = `<div class="empty"><p>${tabv === 'err' ? '没有出错' : '还没有记录'}</p></div>`; return; }
    let h = '', day = '';
    for (const l of L) {
        const d = dayLabel(l.at); if (d !== day) { if (day) h += '</div>'; h += `<div class="sec"><h2>${d}</h2></div><div class="list">`; day = d; }
        const t = new Date(l.at).toTimeString().slice(0, 5), on = open === l.id;
        h += `<div class="lrow${l.ok ? '' : ' err'}">${row({ ic: kindIc(l), t: esc(l.title), v: t, attrs: ` data-l="${l.id}"`, go: !on })}${on ? `<pre>${esc(l.detail || '')}</pre>` : ''}</div>`;
    }
    $('#logBody').innerHTML = h + '</div>';
}
export async function copyText(t) {
    const c = window.Capacitor?.Plugins?.Clipboard;
    if (c?.write && window.Capacitor.isNativePlatform?.()) return c.write({ string: t });
    return navigator.clipboard.writeText(t);
}
export async function readClip() {
    const c = window.Capacitor?.Plugins?.Clipboard;
    if (c?.read && window.Capacitor.isNativePlatform?.()) { const r = await c.read(); return String(r?.value || ''); }
    return navigator.clipboard?.readText ? navigator.clipboard.readText() : '';
}
