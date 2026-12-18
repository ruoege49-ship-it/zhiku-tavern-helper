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
      .pc-selection-image{position:fixed;z-index:2147480100;display:flex;align-items:center;gap:8px;padding:8px 16px;min-height:44px;border:0;border-radius:24px;background:var(--pc-ink,#392d25);color:var(--pc-paper,#fff9ed);font:600 15px/1.5 "Microsoft YaHei",sans-serif;box-shadow:0 4px 12px #0002;cursor:pointer;touch-action:manipulation}
      .pc-selection-image[hidden]{display:none}
      .pc-selection-image:focus-visible{outline:2px solid currentColor;outline-offset:-4px}
      .pc-selection-image:disabled{cursor:wait}
      .pc-selection-image:active{opacity:.85}
      @media(hover:hover){.pc-selection-image:hover{filter:brightness(1.15)}}
    `;mount(style);
    const button=doc.createElement('button');button.type='button';button.className='pc-selection-image';button.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 17l6-6 5 5 3-3 4 4"/><circle cx="16" cy="8" r="1.5"/></svg><span aria-live="polite">生图</span>';
    const label=button.lastElementChild;button.hidden=true;mount(button);
    const current=s=>{const c=getContext();return !stopped&&key(c)===s.chatKey&&c.chat?.[s.id]===s.msg&&s.msg.mes===s.source&&s.msg.swipe_id===s.swipe;};
    const element=node=>node?.nodeType===1?node:node?.parentElement;
    const excluded='.pc-marker-slot,.custom-pc-marker-slot,.pc-image-actions,a,button,input,textarea,select,img,video,audio,details,script,style,[contenteditable="true"]';
    function remember(range,text){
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
        label.textContent='生图';button.hidden=false;position();return true;
    }
    function capture(){
        if(stopped||busy)return;
        const selection=win?.getSelection?.();
        if(!selection||selection.isCollapsed||!selection.rangeCount){button.hidden=true;snapshot=null;return;}
        remember(selection.getRangeAt(0),selection.toString().trim());
    }
    // 双击只选整段，用户点生图才发请求
    let lastTap=null;
    function clickParagraph(event){
        if(stopped||busy||event.defaultPrevented||button.contains(event.target))return;
        const target=element(event.target),host=target?.closest('.mes_text');
        if(!host||target.closest(excluded)){lastTap=null;return;}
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
        if(remember(range,range.toString().trim()))selection?.addRange(range);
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
        const x=rect.right+(frame?.left||0)-button.offsetWidth;
        const left=Math.max(8+gap,Math.min(width-button.offsetWidth-8,x));
        const maxY=Math.min(height,doc.querySelector('#send_form')?.getBoundingClientRect().top||height)-button.offsetHeight-8;
        const hostBottom=element(anchor.startContainer)?.closest('.mes_text')?.getBoundingClientRect().bottom;
        const below=hostBottom>=bottom&&hostBottom-bottom<96&&hostBottom+12<=maxY?hostBottom+12:bottom+12;
        const y=Math.max(8,Math.min(maxY,below<=maxY?below:top-button.offsetHeight-12));
        button.style.left=left+'px';button.style.top=y+'px';
        if(gap){excerpt.style.left=(left-gap)+'px';excerpt.style.top=y+'px';}
    }
    function dismiss(){
        clearTimeout(timer);snapshot=null;anchor=null;button.hidden=true;busy=false;button.disabled=false;
    }
    async function draw(){
        const shot=snapshot;
        if(!shot||busy)return;
        if(!current(shot)){notify('聊天或原文已变化，请重新选段');dismiss();return;}
        if(!Number.isInteger(shot.insertAt)){notify('未找到原文，请重新选段');dismiss();return;}
        clearTimeout(timer);busy=true;button.disabled=true;label.textContent='正在生成…';position();
        anchor?.startContainer.ownerDocument?.defaultView?.getSelection()?.removeAllRanges();
        let result;
        try{result=await generate(shot);}
        catch(e){if(snapshot===shot&&current(shot))notify(e.message||String(e));}
        // After the saved marker appears, its existing queue owns progress and retry.
        if(snapshot!==shot)return;
        if(result||!current(shot)){dismiss();return;}
        clearTimeout(timer);busy=false;button.disabled=false;label.textContent='重试生图';position();
    }
    const preserve=e=>{clearTimeout(timer);e.preventDefault();};
    button.addEventListener('pointerdown',preserve);button.addEventListener('mousedown',preserve);
    button.addEventListener('click',draw);
    doc.addEventListener('zhiku-excerpt-visible',position);
    win.addEventListener('scroll',position,true);win.addEventListener('resize',position);
    doc.addEventListener('click',clickParagraph);
    const escape=e=>{if(e.key==='Escape'&&!busy&&snapshot){anchor?.startContainer.ownerDocument?.defaultView?.getSelection()?.removeAllRanges();dismiss();}};
    for(const event of ['selectionchange','pointerup','touchend','keyup'])doc.addEventListener(event,schedule);
    doc.addEventListener('keydown',escape);
    return {capture,reset:dismiss,stop(){stopped=true;clearTimeout(timer);for(const event of ['selectionchange','pointerup','touchend','keyup'])doc.removeEventListener(event,schedule);doc.removeEventListener('keydown',escape);doc.removeEventListener('click',clickParagraph);doc.removeEventListener('zhiku-excerpt-visible',position);win.removeEventListener('scroll',position,true);win.removeEventListener('resize',position);dismiss();button.remove();style.remove();}};
}
