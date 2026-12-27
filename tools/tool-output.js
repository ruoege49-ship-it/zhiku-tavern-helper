/** Only unwrap final output. Never dispatch a model-requested tool or replay a request. */
// null: no TwinTail. Its own off setting must win over a legacy manual opt-in.
function zkTwinTailMode() {
    try {
        const w = zkPageWindow();
        const api = w?.__twintailPlugin__;
        if (!api?.instanceId || typeof api.getSettings !== 'function') return null;
        const hook = w.fetch?.__twintailPlugin_fetch_v1__;
        if (hook?.instanceId === api.instanceId) {
            if (hook.entry?.bypass) return false;
        } else {
            // Another extension may wrap TwinTail's fetch. Check the live installation.
            const status = api.getStatus?.();
            if (!status?.installed || status.instanceId !== api.instanceId) return null;
        }
        const s = api.getSettings();
        if (s?.pluginEnabled !== true || s.externalPluginEnabled !== true) return false;
        if (s.externalPluginPolicyMode === 'custom' && ['on','off'].includes(s.pluginToolTransport)) {
            return s.pluginToolTransport === 'on';
        }
        return s.toolTransport === true;
    } catch { return false; }
}
function zkToolCompat() {
    const twin = zkTwinTailMode();
    if (twin !== null) return twin;
    return typeof getData === 'function' && getData()?.options?.toolPluginCompat === true;
}
// TwinTail 5.5.22 final-text carriers. Input helpers and incomplete parts are not final answers.
const zkFinalTools = new Set(['submit_story_output','transam_content','hulu_content','output_everything_here']);
const zkOtherFields = ['game_content','text','output','body','reply','story','narrative'];
function zkToolText(json) {
    const choice = json.choices?.[0];
    const msg = choice?.message;
    const blocks = Array.isArray(json.content) ? json.content : [];
    const content = msg?.content ?? choice?.text ?? blocks;
    const plain = Array.isArray(content) ? content.filter(x=>!['reasoning','thinking','redacted_thinking'].includes(x?.type)).map(x => x?.text || '').join('') : String(content);
    const calls = msg?.tool_calls?.length ? msg.tool_calls : msg?.function_call ? [{function:msg.function_call}]
        : (Array.isArray(content) ? content : blocks).filter(x=>x?.type === 'tool_use');
    // Some adapters put only a reasoning envelope in content alongside the final call.
    if (plain.trim() && (plain.replace(/<(think|thinking|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi,'').trim())) return plain;
    if (!calls.length && !['tool_calls','function_call'].includes(choice?.finish_reason)) return '';
    const call = calls[0]?.function || calls[0];
    const name = String(call?.name || '').trim().split(/[:/.]/).pop();
    if (calls.length !== 1 || !zkFinalTools.has(name)) {
        throw new Error('模型请求调用工具，未返回正文。请让工具插件先完成调用并返回文本。');
    }
    let args = call.arguments ?? call.input;
    if (typeof args === 'string') {
        try { args = JSON.parse(args); }
        catch { throw new Error('工具输出不是完整的 JSON，请检查插件返回格式。'); }
    }
    const fields = name === 'transam_content' || name === 'hulu_content' ? ['content','response'] : ['response','content'];
    for (const key of [...fields, ...zkOtherFields]) {
        if (typeof args?.[key] === 'string' && args[key].trim()) return args[key];
    }
    throw new Error('工具输出缺少正文，请检查插件返回格式。');
}
