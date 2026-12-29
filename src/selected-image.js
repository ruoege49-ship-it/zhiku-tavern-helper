import { imageStoryText } from './image-characters.js';
import { parseImageMarkers } from './marker-generation.js';

// Match visible text back to original offsets without rewriting the original message.
export function selectionTextMap(text) {
    let normalized='';const starts=[],ends=[];
    const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
    for(let i=0;i<text.length;){
        const start=i;
        if(text[i]==='<'){const m=text.slice(i).match(/^<!--[\s\S]*?-->|^<\/?[a-zA-Z][^>]*>/);if(m){i+=m[0].length;continue;}}
        const entity=text[i]==='&'?text.slice(i).match(/^&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/i):null;
        let value=text[i++];
        if(entity){i=start+entity[0].length;const name=entity[1].toLowerCase();const code=name.startsWith('#x')?parseInt(name.slice(2),16):name.startsWith('#')?Number(name.slice(1)):null;value=code===null?entities[name]:code>=0&&code<=0x10ffff?String.fromCodePoint(code):'�';}
        for(const char of value){if(/[\s*_~`]/.test(char))continue;normalized+=char;for(let k=0;k<char.length;k++){starts.push(start);ends.push(i);}}
    }
    return {normalized,starts,ends};
}

export function locateSelectedText(source,text,{occurrence=0,start='image###',end='###'}={}) {
    let raw=String(source||'');
    for(const token of parseImageMarkers(raw,start,end).reverse())raw=raw.slice(0,token.index)+' '.repeat(token.raw.length)+raw.slice(token.index+token.raw.length);
    raw=raw.replace(/<(think|thinking|analysis|imgthink|details|image|script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,m=>' '.repeat(m.length)).replace(/<!--[\s\S]*?-->/g,m=>' '.repeat(m.length));
    const blocks=[...raw.matchAll(/<content\b[^>]*>([\s\S]*?)<\/content\s*>/gi)];
    if(blocks.length){let masked='',cursor=0;for(const block of blocks){masked+=' '.repeat(block.index-cursor)+block[0];cursor=block.index+block[0].length;}raw=masked+' '.repeat(raw.length-cursor);}
    const mapped=selectionTextMap(raw),needle=selectionTextMap(String(text||'')).normalized;
    if(needle.length<4)return null;
    let at=-1;
    for(let n=0;n<=occurrence;n++){at=mapped.normalized.indexOf(needle,at+1);if(at<0)return null;}
    const from=mapped.starts[at],to=mapped.ends[at+needle.length-1];
    // Finish the selected paragraph, before a closing content boundary or trailing status block.
    const tail=source.slice(to),boundary=tail.match(/\n|<\/(?:p|div|content)\s*>|<(?:details|image)\b/i);
    let insertAt=source.length;
    if(boundary){insertAt=to+boundary.index;if(/^<\/(?:p|div)\b/i.test(boundary[0]))insertAt+=boundary[0].length;}
    return {from,to,insertAt};
}

// Read the complete story while excluding existing generated prompts and status panels.
export function selectedImageStory(source, {start='image###',end='###'}={}) {
    let text=String(source||'');
    for(const token of parseImageMarkers(text,start,end).reverse())text=text.slice(0,token.index)+text.slice(token.index+token.raw.length);
    return imageStoryText(text);
}

export function createSelectedImageController({document:doc,getContext,settings,generate,notify}) {
    const win=doc.defaultView;
    let stopped=false,snapshot=null,anchor=null,busy=false,timer;
    const key=c=>String(c.getCurrentChatId?.()??c.chatId??'')+'|'+String(c.characterId??'')+'|'+String(c.groupId??'');
    const mount=el=>(doc.documentElement||doc.body).appendChild(el);
    const style=doc.createElement('style');style.textContent=`
      .pc-selection-image{position:fixed;z-index:2147480100;display:flex;box-sizing:border-box;max-width:calc(100vw - 16px);border-radius:20px;background:var(--pc-ink,#292929);color:var(--pc-paper,#fff);font:600 15px/1.5 "Microsoft YaHei",sans-serif;box-shadow:0 4px 16px #0002}
      .pc-selection-image[data-choose]{padding:6px;width:min(264px,calc(100vw - 16px));background:#fff;color:#232323}
      .pc-selection-image button{display:flex;align-items:center;justify-content:center;gap:8px;padding:8px 16px;min-height:44px;border:0;border-radius:14px;background:transparent;color:inherit;font:inherit;cursor:pointer;touch-action:manipulation;text-shadow:none}
      .pc-selection-image button[data-aspect]{flex:1;min-width:0;padding:6px 0;flex-direction:column;gap:4px;font-size:14px;font-weight:500}
      .pc-selection-image[hidden],.pc-selection-image[data-choose] button:not([data-aspect]),.pc-selection-image:not([data-choose]) button[data-aspect]{display:none!important}
      .pc-selection-image button:focus-visible{outline:2px solid currentColor;outline-offset:-4px}
      .pc-selection-image button:disabled{cursor:wait}
      .pc-selection-image button:active{background:#8884}
      @media(hover:hover){.pc-selection-image button:hover{background:#8882}}
    `;mount(style);
    const button=doc.createElement('div');button.className='pc-selection-image';
    button.setAttribute('role','group');button.setAttribute('aria-label','选段生图画幅');
    const action=doc.createElement('button');action.type='button';action.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 17l6-6 5 5 3-3 4 4"/><circle cx="16" cy="8" r="1.5"/></svg><span aria-live="polite">生图</span>';
    const label=action.lastElementChild;button.hidden=true;button.appendChild(action);
    for(const [aspect,name,w,h] of [['portrait','竖图',18,26],['landscape','横图',26,18],['square','方图',22,22]]){
        const option=doc.createElement('button');option.type='button';option.dataset.aspect=aspect;
        option.innerHTML='<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><rect x="'+(32-w)/2+'" y="'+(32-h)/2+'" width="'+w+'" height="'+h+'" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>'+name;
        button.appendChild(option);
    }
    mount(button);
    const current=s=>{const c=getContext();return !stopped&&key(c)===s.chatKey&&c.chat?.[s.id]===s.msg&&s.msg.mes===s.source&&s.msg.swipe_id===s.swipe;};
    const element=node=>node?.nodeType===1?node:node?.parentElement;
    const excluded='.pc-marker-slot,.custom-pc-marker-slot,.pc-image-actions,a,button,input,textarea,select,img,video,audio,details,script,style,[contenteditable="true"]';
    function remember(range,text,choose=false){
        const a=element(range.startContainer),b=element(range.endContainer),host=a?.closest('.mes_text');
        if(!host||host!==b?.closest('.mes_text')||a.closest(excluded)||b.closest(excluded)){button.hidden=true;snapshot=null;return false;}
        const floor=host.closest('.mes[mesid]'),id=Number(floor?.getAttribute('mesid')),c=getContext(),msg=c.chat?.[id];
        if(!floor||text.length<4||!Number.isInteger(id)||!msg||msg.is_system){button.hidden=true;snapshot=null;return false;}
        const prefix=range.cloneRange();prefix.selectNodeContents(host);prefix.setEnd(range.startContainer,range.startOffset);
        const before=selectionTextMap(prefix.toString()).normalized,needle=selectionTextMap(text).normalized;
        const occurrence=needle?before.split(needle).length-1:0;
        const source=String(msg.mes||''),cfg=settings(),location=locateSelectedText(source,text,{...cfg,occurrence});
        if(!location||!selectionTextMap(selectedImageStory(source,cfg)).normalized.includes(needle)){button.hidden=true;snapshot=null;return false;}
        snapshot={id,msg,source,swipe:msg.swipe_id,chatKey:key(c),text,occurrence,...location};anchor=range.cloneRange();
        button.toggleAttribute('data-choose',choose);
        label.textContent='生图';button.hidden=false;position();return true;
    }
    function capture(){
        if(stopped||busy)return;
        const selection=win?.getSelection?.();
        if(held&&snapshot&&current(snapshot)&&button.hasAttribute('data-choose'))return;
        if(!selection||selection.isCollapsed||!selection.rangeCount){button.hidden=true;snapshot=null;return;}
        const range=selection.getRangeAt(0);
        // 浏览器会在双击之后再派发 selectionchange，不能把画幅选项换回普通按钮。
        if(snapshot&&anchor&&button.hasAttribute('data-choose')&&current(snapshot)
            &&range.startContainer===anchor.startContainer&&range.startOffset===anchor.startOffset
            &&range.endContainer===anchor.endContainer&&range.endOffset===anchor.endOffset)return;
        remember(range,selection.toString().trim(),true);
    }
    // 滚动、拖选、多指或切换聊天均取消计时。松开手指不会直接出图。
    let press=null,held=null;
    function cancelPress(){ clearTimeout(press?.timer);press=null; }
    function startPress(e){
        cancelPress();held=null;
        const target=element(e.target);
        if(stopped||busy||e.defaultPrevented||!e.isPrimary||e.button!==0||!target||target.closest(excluded))return;
        const host=target.closest('.mes_text')||target.ownerDocument?.defaultView?.frameElement?.closest('.mes_text');
        if(!host)return;
        const chat=key(getContext());
        press={id:e.pointerId,x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
            press=null;
            if(!target.isConnected||key(getContext())!==chat)return;
            clickParagraph({target,detail:2});
            if(snapshot&&button.hasAttribute('data-choose'))held=target;
        },450)};
    }
    function movePress(e){
        if(press&&(press.id!==e.pointerId||Math.hypot(e.clientX-press.x,e.clientY-press.y)>10))cancelPress();
    }
    function contextMenu(e){
        if(held&&e.target===held&&e.pointerType==='touch')e.preventDefault();
    }
    function listenPress(d,remove=false){
        const method=remove?'removeEventListener':'addEventListener';
        for(const [name,fn] of Object.entries({pointerdown:startPress,pointermove:movePress,pointerup:cancelPress,
            pointercancel:cancelPress,scroll:cancelPress,contextmenu:contextMenu}))d[method](name,fn,true);
    }
    listenPress(doc);
    // 双击或长按整段后选择画幅，拖选正文仍用原尺寸。
    let lastTap=null;
    function clickParagraph(event){
        if(stopped||busy||event.defaultPrevented||button.contains(event.target))return;
        const target=element(event.target),host=target?.closest('.mes_text');
        if(!host||target.closest(excluded)){lastTap=null;if(!doc.querySelector('.pc-excerpt-btn')?.contains(target))dismiss();return;}
        if(held===target)return;
        const block=target.closest('p,li,blockquote');
        const paragraph=block||(host.querySelector('p,li,blockquote')?null:host);
        const now=Date.now();
        const twice=!!paragraph&&(event.detail===2||(lastTap&&lastTap.paragraph===paragraph&&now-lastTap.at<400));
        lastTap=twice?null:{paragraph,at:now};
        const selection=win?.getSelection?.();
        if(!twice){if(selection&&!selection.isCollapsed)capture();return;}
        // 电脑上双击会顺手选中一个词，清掉，按整段处理
        selection?.removeAllRanges?.();
        if(!host.contains(paragraph)||paragraph.querySelector(excluded))return;
        const range=doc.createRange();range.selectNodeContents(paragraph);
        if(remember(range,range.toString().trim(),true))selection?.addRange(range);
    }
    const schedule=()=>{if(busy)return;clearTimeout(timer);timer=setTimeout(capture,120);};
    function position(){
        if(!anchor||!snapshot)return;
        if(!current(snapshot)||!anchor.startContainer.isConnected){dismiss();return;}
        const rect=anchor.getBoundingClientRect();
        const frame=anchor.startContainer.ownerDocument?.defaultView?.frameElement?.getBoundingClientRect();
        const top=rect.top+(frame?.top||0),bottom=rect.bottom+(frame?.top||0);
        const width=win.innerWidth,height=win.innerHeight;
        button.hidden=bottom<0||top>height;
        if(button.hidden)return;
        const excerpt=!frame&&!busy&&doc.querySelector('.pc-excerpt-btn');
        const gap=excerpt?.offsetWidth?excerpt.offsetWidth+8:0;
        if(button.hasAttribute('data-choose'))button.style.width=Math.max(144,Math.min(264,width-gap-16))+'px';
        else button.style.width='';
        const x=button.hasAttribute('data-choose')
            ? (rect.left+rect.right+gap-button.offsetWidth)/2+(frame?.left||0)
            : rect.right+(frame?.left||0)-button.offsetWidth;
        const left=Math.max(8,Math.min(width-button.offsetWidth-8,Math.max(8+gap,x)));
        const maxY=Math.min(height,doc.querySelector('#send_form')?.getBoundingClientRect().top||height)-button.offsetHeight-8;
        const hostBottom=element(anchor.startContainer)?.closest('.mes_text')?.getBoundingClientRect().bottom;
        const below=hostBottom>=bottom&&hostBottom-bottom<96&&hostBottom+12<=maxY?hostBottom+12:bottom+12;
        const y=Math.max(8,Math.min(maxY,below<=maxY?below:top-button.offsetHeight-12));
        button.style.left=left+'px';button.style.top=y+'px';
        if(gap){excerpt.style.left=(left-gap)+'px';excerpt.style.top=y+'px';}
    }
    function dismiss(){
        cancelPress();held=null;lastTap=null;clearTimeout(timer);snapshot=null;anchor=null;button.hidden=true;busy=false;action.disabled=false;
    }
    async function draw(event){
        const shot=snapshot;
        if(!shot||busy)return;
        if(!current(shot)){notify('聊天或原文已变化，请重新选段');dismiss();return;}
        if(!Number.isInteger(shot.insertAt)){notify('未找到原文，请重新选段');dismiss();return;}
        const target=event.target.closest('button');
        if(!target||target!==action&&!button.hasAttribute('data-choose'))return;
        if(target.dataset.aspect)shot.aspect=target.dataset.aspect;
        button.removeAttribute('data-choose');
        clearTimeout(timer);busy=true;action.disabled=true;label.textContent='正在生成…';position();
        anchor?.startContainer.ownerDocument?.defaultView?.getSelection()?.removeAllRanges();
        let result;
        try{result=await generate(shot);}
        catch(e){if(snapshot===shot&&current(shot))notify(e.message||String(e));}
        // After the saved marker appears, its existing queue owns progress and retry.
        if(snapshot!==shot)return;
        if(result||!current(shot)){dismiss();return;}
        clearTimeout(timer);busy=false;action.disabled=false;label.textContent='重试生图';position();
    }
    const preserve=e=>{clearTimeout(timer);e.preventDefault();};
    button.addEventListener('pointerdown',preserve);button.addEventListener('mousedown',preserve);
    button.addEventListener('click',draw);
    doc.addEventListener('zhiku-excerpt-visible',position);
    win.addEventListener('scroll',position,true);win.addEventListener('resize',position);
    doc.addEventListener('click',clickParagraph);
    const escape=e=>{if(e.key==='Escape'&&!busy){cancelPress();anchor?.startContainer.ownerDocument?.defaultView?.getSelection()?.removeAllRanges();dismiss();}};
    for(const event of ['selectionchange','pointerup','touchend','keyup'])doc.addEventListener(event,schedule);
    doc.addEventListener('keydown',escape);
    return {capture,reset:dismiss,stop(){stopped=true;listenPress(doc,true);clearTimeout(timer);for(const event of ['selectionchange','pointerup','touchend','keyup'])doc.removeEventListener(event,schedule);doc.removeEventListener('keydown',escape);doc.removeEventListener('click',clickParagraph);doc.removeEventListener('zhiku-excerpt-visible',position);win.removeEventListener('scroll',position,true);win.removeEventListener('resize',position);dismiss();button.remove();style.remove();}};
}
