import {A,save,toast,esc,$,openSheet,closeSheet,errText} from './ui.js';
import {G,renderGen} from './app.js';
const valid=c=>/^#[a-f\d]{6}$/i.test(c);
const rgb=c=>c.slice(1).match(/../g).map(n=>parseInt(n,16));
const hex=c=>'#'+c.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('').toUpperCase();
const dist=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;

export function extract(source){
    const c=document.createElement('canvas'),k=Math.min(1,128/Math.max(source.width,source.height));
    c.width=Math.max(1,Math.round(source.width*k));c.height=Math.max(1,Math.round(source.height*k));
    const x=c.getContext('2d');x.drawImage(source,0,0,c.width,c.height);
    const pixels=x.getImageData(0,0,c.width,c.height).data,bins=new Map();
    for(let i=0;i<pixels.length;i+=4){
        if(pixels[i+3]<128)continue;
        const key=(pixels[i]>>4)*256+(pixels[i+1]>>4)*16+(pixels[i+2]>>4);
        const row=bins.get(key)||[0,0,0,0];
        for(let j=0;j<3;j++)row[j]+=pixels[i+j];
        row[3]++;bins.set(key,row);
    }
    const pool=[...bins.values()].map(a=>({n:a[3],v:a.slice(0,3).map(t=>t/a[3])})).sort((a,b)=>b.n-a.n);
    if(!pool.length)return [];
    const centers=[pool[0].v];
    while(centers.length<8){
        let best=0,next;
        for(const p of pool){
            const d=Math.min(...centers.map(t=>dist(t,p.v)));
            if(d<32**2)continue;
            const weight=d*Math.sqrt(p.n);
            if(weight>best){next=p.v;best=weight;}
        }
        if(!next)break;centers.push(next);
    }
    let groups;
    for(let i=0;i<7;i++){
        groups=centers.map(()=>[0,0,0,0]);
        for(const p of pool){
            const ds=centers.map(t=>dist(p.v,t)),row=groups[ds.indexOf(Math.min(...ds))];
            for(let j=0;j<3;j++)row[j]+=p.v[j]*p.n;
            row[3]+=p.n;
        }
        groups.forEach((r,j)=>{if(r[3])centers[j]=r.slice(0,3).map(t=>t/r[3]);});
    }
    return centers.map((v,i)=>({v,n:groups[i][3]})).sort((a,b)=>b.n-a.n).filter(p=>p.n).map(p=>hex(p.v));
}
export function keepPalette(name,colors,apply=false){
    colors=[...new Set(colors.filter(valid).map(s=>s.toUpperCase()))];
    if(!colors.length)return;
    const list=A().brush.palettes,old=list.find(p=>p.colors.join()===colors.join());
    const p=old||{name:name.replace(/\.[a-z0-9]+$/i,''),colors};
    if(!old)list.unshift(p);
    if(apply)G().palette={...p,colors:[...colors],amount:30};
    save();renderGen();return p;
}
export async function importColors(file,apply=true){
    let colors=[];
    if(file.type.startsWith('image/')){
        const im=await createImageBitmap(file);
        try{colors=extract(im);}finally{im.close();}
    }else{
        const text=await file.text();colors=text.match(/#[a-f0-9]{6}\b/gi)||[];
        if(!colors.length)for(const m of text.matchAll(/^\s*(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})/gm))colors.push(hex(m.slice(1).map(Number)));
    }
    const p=keepPalette(file.name,colors,apply);
    if(!p)throw Error('没读到颜色');
    return p;
}
function describe(code){
    const [r,g,b]=rgb(code),hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
    if(hi<28)return 'black';
    if(d<18)return hi>230?'white':hi<100?'charcoal gray':'gray';
    const hue=(360+60*(hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d))%360;
    const name=['red','orange','yellow','lime green','green','jade green','cyan','azure','blue','violet','purple','pink'][Math.round(hue/30)%12];
    return (hi<130?'dark ':d/hi<.38?'pastel ':'')+name;
}
export function palettePrompt(p){
    const names=[...new Set((p?.colors||[]).filter(valid).map(describe))].slice(0,4);
    return names.length?'limited color palette, '+names.join(' and ')+' color scheme':'';
}
// 按明度匹配色卡，保留原图的亮暗层次。
export function tone(data,p){
    const lum=([r,g,b])=>.299*r+.587*g+.114*b;
    const colors=p.colors.filter(valid).slice(0,16).map(rgb);
    if(!colors.length)return;
    const table=Array.from({length:256},(_,n)=>{
        let total=0;const channels=[0,0,0];
        colors.forEach((v,i)=>{
            const y=lum(v),weight=Math.exp(-((n-y)**2)/2200)/(1+i*.2);
            for(let j=0;j<3;j++)channels[j]+=(v[j]-y+.16*(y-n))*weight;
            total+=weight;
        });
        return channels.map(v=>v/total*p.amount/100);
    });
    for(let i=0;i<data.length;i+=4){
        const y=Math.round(.299*data[i]+.587*data[i+1]+.114*data[i+2]);
        for(let j=0;j<3;j++)data[i+j]+=table[y][j]+(y-data[i+j])*p.amount/100;
    }
}
export async function grade(url,p){
    if(!p?.amount)return url;
    const im=new Image();im.src=url;await im.decode();
    const c=document.createElement('canvas');c.width=im.width;c.height=im.height;
    const x=c.getContext('2d');x.drawImage(im,0,0);
    const img=x.getImageData(0,0,c.width,c.height);tone(img.data,p);x.putImageData(img,0,0);
    return c.toDataURL();
}
export const strip=colors=>colors.filter(valid).slice(0,12).map(c=>`<i style="background:${c}"></i>`).join('');
export function initPalette(){
    $('#genPalette').onclick=panel;
    function panel(){
        const el=$('#editor'),list=A().brush.palettes,p=G().palette;
        el.innerHTML=`<h2>生图配色<label>＋ 导图<input id="genColors" hidden type="file" accept="image/*,.gpl,.txt,.json"></label></h2>
        ${p?`<div class="spectrum">${strip(p.colors)}</div><label>叠色<input id="tint" type="range" min="0" max="100" value="${p.amount}"><output>${p.amount}%</output></label><p class="sub">0% 只发配色提示词。调高会在出图后按色卡调色。</p><button class="brushAction" id="paletteOff">关闭配色</button>`:'<p>导入图片提取主色，或从下方选择色卡</p>'}
        <div id="schemes">${list.map((a,i)=>`<button data-palette="${i}"><span>${p?.colors.join()===a.colors.join()?'✓ ':''}${esc(a.name)}</span><span class="spectrum">${strip(a.colors)}</span></button>`).join('')}</div>
        <button class="prim" id="schemeDone">完成</button>`;
        openSheet('editor');
        $('#schemeDone').onclick=closeSheet;
        const change=()=>{save();renderGen();panel();};
        if(p){
            $('#paletteOff').onclick=()=>{delete G().palette;change();};
            $('#tint').oninput=e=>{p.amount=+e.target.value;e.target.nextElementSibling.value=p.amount+'%';save();};
        }
        $('#genColors').onchange=async e=>{
            try{if(e.target.files[0]){await importColors(e.target.files[0]);panel();}}catch(e){toast(errText(e));}
        };
        $('#schemes').onclick=e=>{const b=e.target.closest('[data-palette]');if(b){G().palette={...list[b.dataset.palette],amount:p?.amount??30};change();}};
    }
}
