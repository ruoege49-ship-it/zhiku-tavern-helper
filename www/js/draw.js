import {$,A,save,toast,errText,esc,db,ask,onPage,back,push,openSheet,closeSheet} from './ui.js';
import {ico} from './kit.js';
import {G,sizeOf,setPos,placeRef,generate} from './app.js';
import * as AI from './lib/ai.js';

const basic=['#1E1B18','#7A7570','#FFFFFF','#D94A3A','#F0913A','#F2D04B','#5BAA5E','#4A86D9','#8A5BD1','#F4C8B0','#8B5A3C','#F2A6C0'];
const tools=['铅笔','马克笔','软笔','橡皮','文字','颜色'];
const paths=['M4 20l5-1L20 8l-4-4L5 15zM13 7l4 4','M3 21h9M6 16L16 4l4 4-10 10zM5 19l3-2','M9 15L18 4q4-2 2 2L11 17M10 16Q4 12 3 21q9 0 7-5','M9 20l-6-6L14 3l7 7-10 10H9M8 9l7 7M10 20h11','M5 7V4h14v3M12 4v16M8 20h8'];
const hex=rgb=>'#'+[...rgb].slice(0,3).map(n=>Math.round(n).toString(16).padStart(2,'0')).join('').toUpperCase();
const valid=c=>/^#[0-9a-f]{6}$/i.test(c);
function hsv(h,s,v){
    return [5,3,1].map(n=>{const k=(n+h/60)%6;return 255*v*(1-s*Math.max(0,Math.min(k,4-k,1)));});
}
const clamp=x=>Math.max(0,Math.min(1,x));
export function initDraw(){
    const stage=$('#dwStage'),c=$('#dwCanvas'),x=c.getContext('2d',{willReadFrequently:true});
    const brush=()=>A().brush||={sizes:[12,32,12,32,32],color:basic[0],recent:[],palettes:[]};
    let cfg=brush();
    const pts=new Map(),undo=[],redo=[];
    let mode=0,z=1,tx=0,ty=0,gesture,stroke,picking=false,draftKey,timer;
    const px=()=>cfg.sizes[mode];
    const snapshot=()=>x.getImageData(0,0,c.width,c.height);
    const remember=()=>{undo.push(snapshot());if(undo.length>Math.min(30,Math.max(2,Math.floor(16000000/(c.width*c.height)))))undo.shift();redo.length=0;};
    const persist=()=>{
        clearTimeout(timer);
        timer=0;
        db.kvSet(draftKey,{w:c.width,h:c.height,url:c.toDataURL()}).catch(e=>toast(errText(e)));
    };
    function changed(){
        $('#dwUndo').disabled=!undo.length;$('#dwRedo').disabled=!redo.length;
        clearTimeout(timer);timer=setTimeout(persist,250);
    }
    function paintTools(){
        $('#tools').innerHTML=tools.map((t,i)=>`<button data-tool="${i}" class="${mode===i?'chosen':''}">${i===5?`<i style="background:${cfg.color}"></i>`:`<svg class="i" width="20" height="20" viewBox="0 0 24 24"><path d="${paths[i]}"/></svg>`}${t}</button>`).join('');
        $('#dwSize').value=Math.sqrt((px()-1)/119)*100;
        $('#pixels').textContent=px()+' px';
        $('#dot').style.cssText=`--px:${px()}px;color:${mode===3?'var(--sub)':cfg.color}`;
        save();
    }
    function position(){
        const lim=(offset,over)=>Math.sign(offset)*Math.min(Math.abs(offset),Math.max(0,over/2));
        tx=lim(tx,c.clientWidth*z-stage.clientWidth);ty=lim(ty,c.clientHeight*z-stage.clientHeight);
        c.style.transform=`translate(${tx}px,${ty}px) scale(${z})`;
        $('#zoom').textContent='双指缩放 '+Math.round(z*100)+'%';
    }
    new ResizeObserver(()=>{
        const k=Math.min((stage.clientWidth-16)/c.width,(stage.clientHeight-8)/c.height);
        if(k<=0)return;
        c.style.width=k*c.width+'px';c.style.height=k*c.height+'px';position();
    }).observe(stage);
    onPage.draw=async()=>{
        cfg=brush();if(timer)persist();
        const [w,h]=sizeOf(),k=Math.min(1,1536/Math.max(w,h));
        c.width=Math.round(w*k);c.height=Math.round(h*k);z=1;tx=ty=0;undo.length=redo.length=0;
        stage.style.pointerEvents='none';picking=false;
        draftKey='drawDraft:'+w+'x'+h;
        x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
        const scale=Math.min((stage.clientWidth-16)/c.width,(stage.clientHeight-8)/c.height);
        c.style.width=c.width*scale+'px';c.style.height=c.height*scale+'px';position();
        try{
            const d=await db.kvGet(draftKey)||await db.kvGet('drawDraft');
            if(d?.url&&Math.abs(d.w/d.h-w/h)<.002){
                const im=new Image();im.src=d.url;await im.decode();x.drawImage(im,0,0,c.width,c.height);
            }
        }catch(e){toast('草稿读取失败');}finally{stage.style.pointerEvents='';}
        $('#dwUndo').disabled=$('#dwRedo').disabled=true;
        $('#dwPos').value=G().pos;
        $('#phrases').innerHTML=(A().snips||[]).map((s,i)=>`<button data-snip="${i}">${esc(s.n)}</button>`).join('')+'<button id="addPhrase">＋ 快捷词</button>';
        paintTools();
    };
    $('#phrases').onclick=async e=>{
        let t=A().snips?.[e.target.dataset.snip]?.t;
        if(e.target.id==='addPhrase'){
            t=await ask({title:'快捷词',input:'',ok:'存下'});if(t){(A().snips||=[]).push({id:crypto.randomUUID(),n:t,t});save();e.target.insertAdjacentHTML('beforebegin',`<button data-snip="${A().snips.length-1}">${esc(t)}</button>`);}
        }
        if(t)$('#dwPos').value=[$('#dwPos').value,t].filter(Boolean).join(', ');
    };
    $('#follow').oninput=e=>$('#followVal').textContent=(e.target.value/100).toFixed(2);
    async function apply(run){
        const im=await db.putImage(c.toDataURL());persist();
        if(!await placeRef(im.path,true,+$('#follow').value/100))return;
        if(G().pos!==$('#dwPos').value)setPos($('#dwPos').value);
        back();if(run)generate();
    }
    $('#dwUse').onclick=()=>apply(false).catch(e=>toast(errText(e)));
    $('#dwGo').onclick=()=>apply(true).catch(e=>toast(errText(e)));
    $('#dwSize').oninput=e=>{cfg.sizes[mode]=Math.round(1+119*(e.target.value/100)**2);paintTools();};
    $('#sizes').onclick=e=>{if(e.target.dataset.px){cfg.sizes[mode]=+e.target.dataset.px;paintTools();}};
    $('#tools').onclick=e=>{
        const i=e.target.closest('button')?.dataset.tool;if(i==null)return;
        if(+i===5)return colors(c,cfg,paintTools,()=>{picking=true;toast('点画面吸色');});
        mode=+i;paintTools();
    };
    function step(from,to){if(!from.length)return;to.push(snapshot());x.putImageData(from.pop(),0,0);changed();}
    $('#dwUndo').onclick=()=>step(undo,redo);$('#dwRedo').onclick=()=>step(redo,undo);
    $('#dwClear').onclick=async()=>{if(await ask({title:'清空这张？',ok:'清空',danger:true})){remember();x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);changed();}};
    function point(e){
        const r=c.getBoundingClientRect(),k=c.width/r.width;
        return [(e.clientX-r.left)*k,(e.clientY-r.top)*k,k];
    }
    function pair(){
        const [a,b]=pts.values();
        return {d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1,x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2};
    }
    function line(e){
        const [a,b,k]=point(e);
        x.save();x.lineCap=x.lineJoin='round';x.lineWidth=px()*k;x.strokeStyle=mode===3?'white':cfg.color;
        if(mode===1||mode===2){
            x.putImageData(undo.at(-1),0,0);
            if(mode===1)x.globalAlpha=.45;else x.filter='blur('+px()*k*.24+'px)';
        }else{x.beginPath();x.moveTo(...stroke);}
        x.lineTo(a+.001,b);x.stroke();x.restore();stroke=[a,b];
    }
    stage.onpointerdown=async e=>{
        stage.setPointerCapture(e.pointerId);pts.set(e.pointerId,e);
        if(pts.size===2){
            if(stroke){x.putImageData(undo.pop(),0,0);stroke=null;}
            gesture={...pair(),z,tx,ty};return;
        }
        if(pts.size!==1||e.target!==c)return;
        const [a,b,k]=point(e);
        if(picking){cfg.color=hex(x.getImageData(a,b,1,1).data);picking=false;paintTools();return;}
        if(mode===4){
            const t=await ask({title:'写在画面上',input:'',ok:'写上'});
            if(t){remember();x.fillStyle=cfg.color;x.font=px()*k+'px "Noto Sans SC",sans-serif';x.fillText(t,a,b);changed();}
            return;
        }
        remember();stroke=[a,b];x.beginPath();x.moveTo(a,b);line(e);
        if(mode!==3){cfg.recent=[cfg.color,...cfg.recent.filter(v=>v!==cfg.color)].slice(0,8);save();}
    };
    stage.onpointermove=e=>{
        if(!pts.has(e.pointerId))return;pts.set(e.pointerId,e);
        if(pts.size===2){
            const p=pair();z=Math.max(1,Math.min(5,gesture.z*p.d/gesture.d));
            tx=gesture.tx+p.x-gesture.x;ty=gesture.ty+p.y-gesture.y;position();
        }else if(stroke)line(e);
    };
    stage.onpointerup=stage.onpointercancel=e=>{pts.delete(e.pointerId);if(stroke){stroke=null;changed();}};
    window.addEventListener('pagehide',()=>{if(timer)persist();});
}

