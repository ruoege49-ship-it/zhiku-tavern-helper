import {$,D,A,db,esc,save,toast,errText,M,tab,onTab,ask,menu,longPress,openSheet,closeSheet} from './ui.js';
import {ico} from './kit.js';
import {renderGen} from './app.js';
import {encodeVibe} from './lib/nai.js';

let group='', filter='';
const ids=()=>A().vibeIds ||= [];
const groups=()=>Object.values(D().vibeGroups||{}).filter(g=>Array.isArray(g?.vibes));
const pictures=()=>groups().flatMap(g=>g.vibes.filter(v=>v && typeof v==='object'));
export function selected(keys=ids()){
    if(!keys.length)return [];
    const map=new Map(pictures().map(v=>[v.id,v]));
    return keys.map(k=>map.get(k)).filter(Boolean);
}
const label=v=>v.name||'未命名';
function add(name){
    const id=M.uid('vg');
    return (D().vibeGroups||={})[id]={id,name,vibes:[]};
}
function loose(){return groups().find(g=>g.loose)||Object.assign(add('没分组'),{loose:true});}
export function useVibe(path){
    const target=loose();
    let v=pictures().find(t=>t.path===path);
    if(!v){
        v={id:M.uid('v'),name:'生图 '+new Date().toLocaleDateString(),path,strength:.6,info:1};
        target.vibes.unshift(v);
    }
    A().vibeIds=[v.id,...ids().filter(k=>k!==v.id)];
    group='';filter=$('#vq').value='';refresh();
}
function hydrate(){
    const seen=new Set();
    for(const [key,g] of Object.entries(D().vibeGroups||{})){
        if(!g||typeof g!=='object')continue;
        g.id ||= key;
        if(g.vibes==null)g.vibes=[];
        if(!Array.isArray(g.vibes))continue;
        for(const v of g.vibes){
            if(!v||typeof v!=='object')continue;
            if(!v.id||seen.has(v.id))v.id=M.uid('v');
            seen.add(v.id);
        }
    }
}
function thumb(el,v){
    const p=v.thumb||v.path;if(!p)return;
    el.dataset.thumb=p;
    db.thumbUrl(p).then(t=>{if(el.isConnected&&el.dataset.thumb===p&&t.url)el.style.backgroundImage=`url("${t.url}")`;}).catch(()=>{});
}
export function vibeButton(){
    const b=$('#entVibe'), v=selected()[0];
    b.classList.toggle('on',!!v);
    const i=b.firstElementChild;delete i.dataset.thumb;i.style.backgroundImage='';i.innerHTML=v?'':ico('palette',20);
    if(v)thumb(i,v);
}
function refresh(){save();render();renderGen();}
function render(){
    hydrate();
    const gs=groups(), all=pictures(), chosen=selected();
    const rows=gs.filter(g=>!group||g.id===group).flatMap(g=>g.vibes.filter(v=>v&&typeof v==='object'&&(label(v)+' '+g.name).toLowerCase().includes(filter)));
    $('#vg').innerHTML=[{name:'全部',id:'',vibes:all},...gs].map(g=>`<button data-group="${esc(g.id)}" class="${g.id===group?'chosen':''}">${esc(g.name)} (${g.vibes.length})</button>`).join('')+'<button id="newVibe">＋ 新组</button>';
    $('#vc').innerHTML=rows.map(v=>{
        const n=chosen.indexOf(v)+1;
        return `<button data-vibe="${esc(v.id)}"><i><b>${n||''}</b></i><strong>${esc(label(v))}</strong><small>强度 ${Number(v.strength??.6).toFixed(2).replace(/(\.\d)0$/,'$1')}　信息 ${Number(v.info??1).toFixed(2).replace(/(\.\d)0$/,'$1')}</small></button>`;
    }).join('')+`<p class="ctr sub">${rows.length?'点选，长按编辑':'导入图片，或换个关键词试试'}</p>`;
    $('#vc').querySelectorAll('i').forEach((el,i)=>thumb(el,rows[i]));
    const bar=$('#vb');bar.hidden=!chosen.length;
    bar.innerHTML=chosen.slice(0,2).map(()=>'<i></i>').join('')+`<span>已选 ${chosen.length} 张</span><button id="vClear">清空</button><button class="pbtn" id="vGo">${ico('star',16)}生图</button>`;
    bar.querySelectorAll('i').forEach((el,i)=>thumb(el,chosen[i]));
    $('#vClear').onclick=()=>{A().vibeIds=[];refresh();};
    $('#vGo').onclick=()=>tab('gen');
}
function edit(v){
    const from=groups().find(g=>g.vibes.includes(v)), root=$('#editor');
    root.innerHTML=`<h2>编辑氛围</h2><label>名字<input id="vn" value="${esc(label(v))}"></label>${[['strength','参考强度',.6],['info','信息提取',1]].map(([k,t,d])=>`<label>${t}<input type="range" min="0" max="1" step=".01" id="v-${k}" value="${Number(v[k]??d)}"><output>${Number(v[k]??d)}</output></label>`).join('')}<label>分组<select id="vm">${groups().map(g=>`<option value="${esc(g.id)}" ${g===from?'selected':''}>${esc(g.name)}</option>`).join('')}</select></label><button class="pbtn" id="vs">${ico('check',16)}保存</button><button class="danger" id="vd">删掉</button>`;
    root.querySelectorAll('[type=range]').forEach(b=>b.oninput=()=>b.nextElementSibling.value=b.value);
    openSheet('editor');
    $('#vs').onclick=()=>{
        const to=groups().find(g=>g.id===$('#vm').value);
        const info=+$('#v-info').value;
        if(info!==Number(v.info??1)){
            if(!v.path)return toast('没有原图，不能重新编码');
            v.originalInfo??=Number(v.info??1);
        }
        if(to && to!==from){to.vibes.push(v);from.vibes.splice(from.vibes.indexOf(v),1);}
        Object.assign(v,{info,name:$('#vn').value.trim(),strength:+$('#v-strength').value});
        closeSheet();refresh();
    };
    $('#vd').onclick=async()=>{
        if(!await ask({title:'删掉这张氛围？',ok:'删除',danger:true}))return;
        from.vibes.splice(from.vibes.indexOf(v),1);A().vibeIds=ids().filter(k=>k!==v.id);refresh();
    };
}
export function initVibes(){
    hydrate();onTab.vibe=()=>{if(!groups().some(g=>g.id===group))group='';render();};$('#entVibe').onclick=()=>tab('vibe');
    $('#vq').oninput=e=>{filter=e.target.value.trim().toLowerCase();render();};
    $('#vg').onclick=async e=>{
        if(e.target.id==='newVibe'){
            const name=await ask({title:'新组',input:'',ok:'新建'});if(!name)return;
            group=add(name).id;refresh();
        }else if(e.target.dataset.group!==undefined){group=e.target.dataset.group;render();}
    };
    longPress($('#vg'),'[data-group]',async(_,b)=>{
        const g=groups().find(g=>g.id===b.dataset.group);if(!g||g.loose)return;
        const i=await menu(g.name,[{t:'改名',ic:'edit'},{t:'删组',ic:'trash',danger:true}]);
        if(i===0)g.name=await ask({title:'改名',input:g.name,ok:'保存'})||g.name;
        if(i===1&&await ask({title:'删组？',desc:'图片全部移到没分组',danger:true,ok:'删组'})){
            loose().vibes.push(...g.vibes);delete D().vibeGroups[Object.keys(D().vibeGroups).find(k=>D().vibeGroups[k]===g)];group='';
        }
        refresh();
    });
    $('#vf').onchange=async e=>{
        const files=[...e.target.files];e.target.value='';if(!files.length)return;
        const target=groups().find(g=>g.id===group)||loose();
        for(const file of files){
            try{
                const {path}=await db.putImage(file);
                target.vibes.push({id:M.uid('v'),name:file.name.replace(/\.[^.]+$/,''),path,strength:.6,info:1});
                save();
            }catch(error){toast(errText(error));}
        }
        filter=$('#vq').value='';refresh();
    };
    $('#vc').onclick=e=>{
        const k=e.target.closest('[data-vibe]')?.dataset.vibe;if(!k)return;
        A().vibeIds=ids().includes(k)?ids().filter(id=>id!==k):[...ids(),k];refresh();
    };
    longPress($('#vc'),'[data-vibe]',(_,b)=>edit(selected([b.dataset.vibe])[0]));
}

