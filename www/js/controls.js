import {editTags,renderLib} from './lib.js';
import {isBlocked,blockSheet,unblock} from './extra.js';
import {exportImage,editWatermark} from './watermark.js';
import { $,D,A,save,toast,errText,db,saveFile,onPage,back,dayLabel,openSheet,closeSheet,pick,ask,longPress,esc,M } from './ui.js';
import {ico} from './kit.js';
import {currentModel,renderGen,genderOf} from './app.js';
import {naiCfg,UCPS} from './settings.js';
import {MODELS,SAMPLERS} from './lib/nai.js';

export function initControls(){
    const box=$('#models');
    $('#modelBtn').onclick=()=>{
        const hints={'5 Full':'最新，默认','5 Curated':'画面更干净','4.5 Full':'能用角色参考','Anime 3':'免费 Opus 不扣点'};
        const list=MODELS.filter(x=>!x[1].endsWith(' 4 Curated')||x[0]===currentModel())
            .sort((a,b)=>parseFloat(b[1].split(' ')[2])-parseFloat(a[1].split(' ')[2])||0);
        box.innerHTML=list.map(([id,label])=>{
            const name=label.replace('NAI Diffusion ','');
            return `<button data-model="${id}" class="${currentModel()===id?'chosen':''}"><span>NAI ${name.replace('Anime ','')}<small>${hints[name]||''}</small></span>${currentModel()===id?ico('check',16):''}</button>`;
        }).join('')+`<button class="chosen">${ico('sliders',16)} 采样 / CFG / 种子</button>`;
        box.hidden=!box.hidden;
    };
    document.addEventListener('pointerdown',e=>{if(!e.target.closest('#modelBtn,#models'))box.hidden=true;});
    box.onclick=e=>{
        const b=e.target.closest('button');if(!b)return;
        box.hidden=true;
        if(!b.dataset.model)return openSheet('params');
        A().gen.model=b.dataset.model;save();renderGen();
    };
}

export function tuning(sync){
    const s=naiCfg(), root=$('#tuning');
    const fields=[
        ['novelai_sampler','采样',SAMPLERS],['UCP_novelai','负面预设',UCPS],
        ['nai3Scale','CFG',null,.1,30],['cfg_rescale','CFG 修正',null,0,1],
        ['novelai_seed','种子（0 随机）',null,0,4294967295],
        ['AQT_novelai','自动加质量词',[['on','开'],['','关']]],
        ['nai3Variety','多样性加强',[['true','开'],['false','关']]],
        ['naiRetry','限流时自动重试',[0,1,2,3].map(n=>[String(n),n+' 次'])]
    ];
    root.innerHTML=fields.map(([k,t,opts,min,max],i)=>{
        const v=String(s[k]??2);
        return opts?`<button data-field="${i}">${t}<span>${esc(opts.find(o=>o[0]===v)?.[1]||v)} ${ico('go',14)}</span></button>`:
        `<label>${t}<input data-num="${k}" type="number" min="${min}" max="${max}" step="${max>30?1:.01}" value="${esc(v)}"></label>`;
    }).join('')+(s.UCP_novelai==='custom'?`<label>自定义负面<input value="${esc(s.UCP_custom||'')}"></label>`:'');
    root.onchange=e=>{
        const b=e.target,k=b.dataset.num;
        A().nai[k||'UCP_custom']=k?String(Math.max(+b.min,Math.min(+b.max,+b.max>30?Math.round(+b.value):+b.value))):b.value;
        sync();
    };
    root.onclick=async e=>{
        const b=e.target.closest('button');if(!b)return;
        const [k,t,opts]=fields[b.dataset.field],sh=$('#sh-params'),top=sh.scrollTop;
        const v=await pick(t,opts.map(([v,t])=>({v,t})),String(s[k]??2));
        if(v!==undefined)A().nai[k]=v;
        openSheet('params');sh.scrollTop=top;
    };
}

