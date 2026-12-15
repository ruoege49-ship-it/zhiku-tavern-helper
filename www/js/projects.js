import {$,A,D,M,db,save,esc,ask,toast,openSheet,closeSheet} from './ui.js';
import {charPrompt,genderOf,currentModel,sizeOf,renderGen,G} from './app.js';
import {naiCfg} from './settings.js';
import {worn} from './wardrobe.js';

const entries=()=>A().projects||=[];
export const activeProject=()=>entries().find(p=>p.id===A().projectId);
export const params=['novelai_sampler','Schedule','nai3Scale','cfg_rescale','novelai_seed','nai3Variety','AQT_novelai','UCP_novelai','UCP_custom','naiRetry'];
function capture(p,refresh=false){
    const a=A(),s=naiCfg();
    const cast=a.cast.map(k=>{
        const c=D().characters[k];
        if(!refresh&&a.projectCast?.[k])return a.projectCast[k];
        if(!c)return null;
        return {...structuredClone(c),projectPrompt:charPrompt(c),projectCount:genderOf(c),
            clothes:[...worn(c,D().outfits).values()].map(o=>structuredClone(o))};
    }).filter(Boolean);
    const nai=Object.fromEntries(params.map(k=>[k,s[k]]));
    Object.assign(p,structuredClone({cast,scene:a.scene,active:D().active,gen:{...G(),model:currentModel()},nai,
        vibeIds:a.vibeIds||[],ref:a.ref,useRef:a.useRef,updated:Date.now()}));
}
function restore(p){
    const a=A(),copy=structuredClone(p);
    a.projectId=p.id;a.cast=copy.cast.map(c=>c.key);a.projectCast=Object.fromEntries(copy.cast.map(c=>[c.key,c]));
    a.gen=copy.gen;a.scene=copy.scene;a.ref=copy.ref;a.useRef=copy.useRef;a.vibeIds=copy.vibeIds;D().vibeActive=null;
    D().active=copy.active;for(const k of params)if(copy.nai?.[k]!=null)(a.nai||={})[k]=copy.nai[k];
    $('#pos').value=G().pos;renderGen();save({flush:true});
}
export function projectBoard(stack,canvas){
    let current;
    function sync(){
        if(!current||current.id!==A().projectId)return;
        current.description=$('#dwPos').value;
        current.follow=$('#follow').value;
        save();
    }
    async function load(id){
        const target=id&&entries().find(p=>p.id===id);
        if(target&&target!==activeProject()){
            if(activeProject())capture(activeProject());
            restore(target);
        }
        current=activeProject();
        if(!current){
            current={id:M.uid('art'),name:'作品 '+(entries().length+1),legacy:!entries().length};
            capture(current);entries().unshift(current);A().projectId=current.id;save({flush:true});
        }
        if(!A().projectCast)A().projectCast=Object.fromEntries(structuredClone(current.cast).map(c=>[c.key,c]));
        const [w,h]=current.dimensions||sizeOf();
        current.dimensions=[w,h];
        await stack.load(w,h,current.id,current.legacy);
        $('#projects').title=current.name;
        $('#dwPos').value=current.description??G().pos;
        $('#follow').value=current.follow||55;$('#followVal').textContent=(+$('#follow').value/100).toFixed(2);
    }
    async function checkpoint(){
        sync();await stack.persist();
        const thumb=document.createElement('canvas');thumb.width=84;thumb.height=84;
        const k=84/Math.max(canvas.width,canvas.height);
        thumb.getContext('2d').drawImage(canvas,(84-canvas.width*k)/2,(84-canvas.height*k)/2,canvas.width*k,canvas.height*k);
        current.preview=thumb.toDataURL('image/webp',.7);
        capture(current);await save({flush:true});
    }
    async function switchTo(p){
        closeSheet();restore(p);await load();$('#zoom').click();
        const stage=$('#dwStage'),scale=Math.min((stage.clientWidth-16)/canvas.width,(stage.clientHeight-8)/canvas.height);
        canvas.style.width=canvas.width*scale+'px';canvas.style.height=canvas.height*scale+'px';
        toast('已打开 '+p.name);
    }
    function panel(){
        const root=$('#editor');
        root.innerHTML=`<h2>我的作品<button id="projectNew">＋ 新建</button></h2>
        <div class="studioRow"><button id="projectCopy">复制</button><button id="projectName">改名</button><button id="projectRefresh">同步穿搭</button></div>
        <p class="sub ctr">切换时保存当前画面和参数</p>
        <div id="artListLocal">${entries().map((p,i)=>`<button data-art="${i}">${p.preview?.startsWith('data:image/')?`<img src="${esc(p.preview)}" alt="">`:''}<span>${esc(p.name)}<small>${p.dimensions?.join('×')||''}　${esc(p.cast.map(c=>c.name).join('、')||'无角色')}</small></span>${current===p?'✓':''}</button>`).join('')}</div>`;
        openSheet('editor');
        $('#artListLocal').onclick=e=>{const b=e.target.closest('[data-art]');if(b)switchTo(entries()[b.dataset.art]);};
        $('#projectRefresh').onclick=()=>{delete A().projectCast;capture(current,true);restore(current);panel();toast('已同步角色库中的穿搭');};
        $('#projectName').onclick=async()=>{const name=await ask({title:'作品名称',input:current.name,ok:'保存'});if(name){current.name=name;save();}panel();};
        async function create(copy){
            const name=await ask({title:copy?'复制作品':'新作品',input:copy?current.name+' 副本':'作品 '+(entries().length+1),ok:'确定'});
            if(!name)return panel();
            const p={id:M.uid('art'),name};capture(p);
            if(copy){
                const layers=await db.kvGet('art:'+current.id);
                if(!layers)return toast('当前图层尚未保存');
                await db.kvSet('art:'+p.id,layers);p.dimensions=current.dimensions;p.description=current.description;p.follow=current.follow;
            }else{p.gen.pos='';p.ref=null;}
            entries().unshift(p);await switchTo(p);
        }
        $('#projectNew').onclick=()=>create(false);$('#projectCopy').onclick=()=>create(true);
    }
    $('#projects').onclick=async()=>{if(current){await checkpoint();panel();}};
    $('#dwPos').addEventListener('input',sync);$('#follow').addEventListener('input',sync);
    $('#draw').addEventListener('leaving',()=>{
        if(current&&current.id===A().projectId){sync();capture(current);stack.persist();save({flush:true});}
    });
    return {load,checkpoint};
}
