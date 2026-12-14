// 网络请求：在 APP 里走原生 HTTP（CapacitorHttp，没有跨域问题），在浏览器里调试时退回 fetch
const native = () => (window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.CapacitorHttp : null);

const b64ToBytes = b64 => { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };

/** 统一的返回：{ ok, status, headers:{get}, text(), json(), bytes() } */
function wrap(status, headers, bytesOrText) {
    const h = Object.fromEntries(Object.entries(headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    const bytes = async () => (typeof bytesOrText === 'string' ? new TextEncoder().encode(bytesOrText) : bytesOrText);
    const text = async () => (typeof bytesOrText === 'string' ? bytesOrText : new TextDecoder().decode(bytesOrText));
    return { ok: status >= 200 && status < 300, status, headers: { get: k => h[String(k).toLowerCase()] ?? null }, bytes, text, json: async () => JSON.parse(await text()) };
}

/**
 * request(url, { method, headers, body, binary, signal, timeout })
 * body 传字符串（JSON 已经 stringify 过的）；binary=true 时按字节读回来（NovelAI 出图）
 */
/** 日志钩子：每次请求结束都告诉日志（不带 key） */
export const httpHooks = { onDone: null };
export async function request(url, opts = {}) {
    const t0 = Date.now();
    try {
        const r = await request0(url, opts);
        if (httpHooks.onDone) { let errText = ''; if (!r.ok) { try { errText = (await r.text()).slice(0, 300); } catch { } } try { httpHooks.onDone({ url, method: opts.method || 'GET', body: opts.body, status: r.status, ms: Date.now() - t0, errText }); } catch { } }
        return r;
    } catch (e) {
        try { httpHooks.onDone?.({ url, method: opts.method || 'GET', body: opts.body, status: 0, ms: Date.now() - t0, error: String(e?.message || e), aborted: e?.name === 'AbortError' }); } catch { }
        throw e;
    }
}
async function request0(url, { method = 'GET', headers = {}, body, binary = false, signal, timeout = 180000 } = {}) {
    if (window.ZK_DEMO?.fake) { const r = await window.ZK_DEMO.fake(url, { method, body, binary }); if (r) return wrap(r.status, r.headers || {}, r.body); }
    const cap = native();
    if (cap) {
        if (signal?.aborted) throw Object.assign(new Error('已停止'), { name: 'AbortError' });
        let data;
        if (body != null) { try { data = JSON.parse(body); } catch { data = body; } }
        const job = cap.request({ url, method, headers, data, responseType: binary ? 'arraybuffer' : 'text', connectTimeout: 30000, readTimeout: timeout });
        const r = await (signal ? Promise.race([job, new Promise((_, bad) => signal.addEventListener('abort', () => bad(Object.assign(new Error('已停止'), { name: 'AbortError' })), { once: true }))]) : job);
        let payload = r.data;
        if (binary) payload = typeof payload === 'string' ? b64ToBytes(payload) : new Uint8Array(0);
        else if (payload != null && typeof payload !== 'string') payload = JSON.stringify(payload);
        return wrap(r.status, r.headers, payload ?? '');
    }
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    signal?.addEventListener('abort', () => ctl.abort(), { once: true });
    try {
        const r = await fetch(url, { method, headers, body, signal: ctl.signal });
        const payload = binary ? new Uint8Array(await r.arrayBuffer()) : await r.text();
        return wrap(r.status, Object.fromEntries(r.headers.entries()), payload);
    } finally { clearTimeout(timer); }
}