const builtins=[
    ['unknown','未指定','','unknown'],
    ['girl','女','1girl','girl'],['boy','男','1boy','boy'],['futa','futa','1girl, futanari','girl'],
    ['intersex','双性','1other, intersex','other'],['cuntboy','cuntboy','1boy, cuntboy','boy'],
    ['other','无性','1other, androgynous, featureless crotch','other']
].map(([id,name,tags,count])=>({id,name,tags,count}));
const genders=()=>builtins.concat(Array.isArray(D().genders)?D().genders.filter(g=>g?.id && ['girl','boy','other'].includes(g.count)):[]);
export const genderChoice=c=>genders().find(g=>g.id===c.genderId);
export function chooseGender(c,done){
    const root=$('#editor'), list=genders(), id=genderChoice(c)?.id||genderOf(c);
    root.innerHTML=`<h2>性别<small>发送标签</small></h2><div class="gendergrid">${list.map((g,i)=>`<button class="${g.id===id?'chosen':''}" data-g="${i}"><b>${esc(g.name)}</b><small>${esc(g.tags)}</small></button>`).join('')}<button id="addGender">＋ 自定义</button></div><p class="sub ctr">长按编辑自定义性别</p>`;
    openSheet('editor');
    const finish=()=>{closeSheet();save();done();renderGen();};
    const edit=g=>{
        root.innerHTML=`<h2>${g?'修改':'添加'}性别</h2><label>名字<input id="gn" value="${esc(g?.name||'')}"></label><label>标签<input id="gt" value="${esc(g?.tags||'')}"></label><label>人数算<select id="gc"><option value="girl">女</option><option value="boy">男</option><option value="other">其他</option></select></label><button class="pbtn" id="gs">${ico('check',16)}保存</button>${g?'<button id="gd" class="danger">删除</button>':''}`;
        $('#gc').value=g?.count||'girl';
        $('#gs').onclick=()=>{
            const name=$('#gn').value.trim(),tags=$('#gt').value.trim(),count=$('#gc').value;
            if(!name||!tags)return toast('请填写名字和标签');
            if(!g){g={id:M.uid('gender')};(D().genders||=[]).push(g);c.genderId=g.id;}
            Object.assign(g,{name,tags,count});finish();
        };
        if(g)$('#gd').onclick=async()=>{
            if(await ask({title:'删除「'+g.name+'」？',desc:'正在使用的角色会改用对应人数的内置选项',ok:'删除',danger:true})){
                for(const x of Object.values(D().characters))if(x?.genderId===g.id)x.genderId=g.count;
                D().genders=D().genders.filter(x=>x!==g);finish();
            }
        };
    };
    const grid=root.querySelector('.gendergrid');
    grid.onclick=e=>{const b=e.target.closest('[data-g]');if(b){c.genderId=list[b.dataset.g].id;finish();}};
    $('#addGender').onclick=()=>edit();
    longPress(grid,'[data-g]',(_,b)=>{if(+b.dataset.g>=builtins.length)edit(list[b.dataset.g]);});
}

