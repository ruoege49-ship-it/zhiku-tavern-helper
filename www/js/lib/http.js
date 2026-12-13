// 网络请求：在 APP 里走原生 HTTP（CapacitorHttp，没有跨域问题），在浏览器里调试时退回 fetch
import { addLog } from './log.js';
const native = () => (window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.CapacitorHttp : null);

const b64ToBytes = b64 => { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };

/** 统一的返回：{ ok, status, headers:{get}, text(), json(), bytes() } */
function wrap(status, headers, bytesOrText) {
    const h = Object.fromEntries(Object.entries(headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    const bytes = async () => (typeof bytesOrText === 'string' ? new TextEncoder().encode(bytesOrText) : bytesOrText);
    const text = async () => (typeof bytesOrText === 'string' ? bytesOrText : new TextDecoder().decode(bytesOrText));
    return { ok: status >= 200 && status < 300, status, headers: { get: k => h[String(k).toLowerCase()] ?? null }, bytes, text, json: async () => JSON.parse(await text()) };
}
function record(url, status, body, error = false) {
    const service = /novelai/i.test(url) ? 'NovelAI' : /\/lobby\//i.test(url) ? '共享' : 'AI';
    const kind = service === 'NovelAI' ? '出图' : service === '共享' ? '共享' : 'AI';
    let model = '';
    try { model = JSON.parse(body)?.model || ''; } catch {}
    addLog(kind, error || status >= 400 ? `${service} 请求失败` : `${service} 请求完成`, { service, model, status, reason: error ? '网络连接失败' : status >= 400 ? `HTTP ${status}` : '' }, error || status >= 400);
}

/**
 * request(url, { method, headers, body, binary, signal, timeout })
 * body 传字符串（JSON 已经 stringify 过的）；binary=true 时按字节读回来（NovelAI 出图）
 */
export async function request(url, { method = 'GET', headers = {}, body, binary = false, signal, timeout = 180000 } = {}) {
    const cap = native();
    if (cap) {
        if (signal?.aborted) throw Object.assign(new Error('已停止'), { name: 'AbortError' });
        let data;
        if (body != null) { try { data = JSON.parse(body); } catch { data = body; } }
        const job = cap.request({ url, method, headers, data, responseType: binary ? 'arraybuffer' : 'text', connectTimeout: 30000, readTimeout: timeout });
        let r;
        try { r = await (signal ? Promise.race([job, new Promise((_, bad) => signal.addEventListener('abort', () => bad(Object.assign(new Error('已停止'), { name: 'AbortError' })), { once: true }))]) : job); }
        catch (e) { if (e?.name !== 'AbortError') record(url, 0, body, true); throw e; }
        let payload = r.data;
        if (binary) payload = typeof payload === 'string' ? b64ToBytes(payload) : new Uint8Array(0);
        else if (payload != null && typeof payload !== 'string') payload = JSON.stringify(payload);
        record(url, r.status, body);
        return wrap(r.status, r.headers, payload ?? '');
    }
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    signal?.addEventListener('abort', () => ctl.abort(), { once: true });
    try {
        const r = await fetch(url, { method, headers, body, signal: ctl.signal });
        const payload = binary ? new Uint8Array(await r.arrayBuffer()) : await r.text();
        record(url, r.status, body);
        return wrap(r.status, Object.fromEntries(r.headers.entries()), payload);
    } catch (e) { if (e?.name !== 'AbortError') record(url, 0, body, true); throw e;
    } finally { clearTimeout(timer); }
}
