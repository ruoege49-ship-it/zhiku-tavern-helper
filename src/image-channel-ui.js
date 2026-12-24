function imageChannelHtml(scope) {
    const studio = scope === 'studio';
    const selected = studio ? N.settings().studioBackend || 'nai' : N.chatBackend();
    const choices = [['nai',studio?'当前接口':'NovelAI'],['comfy','ComfyUI'],['baibai','柏宝绘']];
    const note = selected === 'baibai' ? N.baiBaiHint() : selected === 'comfy' ? '使用智库 Comfy 页的工作流。' : '';
    return `<div data-channel-group="${scope}"><div class="pc-label">${studio?'单张生图渠道':'聊天插图渠道'}</div>
      <div class="pc-seg three" role="group" aria-label="${studio?'单张生图渠道':'聊天插图渠道'}">${choices.map(([key,name])=>`<button type="button" class="${key===selected?'on':''}" aria-pressed="${key===selected}" data-act="image-channel" data-scope="${scope}" data-v="${key}">${name}</button>`).join('')}</div>
      ${note?`<div class="pc-hint" role="status">${esc(note)}</div>` :''}</div>`;
}
