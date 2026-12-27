/** Read the raw quiet response before generateRaw discards tool-only turns.
 * Only reuse modules already loaded by a standard Tavern page. Never replay a sent request.
 */
async function zkTavernToolText(ctx, messages, maxTokens, fn) {
    const bus = ctx.eventSource, events = ctx.eventTypes;
    if (ctx.mainApi !== 'openai' || !bus?.emit || !bus.on || !bus.removeListener ||
        !events?.CHAT_COMPLETION_PROMPT_READY || !events.CHAT_COMPLETION_SETTINGS_READY ||
        !events.GENERATION_STOPPED || typeof DOC === 'undefined') return null;
    const entry = DOC.querySelector?.('script[type="module"][src="script.js"],script[type="module"][src="/script.js"]');
    if (!entry?.src || new URL(entry.src).origin !== DOC.location.origin) return null;
    let host, chat;
    try {
        [host, chat] = await Promise.all([import(entry.src), import(new URL('./scripts/openai.js', entry.src).href)]);
    } catch { return null; }
    if (typeof chat.sendOpenAIRequest !== 'function' || typeof host.createRawPrompt !== 'function' ||
        typeof host.cleanUpMessage !== 'function' || typeof host.extractMessageFromData !== 'function') return null;
    const abort = new AbortController();
    const stop = () => abort.abort();
    const event = { chat: host.createRawPrompt(messages, 'openai', false, false, '', ''), dryRun: false };
    // The host filters the array but retains message identities. Leave parallel generations untouched.
    const applyLength = body => {
        if (!body?.messages?.some(m => event.chat.includes(m))) return;
        if ('max_completion_tokens' in body) body.max_completion_tokens = maxTokens;
        else if ('max_tokens' in body) body.max_tokens = maxTokens;
    };
    bus.on(events.GENERATION_STOPPED, stop);
    try {
        await bus.emit(events.CHAT_COMPLETION_PROMPT_READY, event);
        abort.signal.throwIfAborted();
        bus.on(events.CHAT_COMPLETION_SETTINGS_READY, applyLength);
        const data = await chat.sendOpenAIRequest('quiet', event.chat, abort.signal);
        abort.signal.throwIfAborted();
        if (blockedResponse(data)) throw blockedError();
        // Comic tags are structured input. Host display regexes can remove them.
        if (fn === 'comic') {
            const raw = zkToolText(data).replace(/<(think|thinking|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
            if (/<image\b[^>]*>\s*(?:@(?:page|position)\b|\{[^<]*"format"\s*:\s*"nai5-comic")[\s\S]*?<\/image>/i.test(raw)) return raw;
        }
        const blocks = data.choices?.[0]?.message?.content ?? data.content;
        if (Array.isArray(blocks) && blocks.some(b=>['thinking','reasoning','redacted_thinking','tool_use'].includes(b?.type))) return zkToolText(data);
        const text = host.extractMessageFromData(data, 'openai');
        if (typeof text !== 'string' || !text.replace(/<(think|thinking|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi,'').trim()) return zkToolText(data);
        return host.cleanUpMessage({getMessage:text, isImpersonate:false, isContinue:false,
            displayIncompleteSentences:true, includeUserPromptBias:false, trimNames:false, trimWrongNames:false});
    } finally {
        bus.removeListener(events.CHAT_COMPLETION_SETTINGS_READY, applyLength);
        bus.removeListener(events.GENERATION_STOPPED, stop);
    }
}

// The host text path already emits these events. Independent text and vision
// requests do not. Hand plugins a quiet payload without credentials or URLs.
async function zkSendAI(compat, url, init) {
    if (!compat) return zkFetch(url, init, false);
    const ctx = typeof SillyTavern !== 'undefined' ? SillyTavern.getContext?.() : null;
    const bus = ctx?.eventSource, events = ctx?.eventTypes;
    if (bus?.emit && (events?.CHAT_COMPLETION_PROMPT_READY || events?.CHAT_COMPLETION_SETTINGS_READY)) {
        const body = JSON.parse(init.body);
        const event = { chat: body.messages, dryRun: false, type: 'quiet', source: 'zhiku' };
        if (events.CHAT_COMPLETION_PROMPT_READY) await bus.emit(events.CHAT_COMPLETION_PROMPT_READY, event);
        const payload = { type: 'quiet', messages: event.chat, model: body.model, stream: false,
            chat_completion_source: body.chat_completion_source || 'custom', max_tokens: body.max_tokens };
        if (events.CHAT_COMPLETION_SETTINGS_READY) await bus.emit(events.CHAT_COMPLETION_SETTINGS_READY, payload);
        if (!Array.isArray(payload.messages) || !payload.messages.length) throw new Error('插件处理后提示词为空，已停止发送。');
        body.messages = payload.messages;
        if (Array.isArray(payload.tools) && payload.tools.length) {
            body.tools = payload.tools;
            if (payload.tool_choice != null) body.tool_choice = payload.tool_choice;
            if (typeof payload.parallel_tool_calls === 'boolean') body.parallel_tool_calls = payload.parallel_tool_calls;
        }
        init = { ...init, body: JSON.stringify(body) };
    }
    return zkFetch(url, init, true);
}
