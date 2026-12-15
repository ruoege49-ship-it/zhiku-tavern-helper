import {$,A,D,db,esc,openSheet,closeSheet,toast,errText,save,push} from './ui.js';
import {worn,isAccessory} from './wardrobe.js';
import {charPrompt,currentModel,hasKey,storeResult} from './app.js';
import * as N from './lib/nai.js';

function garmentTags(o){
    const pieces=worn({outfitMode:'fixed',outfitId:o.id,outfits:[o]},D().outfits);
    return [...new Set([...pieces.values()].flatMap(p=>p.tags||[]).map(t=>String(t?.en||t).trim()).filter(Boolean))].join(', ');
}
export async function fitClothes(ip,mask,update,inline=null){
    if(!mask)return toast('先涂出衣服区域，避开脸和手');
    if(!hasKey()&&!inline)return push('nai');
    const options=Object.values(D().outfits).filter(o=>!isAccessory(o));
    if(!options.length){
        if(inline){inline.innerHTML='<button class="prim">去衣柜添加服装</button>';inline.firstChild.onclick=async()=>{
            const ui=await import('./ui.js');ui.back();ui.tab('char');$('#charTabs [data-t="outfits"]').click();
        };return;}
        return toast('请先在衣柜添加整套服装');
    }
    const root=inline||$('#editor'),characters=Object.values(D().characters);
    root.innerHTML=`<h2>试衣间</h2><label>人物<select id="fitChar"><option value="">沿用原图</option>${characters.map(c=>`<option value="${esc(c.key)}" ${A().cast[0]===c.key?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label><p>仅重画涂过的区域，每套请求一次 NovelAI</p>
    <div id="fitChoices">${options.map((o,i)=>`<button data-fit="${i}" aria-pressed="false" ${garmentTags(o)?'':'disabled'}><i></i>${esc(o.name)}${garmentTags(o)?'':'（缺标签）'}</button>`).join('')}</div><button class="prim" id="fitRun" disabled>选择服装</button>`;
    if(inline){root.querySelector('#fitChar').id='directChar';root.querySelector('#fitChoices').id='directChoices';root.querySelector('#fitRun').id='directRun';}
    const chosen=new Set(),run=root.querySelector(inline?'#directRun':'#fitRun');
    root.querySelectorAll('[data-fit]').forEach(b=>{
        const o=options[b.dataset.fit];if(o.image)db.thumbUrl(o.image).then(t=>b.firstChild.style.backgroundImage=`url("${t.url}")`).catch(()=>{});
        b.onclick=()=>{
            if(ip.busy)return;chosen.has(o)?chosen.delete(o):chosen.add(o);b.setAttribute('aria-pressed',chosen.has(o));
            run.disabled=!chosen.size;run.textContent=chosen.size?'试穿 '+chosen.size+' 套（会花 Anlas）':'选择服装';
        };
    });
    if(!inline)openSheet('editor');
    else {
        root.querySelector('h2').remove();
        root.querySelector('p').textContent='涂出衣服，避开脸和手';
        root.querySelector('label').hidden=true;
        root.querySelector('select').value='';
    }
    run.onclick=async()=>{
        if(ip.busy){ip.cancel=true;return toast('当前一张完成后停止');}
        if(ip.loading||!ip.data)return toast('原图还在加载');
        if(!hasKey())return push('nai');
        const area=inline?mask():mask;
        if(!area)return toast('先涂出衣服区域，避开脸和手');
        const c=D().characters[root.querySelector('select').value],subject=c?charPrompt({...c,outfitMode:'story',accessoryIds:[],projectPrompt:null}):'';
        const ic=$('#ipImg'),w=ic.width,h=ic.height,source=ic.toDataURL(),ref=ip.vers[ip.cur],model=currentModel();
        const original=new Image();original.src=source;
        const seed=crypto.getRandomValues(new Uint32Array(1))[0]||1;
        const region=ip.data.getContext('2d').getImageData(0,0,w,h).data;
        const jobs=[...chosen].map(o=>({name:o.name,tags:garmentTags(o),id:o.id}));
        if(!inline)closeSheet();ip.busy=true;ip.cancel=false;
        const btn=inline?run:$('#tryOn'),old=btn.textContent;btn.textContent='停止';$('#ipGo').disabled=true;
        try{
            await original.decode();
            for(const o of jobs){
                if(ip.cancel)break;
                const prompt=[subject,o.tags,'same pose, same composition, detailed clothing'].filter(Boolean).join(', ');
                const result=await N.withModel(model,()=>N.inpaint({image:source.split(',')[1],mask:area.split(',')[1],prompt,negative:ref.sent?.negative||'',width:w,height:h,strength:ip.str,seed}));
                const im=new Image();im.src=result;await im.decode();
                const temp=document.createElement('canvas');temp.width=w;temp.height=h;
                const x=temp.getContext('2d');x.drawImage(im,0,0,w,h);
                const pixels=x.getImageData(0,0,w,h);
                for(let j=0;j<region.length;j+=4)pixels.data[j+3]=region[j];
                x.putImageData(pixels,0,0);x.globalCompositeOperation='destination-over';x.drawImage(original,0,0);
                const sent={prompt,model,seed,inpaintOf:ref.path,outfitId:o.id,outfitName:o.name};
                const it=await storeResult({image:temp.toDataURL(),sent},'换装');
                ip.vers.push({path:it.url,label:o.name,sent});save();update();
            }
        }catch(e){toast('换装中断，已出图保留。'+errText(e));}
        finally{ip.busy=false;btn.textContent=old;$('#ipGo').disabled=false;update();}
    };
}
