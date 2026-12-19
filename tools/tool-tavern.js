/** Read the raw quiet response before generateRaw discards tool-only turns.
 * Only reuse modules already loaded by a standard Tavern page. Never replay a sent request.
 */
async function zkTavernToolText(ctx, messages, maxTokens) {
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
        const text = host.extractMessageFromData(data, 'openai');
        if (!text?.trim()) return zkToolText(data);
        return host.cleanUpMessage({getMessage:text, isImpersonate:false, isContinue:false,
            displayIncompleteSentences:true, includeUserPromptBias:false, trimNames:false, trimWrongNames:false});
    } finally {
        bus.removeListener(events.CHAT_COMPLETION_SETTINGS_READY, applyLength);
        bus.removeListener(events.GENERATION_STOPPED, stop);
    }
}