const key=m=>m.includes('diffusion-4')?'v'+m.split('diffusion-')[1].replace('-full','full').replace(/-curated.*/,'curated'):'';
const cacheId=(v,m)=>key(m)+':'+Number(v.info??1);
function cached(v,m){
    return v.appEncodings?.[cacheId(v,m)] || (Number(v.originalInfo??v.info??1)===Number(v.info??1) &&
        (v.encodings?.[key(m)]||v.encoded?.[key(m)]||v.encoded?.[m]));
}
export function vibeCost(m,free){
    const vs=selected();
    return !!key(m)&&((!free&&vs.length>4)||vs.slice(0,free?4:vs.length).some(v=>!cached(v,m)&&v.path));
}
const pending=new WeakMap();
async function encode(v,m,signal){
    if(cached(v,m))return cached(v,m);
    if(!v.path)throw Error('没有适合当前模型的编码或原图');
    const id=cacheId(v,m), info=Number(v.info??1);
    const jobs=pending.get(v)||new Map();pending.set(v,jobs);
    if(jobs.has(id))return jobs.get(id);
    const run=async()=>{
        const im=new Image();im.src=await db.imageDataUrl(v.path);await im.decode();
        const c=document.createElement('canvas'), k=Math.min(1,1024/Math.max(im.width,im.height));
        c.width=Math.max(1,Math.round(k*im.width));c.height=Math.max(1,Math.round(k*im.height));
        c.getContext('2d').drawImage(im,0,0,c.width,c.height);
        const data=await encodeVibe(c.toDataURL().split(',')[1],info,m,signal);
        (v.appEncodings||={})[id]=data;await save({flush:true});return data;
    };
    jobs.set(id,run().finally(()=>jobs.delete(id)));return jobs.get(id);
}
export async function vibeRefs(snap,m,director,signal){
    let vs=selected(snap.vibes||[]);if(!vs.length)return null;
    if(director?.length){toast('角色参考优先，这次不带氛围');return null;}
    if(!key(m)){toast('当前模型不带氛围，请换用 NAI 4 或 4.5');return null;}
    if(snap.free&&vs.length>4){toast('免费模式只带前 4 张氛围');vs=vs.slice(0,4);}
    const images=[], strengths=[];
    for(const v of vs){
        try{
            const data=await encode(v,m,signal);
            images.push({cache_secret_key:crypto.randomUUID?.()||M.uid('k'),data});
            strengths.push(Number(v.strength??.6));
        }catch(e){if(signal?.aborted)throw e;toast(label(v)+' 未带上氛围：'+errText(e));}
    }
    if(!images.length)return null;
    const total=strengths.reduce((a,b)=>a+b,0);
    const normalize=groups().some(g=>g.normalize&&vs.some(v=>g.vibes.includes(v)));
    return {images,normalize,strengths:total>1&&!(normalize&&m.includes('4-5'))?strengths.map(x=>x/total):strengths};
}
