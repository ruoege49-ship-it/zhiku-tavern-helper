/** Only unwrap final output. Never dispatch a model-requested tool or replay a request. */
function zkToolCompat() {
    return typeof getData === 'function' && getData()?.options?.toolPluginCompat === true;
}
function zkToolText(json) {
    const choice = json.choices?.[0];
    const msg = choice?.message;
    const blocks = Array.isArray(json.content) ? json.content : [];
    const content = msg?.content ?? choice?.text ?? blocks;
    const plain = Array.isArray(content) ? content.map(x => x?.text || '').join('') : String(content);
    if (plain.trim()) return plain;
    const calls = msg?.tool_calls ?? (msg?.function_call ? [{function:msg.function_call}] : blocks.filter(x=>x?.type === 'tool_use'));
    if (!calls.length && !['tool_calls','function_call'].includes(choice?.finish_reason)) return '';
    const call = calls[0]?.function || calls[0];
    if (calls.length !== 1 || call?.name !== 'submit_story_output') {
        throw new Error('模型请求调用工具，未返回正文。请让工具插件先完成调用并返回文本。');
    }
    let args = call.arguments ?? call.input;
    if (typeof args === 'string') {
        try { args = JSON.parse(args); }
        catch { throw new Error('工具输出不是完整的 JSON，请检查插件返回格式。'); }
    }
    for (const key of ['content','text','story','output']) {
        if (typeof args?.[key] === 'string' && args[key].trim()) return args[key];
    }
    throw new Error('工具输出缺少正文，请检查插件返回格式。');
}
