import {$,D,A,db,esc,save,toast,errText,M,tab,onTab,ask,pick,longPress,openSheet,closeSheet} from './ui.js';
import {ico} from './kit.js';
import {renderGen,currentModel} from './app.js';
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
function label(v){
    const name=String(v.name||'').trim();
    if(name&&!/^(?:lofter_|mmexport)?[\d-]{8,}$|^[\da-f-]{32,}$|^Scene_Composition_/i.test(name))return name;
    return '参考图 '+(groups().find(g=>g.vibes.includes(v)).vibes.indexOf(v)+1);
}
const fullGroup=()=>groups().find(g=>!g.loose&&g.vibes.length&&g.vibes.length===ids().length&&g.vibes.every((v,i)=>ids()[i]===v.id));
function syncGroup(){
    const g=groups().find(x=>x.id===D().vibeActive&&!x.loose);
    if(g)A().vibeIds=g.vibes.map(v=>v.id);
    if(!g?.vibes.length)D().vibeActive=null;
}
function choose(g){
    D().vibeActive=fullGroup()===g?null:g.id;
    A().vibeIds=D().vibeActive?g.vibes.map(v=>v.id):[];
    refresh();
}
function add(name){
    const id=M.uid('vg');
    return (D().vibeGroups||={})[id]={id,name,vibes:[]};
}
function loose(){return groups().find(g=>g.loose)||Object.assign(add('没分组'),{loose:true});}
export function useVibe(path){

    let v=pictures().find(t=>t.path===path);
    if(!v){
        v={id:M.uid('v'),name:'生图 '+new Date().toLocaleDateString(),path,strength:.6,info:1};
        loose().vibes.unshift(v);
    }
    D().vibeActive=null;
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
        if(g.vibes.some(v=>!v||typeof v!=='object'))g.vibes=g.vibes.filter(v=>v&&typeof v==='object');
        for(const v of g.vibes){
            if(!v||typeof v!=='object')continue;
            if(!v.id||seen.has(v.id))v.id=M.uid('v');
            seen.add(v.id);
        }
    }
}
const encoded=v=>[v.encodings,v.encoded,v.appEncodings].some(x=>Object.values(x||{}).some(Boolean));
async function thumb(el,v,large=false){
    const token=Symbol();el._thumb=token;
    const paths=[...new Set([v.path,v.thumb,v.thumbnail].filter(db.canResolve))];
    for(const p of paths){
        try{
            const url=large?await db.imageUrl(p):(await db.thumbUrl(p)).url;
            if(!url)continue;
            const img=new Image();img.src=url;await img.decode();
            if(el._thumb!==token||!el.isConnected)return;
            el.style.backgroundImage=`url(${JSON.stringify(url)})`;el.innerHTML='';el.classList.add('hasImage');return;
        }catch{}
    }
    if(el._thumb!==token||!el.isConnected)return;
    if(el.dataset.cover){
        el.remove();
        return;
    }
    const msg=encoded(v)?'仅有编码，无预览图':'缺少原图';
    el.title=msg;
    if(el.closest('.vRow'))el.remove();
}
export function vibeButton(){
    const b=$('#entVibe'), v=selected()[0],g=fullGroup();
    b.classList.toggle('on',!!v);
    const i=b.firstElementChild;i.removeAttribute('title');i._thumb=null;i.style.backgroundImage='';i.innerHTML=ico('layers',20);
    b.lastElementChild.textContent='氛围';
    b.setAttribute('aria-label',g?'氛围组 '+g.name:'氛围');
    b.setAttribute('aria-pressed',String(!!v));
    if(v)thumb(i,v);
}
function refresh(){syncGroup();save();render();renderGen();}
function render(){
    hydrate();
    const gs=groups(), chosen=selected(),active=fullGroup();
    const visible=gs.filter(g=>!g.loose||g.vibes.length).filter(g=>!filter||[g.name,...g.vibes.flatMap(v=>[label(v),v.name])].join(' ').toLowerCase().includes(filter));
    $('#vg').innerHTML=`<strong>氛围组 ${gs.filter(g=>!g.loose).length}</strong><button id="newVibe">${ico('plus',20)}新组</button>`;
    const row=v=>{
        const n=chosen.indexOf(v)+1,id=esc(v.id);
        return `<div class="vRow"><button data-vibe="${id}" aria-pressed="${!!n}"><i></i>
          <span><strong>${esc(label(v))}</strong><small>强度 ${Number(v.strength??.6).toFixed(2)}　提取 ${Number(v.info??1).toFixed(2)}</small></span>
          <em>${n||''}</em></button><button data-adjust="${id}" aria-label="调整 ${esc(label(v))}">${ico('sliders',22)}</button></div>`;
    };
    const panel=g=>{
        const id=esc(g.id),open=group===g.id,on=g===active,name=esc(g.name||'未命名组');
        const covers=g.vibes.filter(v=>[v.path,v.thumb,v.thumbnail].some(db.canResolve)).slice(0,4);
        return `<section class="vSection"><div class="vMain">
          <button class="${Array.from(g.name||'').length>6?'vLong':''}" data-use-group="${id}"  aria-pressed="${on}">
            <span class="vMosaic">${covers.map(v=>`<i data-cover="${esc(v.id)}"></i>`).join('')}</span>
            <span><strong>${name}</strong><small>${g.vibes.length?g.vibes.length+' 张'+(!covers.length&&g.vibes.every(encoded)?'　仅编码':''):'待导入'}</small></span>
            ${!g.loose&&g.vibes.length?`<span class="vState">${on?ico('check',18)+'在用':'使用'}</span>`:''}
          </button>
          <button data-group="${id}" aria-expanded="${open}" aria-label="${open?'收起':'展开'}${name}" >${ico(open?'down':'go',22)}</button></div>
          ${open?`<div class="vOptions">${g.loose?'':`<button data-group-edit="${id}">${ico('edit',18)}编辑组</button>`}<button data-add="${id}">${ico('plus',18)}加图</button></div>${g.vibes.map(row).join('')}`:''}</section>`;
    };
    $('#vc').innerHTML=visible.sort((a,b)=>Number(!!a.loose)-Number(!!b.loose)).map(panel).join('')||
        `<p class="ctr sub">${filter?'没找到匹配的氛围组':'新建氛围组或导入参考图'}</p>`;
    const byId=new Map(pictures().map(v=>[String(v.id),v]));
    for(const el of $('#vc').querySelectorAll('[data-cover], [data-vibe] i'))thumb(el,byId.get(el.dataset.cover||el.parentElement.dataset.vibe));
    const bar=$('#vb');bar.hidden=!chosen.length;
    bar.innerHTML=`<span>已选 ${chosen.length} 张</span><button id="vClear">清空</button><button class="pbtn" id="vGo">去生图</button>`;
    $('#vClear').onclick=()=>{D().vibeActive=null;A().vibeIds=[];refresh();};
    $('#vGo').onclick=()=>tab('gen');
}
function edit(v){
    const from=groups().find(g=>g.vibes.includes(v)), root=$('#editor');
    root.innerHTML=`<div id="vEdit">
        <header><h2>调整参考图</h2><button id="vs">保存</button></header>
        <div id="vPreview"></div>
        <section><label>${ico('edit',21)}名称<input id="vn" value="${esc(label(v))}"></label>
        <label class="vSelect">${ico('layers',21)}分组<span>${esc(from.name)}</span>${ico('down',16)}<select id="vm" aria-label="分组">${groups().map(g=>`<option value="${esc(g.id)}" ${g===from?'selected':''}>${esc(g.name)}</option>`).join('')}</select></label></section>
        <section class="vSliders">${[['strength','参考强度',.6],['info','信息提取',1]].map(([k,t,d])=>`<div class="vSlider">
          <label for="v-${k}">${t}</label><input class="vValue" aria-label="${t}数值" type="number" min="0" max="1" step=".01" inputmode="decimal">
          <input type="range" min="0" max="1" step=".01" id="v-${k}" value="${Number(v[k]??d)}"></div>`).join('')}</section>
        <button id="vd">${ico('trash',21)}删除参考图</button></div>`;
    $('#vm').onchange=e=>root.querySelector('.vSelect span').textContent=e.target.selectedOptions[0].textContent;
    thumb($('#vPreview'),v,true);
    root.querySelectorAll('[type=range]').forEach(b=>{
        const field=b.previousElementSibling;
        const update=()=>b.style.setProperty('--fill',(Number(b.value)*100)+'%');
        b.oninput=()=>{field.value=Number(b.value).toFixed(2);update();};
        field.onfocus=()=>field.select();
        field.oninput=()=>{if(field.value!==''){b.value=field.value;update();}};
        field.onblur=()=>b.oninput();
        b.oninput();
        if(b.id==='v-info'&&!db.canResolve(v.path)){
            b.disabled=field.disabled=true;
            b.parentElement.insertAdjacentHTML('beforeend','<small>仅保留原提取值</small>');
        }
    });
    const opener=document.activeElement;
    openSheet('editor');$('#sh-editor').scrollTop=0;
    $('#sh-editor').addEventListener('closed',()=>requestAnimationFrame(()=>{
        if(document.querySelector('.sheet.on'))return;
        const target=opener?.isConnected?opener:[...document.querySelectorAll('[data-adjust]')].find(b=>b.dataset.adjust===v.id);
        target?.focus({preventScroll:true});
    }),{once:true});
    $('#vs').onclick=()=>{
        const to=groups().find(g=>g.id===$('#vm').value);
        const info=+$('#v-info').value;
        if(info!==Number(v.info??1)){
            if(!v.path)return toast('没有原图，不能重新编码');
            v.originalInfo??=Number(v.info??1);
        }
        if(to && to!==from){to.vibes.push(v);from.vibes.splice(from.vibes.indexOf(v),1);}
        Object.assign(v,{info,name:$('#vn').value.trim()===label(v)?v.name:$('#vn').value.trim(),strength:+$('#v-strength').value});
        group=to?.id&&group?to.id:group;closeSheet();refresh();
    };
    $('#vd').onclick=async()=>{
        if(!await ask({title:'删掉这张氛围？',ok:'删除',danger:true}))return;
        const at=from.vibes.indexOf(v),old=ids().slice();
        from.vibes.splice(at,1);A().vibeIds=old.filter(k=>k!==v.id);refresh();
        toast('已移除参考图',{action:'撤销',onAction:()=>{from.vibes.splice(at,0,v);A().vibeIds=old;refresh();}});
    };
}
function groupEdit(id){
    const g=groups().find(g=>g.id===id);if(!g||g.loose)return;
    $('#editor').innerHTML=`<div id="vEdit"><header><h2>编辑分组</h2><button id="vGroupSave">保存</button></header>
      <section><label>${ico('layers',21)}组名<input id="vGroupName" value="${esc(g.name)}"></label></section>
      <button id="vd">${ico('trash',21)}删除分组</button><p>删除后可撤销，原始相册不受影响。</p></div>`;
    openSheet('editor');
    $('#vGroupSave').onclick=()=>{g.name=$('#vGroupName').value.trim()||g.name;closeSheet();refresh();};
    $('#vd').onclick=async()=>{
        if(!await ask({title:'删除「'+g.name+'」？',desc:'同时移除组内 '+g.vibes.length+' 张参考图，不影响手机相册。',danger:true,ok:'删除'}))return;
        const key=Object.keys(D().vibeGroups).find(k=>D().vibeGroups[k]===g);
        const old=ids().slice(),removed=new Set(g.vibes.map(v=>v.id));
        A().vibeIds=old.filter(id=>!removed.has(id));delete D().vibeGroups[key];group='';refresh();
        toast('已删除氛围组',{action:'撤销',onAction:()=>{D().vibeGroups[key]=g;A().vibeIds=old;refresh();}});
    };
}
function quickVibe(){
    const root=$('#sh-vibeQuick');
    const draw=()=>{
        const y=root.scrollTop,gs=groups().filter(g=>g.vibes.length);
        root.innerHTML=`<header><b>氛围</b><button data-done>完成</button></header>
        ${ids().length&&!key(currentModel())?'<button class="vModel" data-switch>氛围需使用 NAI 4 或 4.5<strong>选择模型</strong></button>':''}
        <div class="vibeActions"><label>${ico('plus',18)}从相册添加<input id="quickVibeFile" type="file" accept="image/*" multiple hidden></label>
        ${ids().length?'<button data-off>清除选择</button>':''}</div>
        ${gs.map((g,j)=>`<section><h3>${esc(g.loose?'单张参考':g.name||'未命名组')}${g.loose?'':`<button data-set="${j}" aria-pressed="${g===fullGroup()}">${g===fullGroup()?'已选整组':'使用整组'}</button>`}</h3>
        <div class="quickRefs">${g.vibes.map((v,i)=>`<button data-ref-index="${j}:${i}" aria-pressed="${ids().includes(v.id)}"><i>${ico('layers',24)}</i><span>${esc(label(v))}</span>${ids().includes(v.id)?ico('check',18):''}</button>`).join('')}</div></section>`).join('')}
        <button class="vManage" data-manage>管理氛围组 ${ico('go',16)}</button>`;
        for(const b of root.querySelectorAll('[data-ref-index]')){
            const [j,i]=b.dataset.refIndex.split(':');
            thumb(b.firstElementChild,gs[j].vibes[i]);
        }
        root.scrollTop=y;
        root.onclick=e=>{
            const b=e.target.closest('button');if(!b)return;
            if(b.hasAttribute('data-switch')){closeSheet();$('#modelBtn').click();return;}
            if(b.hasAttribute('data-done'))return closeSheet();
            if(b.hasAttribute('data-manage')){closeSheet();tab('vibe');return;}
            if(b.dataset.set!=null)choose(gs[b.dataset.set]);
            else{
                D().vibeActive=null;
                if(b.dataset.refIndex){
                    const [j,i]=b.dataset.refIndex.split(':'),id=gs[j].vibes[i].id;
                    A().vibeIds=ids().includes(id)?ids().filter(k=>k!==id):[...ids(),id];
                }else A().vibeIds=[];
                refresh();
            }
            draw();
        };
        $('#quickVibeFile').onchange=async e=>{
            const files=[...e.target.files];
            for(const file of files){
                try{
                    const {path}=await db.putImage(file);
                    const v={id:M.uid('v'),name:file.name.replace(/\.[^.]+$/,''),path,strength:.6,info:1};
                    loose().vibes.push(v);D().vibeActive=null;ids().push(v.id);
                }catch(err){toast(errText(err));}
            }
            refresh();draw();
        };
    };
    openSheet('vibeQuick');draw();root.scrollTop=0;
}
export function initVibes(){
    hydrate();if(!A().vibeIds)syncGroup();else D().vibeActive=fullGroup()?.id||null;onTab.vibe=()=>{if(!groups().some(g=>g.id===group))group='';render();};$('#entVibe').onclick=quickVibe;
    $('#vq').oninput=e=>{filter=e.target.value.trim().toLowerCase();render();};
    let adding='';
    $('#vg').onclick=e=>{if(e.target.closest('#newVibe')){adding='';$('#vf').click();}};
    $('#vf').addEventListener('cancel',()=>adding='');
    $('#vf').onchange=async e=>{
        const files=[...e.target.files];e.target.value='';if(!files.length)return;
        let target=adding&&groups().find(g=>g.id===adding);adding="";const fresh=!target;
        if(!target){
            const name=await ask({title:'新建氛围组',input:'氛围组 '+(groups().filter(g=>!g.loose).length+1),ok:'导入'});
            if(!name?.trim())return;
            target=add(name.trim());
        }
        group=target.id;
        for(const file of files){
            try{
                const {path}=await db.putImage(file);
                target.vibes.push({id:M.uid('v'),name:file.name.replace(/\.[^.]+$/,'').replace(/^(?:\d+-)?\d{8,}$/,'氛围 '+(pictures().length+1)),path,strength:.6,info:1});
                save();
            }catch(error){toast(errText(error));}
        }
        if(fresh&&!target.vibes.length){delete D().vibeGroups[target.id];group='';}
        filter=$('#vq').value='';refresh();
    };
    $('#vc').onclick=e=>{
        const btn=e.target.closest('button');if(!btn)return;
        const gid=btn.dataset.useGroup||btn.dataset.group||btn.dataset.add;
        if(gid){
            const g=groups().find(x=>x.id===gid);
            if(btn.dataset.add){adding=gid;$('#vf').click();return;}
            if(btn.dataset.useGroup&&!g.loose&&g.vibes.length)return choose(g);
            group=group===gid?'':gid;render();
            if(group)$('#vc [data-add]')?.scrollIntoView({block:'nearest'});
            return;
        }
        const groupBtn=e.target.closest('[data-group-edit]');if(groupBtn)return groupEdit(groupBtn.dataset.groupEdit);
        const adjust=e.target.closest('[data-adjust]');if(adjust)return edit(selected([adjust.dataset.adjust])[0]);
        const k=e.target.closest('[data-vibe]')?.dataset.vibe;if(!k)return;
        D().vibeActive=null;A().vibeIds=ids().includes(k)?ids().filter(id=>id!==k):[...ids(),k];refresh();
    };
    longPress($('#vc'),'[data-vibe]',(_,b)=>edit(selected([b.dataset.vibe])[0]));
}

const key=m=>m.includes('diffusion-4')?'v'+m.split('diffusion-')[1].replace('-full','full').replace(/-curated.*/,'curated'):'';
const cacheId=(v,m)=>key(m)+':'+Number(v.info??1);
function cached(v,m){
    return v.appEncodings?.[cacheId(v,m)] || (Number(v.originalInfo??v.info??1)===Number(v.info??1) &&
        (v.encodings?.[key(m)]||v.encoded?.[key(m)]||v.encoded?.[m]));
}
const toneSources=new Map();
function withTone(vs,p){
    if(!p?.vibe||!p.path)return vs;
    if(!toneSources.has(p.path))toneSources.set(p.path,{name:'色调',path:p.path,strength:.5,info:.15});
    return [toneSources.get(p.path),...vs.filter(v=>v.path!==p.path)];
}
export function vibeCost(m,free,p){
    const vs=withTone(selected(),p);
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
    let vs=withTone(selected(snap.vibes||[]),snap.palette);if(!vs.length)return null;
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