export function viewer(act){
    const root=$('#viewer'),img=$('#vImg'),title=$('#vTitle'),pts=new Map();
    let owner,paths,index,item,path,z,x,y,start,pinch,tap,hold,fade,moved,held,last=0;
    const bar=document.createElement('div');bar.id='viewerQuick';root.append(bar);
    let batch,current;
    function tools(){
        const ref=current?.ref,artist=ref&&M.resolveTicket(D(),ref)?.item;
        root.classList.toggle('batchViewer',!!batch);
        const rows=artist?[
            ['tags','tag','标签'],['fav','heart',artist.fav?'已收藏':'收藏'],
            ['ban',isBlocked(ref)?'undo':'ban',isBlocked(ref)?'移出黑名单':'拉黑'],
            ['note','edit','备注'],['more','more','更多']
        ]:[['album','download','下载'],['grade','palette','调色'],['vibe','layers','氛围'],['artist','edit','调串'],['save','book','例图'],['more','more','更多']];
        bar.innerHTML=rows.map(([id,icon,t])=>`<button data-quick="${id}">${ico(icon,22)}${t}</button>`).join('');
        if(!artist)bar.insertAdjacentHTML('beforeend','<small>AI 重绘可能消耗点数</small>');
        else{
            const tags=(artist.collections||[]).map(id=>D().collections[id]?.name).filter(Boolean);
            if(tags.length){const label=document.createElement('small');label.textContent=tags.join('  ');bar.append(label);}
            bar.querySelector('[data-quick=fav]').setAttribute('aria-pressed',String(!!artist.fav));
        }
    }
    root.addEventListener('artistchange',()=>{if(batch&&root.classList.contains('on'))tools();});
    bar.onpointerdown=e=>{e.stopPropagation();clearTimeout(tap);last=0;};
    bar.onclick=async e=>{
        const b=e.target.closest('button');if(!b||!path)return;
        const ref=current?.ref,artist=ref&&M.resolveTicket(D(),ref)?.item;
        if(artist){
            switch(b.dataset.quick){
            case 'tags':return editTags(ref);
            case 'fav':artist.fav=!artist.fav;save({flush:true});renderLib();return;
            case 'ban':return isBlocked(ref)?unblock(ref):blockSheet(ref);
            case 'note':{
                const note=await ask({title:M.ticketName(D(),ref),input:artist.note||'',placeholder:'画师备注',ok:'保存'});
                if(typeof note==='string'){artist.note=note.trim();save({flush:true});renderLib();}return;
            }
            }
        }
        if(b.dataset.quick==='more')return actions();act(b.dataset.quick,path,item,index===0&&owner);};
    const reveal=()=>{title.style.opacity=1;clearTimeout(fade);if(!batch)fade=setTimeout(()=>title.style.opacity=0,2800);};
    function paint(){
        const k=Math.min(root.clientWidth/img.naturalWidth,root.clientHeight/img.naturalHeight);
        const bound=(v,d)=>Math.sign(v)*Math.min(Math.abs(v),Math.max(0,d/2));
        if(img.naturalWidth){x=bound(x,k*img.naturalWidth*z-root.clientWidth);y=bound(y,k*img.naturalHeight*z-root.clientHeight);}
        bar.hidden=z>1;
        img.style.transform=`translate(${x}px,${y}px) scale(${z})`;
    }
    async function show(i){
        if(batch){
            const list=batch();
            const prev=path,offset=i-index;
            if(prev&&paths[index]===prev&&Number.isInteger(offset)){
                const currentIndex=list.findIndex(j=>j.path===prev);
                if(currentIndex>=0)i=currentIndex+offset;
            }
            paths=list.map(j=>j.path);
            if(!paths[i])return;
            current=list[i];owner=current.ref;
        }
        if(!paths[i])return;
        tools();
        index=i;path=paths[i];root.dataset.path=path;item=D().history.find(h=>db.historyPath(h)===path);z=1;x=y=0;paint();
        title.textContent=[item?.at&&dayLabel(item.at)+' '+new Date(item.at).toTimeString().slice(0,5),item?.artName||(item?.ref&&M.ticketName(D(),item.ref)),(i+1)+' / '+paths.length].filter(Boolean).join('　');
        if(batch){
            title.textContent=(current.ref&&M.resolveTicket(D(),current.ref)?M.ticketName(D(),current.ref):current.label)+'    '+(i+1)+' / '+paths.length;
        }
        reveal();const target=path;img.removeAttribute('src');
        const src=await db.imageUrl(target).catch(()=>'');if(path===target)img.src=src;
    }
    onPage.viewer=arg=>{
        pts.clear();clearTimeout(tap);last=0;
        batch=arg.batch;current=null;index=-1;path=null;owner=arg.owner;paths=batch?batch().map(j=>j.path):owner?[arg.path]:D().history.map(db.historyPath).filter(Boolean);if(!paths.includes(arg.path))paths.unshift(arg.path);
        show(paths.indexOf(arg.path));
    };
    async function actions(){
        if(!root.classList.contains('on'))return;
        moved=true;
        const rows=[['album','download','存到相册'],['i2i','img','拿去垫图'],['inpaint','pen','局部重绘 / 换装'],['again','refresh','再来一张'],['copy','copy','复制提示词'],['save','book','存成例图'],['find','search','找像的画师'],['watermark','pen','水印'],['share','share','分享'],['del','trash','删掉'],['cancel','x','取消']];
        rows.splice(1,0,['comic','layers','加入漫画']);
        if(item?.recipe)rows.splice(1,0,['restore','undo','恢复生图设置']);
        if(item?.projectId&&A().projects?.some(p=>p.id===item.projectId))rows.splice(1,0,['project','layers','继续画']);
        const a=await pick(title.textContent+(item?.sent?.prompt?'\n'+item.sent.prompt.slice(0,55):''),rows.map(([v,ic,t])=>({v,ic,t,danger:v==='del'})));
        if(a==='watermark')return editWatermark(null,img);
        if(a==='share'){
            try{await saveFile('智库_'+Date.now()+'.png',await (await fetch(await exportImage(await db.imageDataUrl(path)))).blob());}catch(e){toast(errText(e));}
        }else if(a && a!=='cancel')act(a,path,item,owner);
    }
    root.addEventListener('leaving',()=>{clearTimeout(hold);clearTimeout(tap);pts.clear();});
    const distance=()=>{const [a,b]=pts.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1;};
    root.oncontextmenu=e=>e.preventDefault();
    root.onpointerdown=e=>{
        clearTimeout(hold);clearTimeout(tap);root.setPointerCapture(e.pointerId);pts.set(e.pointerId,e);
        img.style.transition='none';reveal();
        if(pts.size===1){start={a:e.clientX,b:e.clientY,x,y};held=false;moved=false;hold=setTimeout(()=>{if(pts.size!==1||moved||!root.classList.contains('on'))return;held=true;moved=true;last=0;act('album',path,item,owner);},520);}
        if(pts.size===2){pinch=z/distance();moved=true;}
    };
    root.onpointermove=e=>{
        if(!pts.has(e.pointerId))return;
        pts.set(e.pointerId,e);
        const dx=e.clientX-start.a,dy=e.clientY-start.b;
        if(Math.hypot(dx,dy)>8){clearTimeout(hold);moved=true;}
        if(pts.size===2)z=Math.max(1,Math.min(5,distance()*pinch));
        else if(z>1){x=start.x+dx;y=start.y+dy;}
        paint();
    };
    root.onpointercancel=()=>{clearTimeout(hold);pts.clear();};
    root.onpointerup=e=>{
        clearTimeout(hold);if(!pts.has(e.pointerId))return;
        img.style.transition='';
        if(pts.size>1){pts.clear();return;}
        pts.clear();
        const dx=e.clientX-start.a,dy=e.clientY-start.b;
        if(moved){if(!held&&z===1&&Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy))show(index-Math.sign(dx));return;}
        if(Date.now()-last<290){z=z===1?2.5:1;x=y=0;paint();last=0;}
        else{last=Date.now();tap=setTimeout(()=>{if(root.classList.contains('on'))back();},295);}
    };
}