function colors(canvas,cfg,refresh,drop){
    const root=$('#editor');
    root.innerHTML=`<div class="rowc gap8"><i id="sample"></i><div class="flex1"><b>选颜色</b><input id="hex" maxlength="7"></div><button id="drop">${ico('pen',16)} 吸色</button></div>
    <canvas width="480" height="480" id="wheel"></canvas>
    <h3>最近用过</h3><div id="recent"></div>
    <h3>色卡<label>${ico('img',16)} 导入色卡<input hidden type="file" id="paletteFile" accept=".json,.txt,.gpl,image/*"></label></h3><div id="palettes"></div>
    <h3>AI 配色<button id="analyze">${ico('refresh',16)} 重新看</button></h3><div id="suggest"></div>`;
    openSheet('editor');
    const wheel=$('#wheel'),ctx=wheel.getContext('2d'), field=$('#hex');
    let h=0,s=0,v=1,drag;
    const swatches=arr=>arr.filter(valid).map(col=>`<button data-col="${col}" style="background:${col}" aria-label="${col}"></button>`).join('');
    function palettes(){
        $('#recent').innerHTML=swatches(cfg.recent.length?cfg.recent:[cfg.color]);
        $('#palettes').innerHTML=[{name:'基本',colors:basic},...cfg.palettes].map(p=>`<div>${swatches(p.colors)}<small>${esc(p.name)}</small></div>`).join('');
    }
    palettes();
    function paint(){
        cfg.color=field.value=hex(hsv(h,s,v));$('#sample').style.background=cfg.color;refresh();
        ctx.clearRect(0,0,480,480);
        for(let i=0;i<720;i++){
            ctx.beginPath();ctx.strokeStyle=hex(hsv(i/2,1,1));ctx.lineWidth=44;
            ctx.arc(240,240,210,i*Math.PI/360,(i+2)*Math.PI/360);ctx.stroke();
        }
        const img=ctx.createImageData(240,240);
        for(let i=0;i<240;i++)for(let j=0;j<240;j++)img.data.set([...hsv(h,i/239,1-j/239),255],(j*240+i)*4);
        ctx.putImageData(img,120,120);
        for(const [a,b] of [[240+210*Math.cos(h*Math.PI/180),240+210*Math.sin(h*Math.PI/180)],[120+s*239,120+(1-v)*239]]){
            ctx.beginPath();ctx.arc(a,b,17,0,Math.PI*2);ctx.strokeStyle='#555';ctx.lineWidth=6;ctx.stroke();ctx.strokeStyle='white';ctx.lineWidth=4;ctx.stroke();
        }
    }
    function select(color){
        if(!valid(color))return toast('请输入六位十六进制颜色');
        const [r,g,b]=color.slice(1).match(/../g).map(t=>parseInt(t,16)/255);
        v=Math.max(r,g,b);const d=v-Math.min(r,g,b);s=v?d/v:0;
        if(d)h=(360+60*(v===r?(g-b)/d:v===g?2+(b-r)/d:4+(r-g)/d))%360;
        paint();
    }
    select(cfg.color);
    field.onchange=()=>select('#'+field.value.replace(/^#/,''));
    function adjust(e){
        const a=e.offsetX*480/wheel.clientWidth-240,b=e.offsetY*480/wheel.clientHeight-240;
        if(!drag)drag=Math.hypot(a,b)>176?'h':'sv';
        if(drag==='h')h=(360+Math.atan2(b,a)*180/Math.PI)%360;
        else{s=clamp((a+120)/240);v=clamp((120-b)/240);}
        paint();
    }
    wheel.onpointerdown=e=>{wheel.setPointerCapture(e.pointerId);adjust(e);};
    wheel.onpointermove=e=>{if(drag)adjust(e);};
    wheel.onpointerup=wheel.onpointercancel=()=>drag=null;
    $('#drop').onclick=()=>{closeSheet();drop();};
    for(const box of [$('#recent'),$('#palettes'),$('#suggest')])box.onclick=e=>{const col=e.target.closest('[data-col]')?.dataset.col;if(col)select(col);};
    $('#paletteFile').onchange=async e=>{
        const file=e.target.files[0];if(!file)return;
        try{
            let colors=[];
            if(file.type.startsWith('image/')){
                const im=await createImageBitmap(file),c=document.createElement('canvas');c.width=6;c.height=2;
                const x=c.getContext('2d');x.drawImage(im,0,0,6,2);im.close();
                for(let i=0;i<12;i++)colors.push(hex(x.getImageData(i%6,Math.floor(i/6),1,1).data));
            }else{
                const text=await file.text();colors=text.match(/#[a-f0-9]{6}\b/gi)||[];
                if(!colors.length)for(const m of text.matchAll(/^\s*(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})/gm))colors.push(hex(m.slice(1).map(Number)));
            }
            colors=[...new Set(colors.filter(valid))];if(!colors.length)return toast('没读到颜色');
            cfg.palettes.unshift({name:file.name,colors});save();palettes();
        }catch(e){toast(errText(e));}
    };
    $('#analyze').onclick=async e=>{
        const b=e.currentTarget,box=$('#suggest');b.disabled=true;
        try{
            if(!AI.currentApi()?.key)throw Error('missing key');
            const raw=await AI.askVision('只输出 JSON，给出四种颜色和中文用途，格式 {"colors":[{"hex":"#112233","use":"头发"}]}','给当前草图配色',canvas.toDataURL(),{fn:'color'});
            const rows=AI.pickJson(raw).colors?.filter(r=>valid(r?.hex)&&r.use).slice(0,4);
            if(rows?.length!==4)throw Error('没读到四种颜色');
            box.innerHTML=rows.map(r=>`<button data-col="${r.hex}"><i style="background:${r.hex}"></i>${esc(r.use)}<small>${r.hex}</small></button>`).join('');
        }catch(e){
            if([401,403].includes(e.status)||/missing key/i.test(e.message))toast('AI 配色需要先填接口 key',{action:'去填',actionIcon:'key',onAction:()=>push('preset')});
            else toast('配色失败，请检查接口是否支持读图');
        }finally{b.disabled=false;}
    };
}
