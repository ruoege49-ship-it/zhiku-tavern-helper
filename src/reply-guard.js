// Copyright if love. SPDX-License-Identifier: LicenseRef-NoClaude-Noncommercial-1.0
// SillyTavern also emits CHARACTER_MESSAGE_RENDERED on a failed stream.
function createReplyGuard(context, stream) {
    const handled = new Map();
    let active=true;
    const key=c=>JSON.stringify([c.getCurrentChatId?.()??c.chatId,c.characterId,c.groupId]);
    function privateFloor(m) {
        return m?.name==='私人信息'||m?.extra?.model==='私人信息'||Object.hasOwn(m?.extra??{},'xiaobai_private_messages');
    }
    function claim(id, source) {
        const c=context(), msg=c.chat?.[id];
        if(source==='command'||privateFloor(msg))return;
        if(!active || !msg || msg.is_user || (msg.is_system&&!msg.xb_summary_hidden&&!msg.extra?.xb_summary_hidden))return;
        const text=String(msg.mes??'').trim(), swipe=msg.swipe_id;
        if(!text || /^[.…。\s]+$/.test(text) || /^(?:(?:HTTP(?:\/\d(?:\.\d)?)?|Error|错误|请求失败)\s*[:：]?\s*)?(?:502|503)\b(?:\s*[:：-]?\s*(?:bad gateway|service (?:temporarily )?unavailable))?[.!。]?$/i.test(text) || /^(?:bad gateway|service (?:temporarily )?unavailable)$/i.test(text)) return;
        if (/^(?:<(!doctype html|html|head|body|h1)[^>]*>\s*)+[^\n]{0,180}\b50[23]\b/i.test(text))return;
        if (text.startsWith('{')) {
            try {
                const err=JSON.parse(text);
                if(err?.error && [502,503].includes(Number(err.status??err.error.status??err.error.code)))return;
            } catch {}
        }
        const proc=stream();
        if(proc?.messageId===id && (proc.isStopped||proc.abortController?.signal?.aborted))return;
        const chat=key(c), slot=JSON.stringify([chat,id,swipe]), previous=handled.get(slot);
        if(previous===text)return;
        handled.set(slot,text);
        if(handled.size>64)handled.delete(handled.keys().next().value);
        return (strict=true)=>{
            const now=context();
            return active && !privateFloor(msg) && key(now)===chat && now.chat?.[id]===msg && msg.swipe_id===swipe &&
                (!strict||String(msg.mes??'').trim()===text) &&
                !(proc?.messageId===id && (proc.isStopped||proc.abortController?.signal?.aborted));
        };
    }
    return {claim,stop(){active=false;handled.clear()}};
}
