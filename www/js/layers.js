import {extract,keepPalette} from './palette.js';
import {$,esc,toast,errText,db,ask,openSheet,closeSheet} from './ui.js';
import {ico} from './kit.js';

export function layerStack(canvas){
    const output=canvas.getContext('2d',{willReadFrequently:true});
    const undo=[],redo=[];
    let layers=[],active=0,key,timer,before,loading=false;
    function make(index){
        const image=document.createElement('canvas');image.width=canvas.width;image.height=canvas.height;
        return {name:'图层 '+(index+1),visible:true,alpha:1,image};
    }
    function compose(){
        output.fillStyle='white';output.fillRect(0,0,canvas.width,canvas.height);
        for(const layer of layers)if(layer.visible){
            output.globalAlpha=layer.alpha;
            output.drawImage(layer.image,0,0);
        }
        output.globalAlpha=1;
    }
    function persist(){
        clearTimeout(timer);timer=null;
        if(loading||!key||!layers.length)return;
        const data={w:canvas.width,h:canvas.height,active,layers:layers.map(({image,...meta})=>({...meta,url:image.toDataURL()}))};
        return db.kvSet(key,data).catch(e=>toast('草稿保存失败：'+errText(e)));
    }
    function update(){
        compose();
        $('#dwUndo').disabled=!undo.length;$('#dwRedo').disabled=!redo.length;
        clearTimeout(timer);timer=setTimeout(persist,650);
    }
    // 未改动的图层共用像素缓存，每笔仅复制当前层。
    const state=()=>({active,layers:layers.map(l=>({...l}))});
    function begin(pixels=true){
        before=state();
        if(pixels){
            const old=layers[active].image,next=make(active).image;
            next.getContext('2d').drawImage(old,0,0);
            layers[active].image=next;
        }
    }
    function commit(){
        if(!before)return;
        undo.push(before);before=null;redo.length=0;
        const limit=Math.min(28,Math.max(4,Math.floor(15000000/(canvas.width*canvas.height))));
        if(undo.length>limit)undo.shift();
        update();
    }
    function restore(s){active=s.active;layers=s.layers;before=null;update();}
    function step(from,to){if(!before&&from.length){to.push(state());restore(from.pop());}}
    $('#dwUndo').onclick=()=>step(undo,redo);$('#dwRedo').onclick=()=>step(redo,undo);
    const current=()=>layers[active];
    const ctx=()=>current().image.getContext('2d');
    function rewind(){
        const x=ctx();x.clearRect(0,0,canvas.width,canvas.height);
        x.drawImage(before.layers[active].image,0,0);
    }
    async function load(w,h,project,legacy=false){
        if(timer)await persist();
        loading=true;before=null;undo.length=redo.length=0;active=0;
        key=project?'art:'+project:'drawDraft:'+w+'x'+h;
        const k=Math.min(1,1536/Math.max(w,h));
        canvas.width=Math.round(w*k);canvas.height=Math.round(h*k);
        layers=[make(0)];
        try{
            const d=await db.kvGet(key)||(legacy&&(await db.kvGet('drawDraft:'+w+'x'+h)||await db.kvGet('drawDraft')));
            if(d&&Math.abs(d.w/d.h-w/h)<.002){
                const entries=d.layers?.length?d.layers:d.url?[d]:[];
                if(entries.length){
                    const restored=[];
                    for(const [i,entry] of entries.entries()){
                        const l=make(i),img=new Image();img.src=entry.url;await img.decode();
                        l.image.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
                        restored.push({...l,name:entry.name||l.name,visible:entry.visible!==false,alpha:entry.alpha??1});
                    }
                    layers=restored;active=Math.min(layers.length-1,d.active||0);
                }
            }
        }catch(e){key=null;toast('旧草稿读取失败，已保留原文件');}
        finally{loading=false;compose();$('#dwUndo').disabled=$('#dwRedo').disabled=true;}
    }
    $('#dwClear').onclick=async()=>{
        if(!loading&&await ask({title:'清空当前图层？',ok:'清空',danger:true})){
            begin();ctx().clearRect(0,0,canvas.width,canvas.height);commit();
        }
    };
    function panel(){
        const el=$('#editor');
        el.innerHTML=`<h2>图层<button id="layerAdd">${ico('plus',18)} 新增</button></h2>
        ${layers.map((l,i)=>`<div class="layerRow ${i===active?'on':''}" data-layer="${i}">
        <button data-act="view" aria-label="显隐" style="opacity:${l.visible?1:.4}">${ico('eye',20)}</button>
        <button class="layerName" data-act="select"><canvas width="36" height="42"></canvas>${esc(l.name)}</button>
        <button data-act="up" aria-label="上移" ${i===layers.length-1?'disabled':''}>↑</button>
        <button data-act="down" aria-label="下移" ${i===0?'disabled':''}>↓</button>
        <button data-act="delete" aria-label="删除" ${layers.length<2?'disabled':''}>${ico('trash',18)}</button></div>`).reverse().join('')}
        <label>不透明度<input type="range" id="layerAlpha" value="${Math.round(current().alpha*100)}"><output>${Math.round(current().alpha*100)}%</output></label>
        <button class="brushAction" id="layerCopy">${ico('copy')}复制</button>
        <button class="brushAction" id="layerMerge" ${!active?'disabled':''}>${ico('layers')}向下合并</button>
        <label class="brushAction">${ico('img')}导入<input type="file" accept="image/*" hidden id="layerImage"></label>`;
        function insert(layer){
            if(layers.length>=8)return toast('最多 8 层，可先合并');
            begin(false);layers.splice(++active,0,layer);commit();panel();
        }
        $('#layerAdd').onclick=()=>insert(make(layers.length));
        $('#layerCopy').onclick=()=>insert({...current(),name:current().name+' 副本'});
        $('#layerMerge').onclick=()=>{
            const a=layers[active-1],b=current();
            if(!a.visible||!b.visible)return toast('请先显示这两层');
            begin(false);
            const merged=make(active-1),x=merged.image.getContext('2d');
            for(const l of [a,b]){x.globalAlpha=l.alpha;x.drawImage(l.image,0,0);}
            layers.splice(--active,2,merged);commit();panel();
        };
        $('#layerImage').onchange=async e=>{
            const file=e.target.files[0];if(!file)return;
            try{
                const im=await createImageBitmap(file),l=make(layers.length);
                const w=canvas.width,h=canvas.height,k=Math.min(w/im.width,h/im.height);
                l.image.getContext('2d').drawImage(im,(w-im.width*k)/2,(h-im.height*k)/2,im.width*k,im.height*k);
                keepPalette(file.name,extract(im));im.close();insert(l);
            }catch{toast('图片打不开');}
        };
        const slider=$('#layerAlpha');
        slider.oninput=()=>{
            slider.nextElementSibling.value=slider.value+'%';
            const prev=current().alpha;current().alpha=slider.value/100;compose();current().alpha=prev;
        };
        slider.onchange=()=>{begin(false);current().alpha=slider.value/100;commit();};
        el.querySelectorAll('[data-layer]').forEach(row=>{
            const i=+row.dataset.layer;
            row.querySelector('canvas').getContext('2d').drawImage(layers[i].image,0,0,36,42);
            row.onclick=async e=>{
                const act=e.target.closest('button')?.dataset.act;if(!act)return;
                if(act==='select'){active=i;update();closeSheet();return;}
                if(act==='delete'&&!await ask({title:'删除当前图层？',ok:'删除',danger:true}))return;
                begin(false);
                if(act==='delete'){layers.splice(i,1);active=Math.min(active-(i<active?1:0),layers.length-1);}
                else if(act==='view')layers[i].visible=!layers[i].visible;
                else{
                    const l=current(),j=i+(act==='up'?1:-1);
                    [layers[i],layers[j]]=[layers[j],layers[i]];active=layers.indexOf(l);
                }
                commit();panel();
            };
        });
        openSheet('editor');
    }
    $('#dwLayers').onclick=()=>{if(!loading&&!before)panel();};
    window.addEventListener('pagehide',()=>{if(timer)persist();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&timer)persist();});
    return {load,persist,begin,commit,rewind,compose,ctx,current,cancel:()=>{if(before)restore(before);}};
}
