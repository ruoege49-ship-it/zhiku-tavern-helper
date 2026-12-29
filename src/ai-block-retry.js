// One content-block retry with reduced system requirements. Transport failures never retry here.
const EXPLICIT_LINE = /NSFW|乳头|乳晕|阴毛|阴茎|私处|性行为|体液|裸露|露出的部位|体位|pussy|penis|nipple|\bcum\b|\bsex\b|vaginal|\banal\b|fellatio|cunnilingus|creampie|ahegao|paizuri|handjob|footjob|masturbation|testicles|clitoris|areolae|\bnude\b|naked/i;
const softenSystem = sys => String(sys || '').split('\n').filter(l => /^只输出 JSON/.test(l.trim()) || !EXPLICIT_LINE.test(l)).join('\n');
// Only inspect status fields or a standalone error. Ordinary prose and captions can quote these codes.
function blockedResponse(json) {
    const codes = [json?.promptFeedback?.blockReason, json?.error?.code];
    if (Array.isArray(json?.candidates)) for (const c of json.candidates) codes.push(c?.finishReason);
    if (Array.isArray(json?.choices)) for (const c of json.choices) codes.push(c?.finish_reason);
    for (const code of codes) {
        if (typeof code === 'string' && /^(?:SAFETY|PROHIBITED_CONTENT|BLOCKLIST|IMAGE_SAFETY|content_filter)$/i.test(code)) return code;
    }
    const err = json?.error;
    const detail = typeof err === 'string' ? err : [err?.code, err?.message].filter(Boolean).join(' ');
    return detail.match(/\b(?:PROHIBITED_CONTENT|IMAGE_SAFETY|BLOCKLIST|content_filter)\b|内容被拦截?/i)?.[0] || '';
}
function blockedReplyReason(out) {
    const t = String(out || '').trim();
    if (!t) return '';
    if (t.startsWith('{') || t.startsWith('[')) {
        try { return blockedResponse(JSON.parse(t)); } catch { return ''; }
    }
    const labelled = t.match(/^(?:finishReason|blockReason|finish_reason|error)["'\s:]+(SAFETY|BLOCKLIST|IMAGE_SAFETY|PROHIBITED_CONTENT|content_filter)["']?$/i);
    return labelled?.[1] || t.match(/^["']?(PROHIBITED_CONTENT|content_filter|IMAGE_SAFETY|内容被拦截?)["']?[。.!]?$/i)?.[1] || '';
}
function blockedError(blockReason) {
    return Object.assign(new Error('模型拦截了这次内容（' + blockReason + '）。请检查模型的内容限制。'), {blockReason});
}
function isBlockedFailure(error) {
    if (error?.name === 'AbortError' || error?.name === 'TypeError' || error?.emptyLength) return false;
    if (error?.status && ![400,403,422].includes(error.status)) return false;
    return !!(error?.blockReason || blockedReplyReason(error?.providerMessage || error?.message || error));
}
async function retryIfBlocked(system, run, opts = {}) {
    const once = async sys => {
        const out = await run(sys);
        const reason = blockedReplyReason(out);
        if (reason) throw blockedError(reason);
        return out;
    };
    try { return await once(system); }
    catch (error) {
        if (!isBlockedFailure(error) || opts.skipBlockedRetry) throw error;
        const soft = softenSystem(system);
        globalThis.__zkLog?.('模型拦截', `${opts.fn || 'AI'}：${String(error.message || error).slice(0,160)}`, soft !== system ? '去掉提示词中的相关要求，重试一次' : '没有可精简的相关要求；模型未提供更具体的拦截原因');
        if (soft === system) throw error;
        toastr.info('模型拦截了这次内容，精简相关提示要求后重试一次', '智库', {timeOut:3500});
        try { return await once(soft); }
        catch (next) {
            if (isBlockedFailure(next)) globalThis.__zkLog?.('模型拦截', `${opts.fn || 'AI'}：精简提示要求后仍被拦截，具体原因未确定`);
            throw next;
        }
    }
}
