import {A,save,toast,esc,$,openSheet,closeSheet,errText} from './ui.js';
import {G,renderGen} from './app.js';
const valid=c=>/^#[a-f\d]{6}$/i.test(c);
const rgb=c=>c.slice(1).match(/../g).map(n=>parseInt(n,16));
const hex=c=>'#'+c.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('').toUpperCase();
const dist=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;

export function extract(source){
    const c=document.createElement('canvas'),k=Math.min(1,128/Math.max(source.width,source.height));
    c.width=Math.max(1,Math.round(source.width*k));c.height=Math.max(1,Math.round(source.height*k));
    const x=c.getContext('2d');x.imageSmoothingEnabled=false;x.drawImage(source,0,0,c.width,c.height);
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
    if(apply)choose(p);
    save();renderGen();return p;
}
export async function importColors(file,apply=true){
    let colors=[];
    if(file.type.startsWith('image/')||/\.(png|jpe?g|webp|gif|avif|bmp)$/i.test(file.name)){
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
    const name=hue>=220&&hue<255?'blue':['red','orange','yellow','lime green','green','jade green','cyan','azure','blue','violet','purple','pink'][Math.round(hue/30)%12];
    return (hi<130?'dark ':d/hi<.38?'pastel ':'')+name;
}
function mainColor(colors){
    return colors.find(c=>{const a=rgb(c);return Math.max(...a)-Math.min(...a)>32;})||colors[0];
}
function choose(p,main){
    const key=p.colors.join(),record=A().brush.palettes.find(a=>a.colors.join()===key);
    const defaults=A().brush.mainByPreset||={};
    const previous=record?.main||defaults[key];
    main=main||(p.colors.includes(previous)?previous:mainColor(p.colors));
    if(record)record.main=main;
    else if(presets.some(a=>a.colors.join()===key))defaults[key]=main;
    G().palette={name:p.name,colors:[...p.colors],main};
}
export function palettePrompt(p){
    const colors=(p?.colors||[]).filter(valid);
    if(!colors.length)return '';
    const main=describe(colors.includes(p.main)?p.main:mainColor(colors));
    const accents=[...new Set(colors.map(describe))].filter(c=>c!==main).slice(0,3);
    return `limited color palette, predominantly ${main} color scheme, ${main} toned lighting and background`+
        (accents.length?', subtle '+accents.join(' and ')+' accents':'');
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
export const strip=colors=>colors.filter(valid).slice(0,12).map(c=>`<i style="background:${c}"></i>`).join('');
const presets=[
    ['雾蓝','243968 4976BC 89B7DE C9DDEB F5F3E9'],
    ['青瓷','116963 50A296 90CABC D7E9DC F6EDDB'],
    ['暮紫','513878 8460AF BD9FD1 EACDEA FAECE8'],
    ['玫瑰','AE4165 D67290 F2AAC0 F6D1CB FBEAE0'],
    ['琥珀','BB6129 E49741 F8C971 F8E0BE 593E39'],
    ['墨灰','28282B 57575A 88888D BEBFC1 EDEDEB']
].map(([name,hex])=>({name,colors:hex.split(' ').map(c=>'#'+c)}));

export function initPalette(){
    const el=$('#sh-colorRef');
    $('#genPalette').onclick=()=>{panel();openSheet('colorRef');el.scrollTop=0;};
    function panel(){
        const saved=A().brush.palettes.filter(a=>a.colors?.some(valid));
        const list=[...saved,...presets],p=G().palette;
        const main=p?.main||mainColor(p?.colors||[]);
        const card=(a,i)=>`<button data-palette="${i}" aria-pressed="${p?.colors.join()===a.colors.join()}">
            <span class="spectrum">${strip(a.colors)}</span><span>${esc(a.name)}</span></button>`;
        el.innerHTML=`<div class="refTitle"><b>色卡</b><label>＋ 导入<input id="genColors" hidden type="file" accept="image/*,.gpl,.txt,.json"></label></div>
        ${p?`<div class="refTitle"><strong>${esc(p.name)}</strong><button id="paletteOff">取消参考</button></div>
            <div id="mainColors">${p.colors.filter(valid).map(c=>`<button style="background:${c}" data-main="${c}" aria-label="${c}" aria-pressed="${main===c}"></button>`).join('')}</div>
            <p>点颜色定主调，其他颜色作点缀。生成时持续参考。</p>`:'<p>选一张色卡，或导入图片自动提色，供 AI 生图参考。</p>'}
        ${saved.length?`<h3>我的</h3><div class="colorGrid">${saved.map(card).join('')}</div>`:''}
        <h3>常用</h3><div class="colorGrid">${presets.map((a,i)=>card(a,saved.length+i)).join('')}</div>
        <button class="prim" id="schemeDone">完成</button>`;
        const change=()=>{save({flush:true});renderGen();panel();el.scrollTop=0;};
        el.onclick=e=>{
            const b=e.target.closest('button');if(!b)return;
            if(b.id==='schemeDone')return closeSheet();
            if(b.id==='paletteOff')delete G().palette;
            else if(b.dataset.main)choose(p,b.dataset.main);
            else if(b.dataset.palette!=null)choose(list[b.dataset.palette]);
            else return;
            change();
        };
        $('#genColors').onchange=async e=>{
            const file=e.target.files[0];if(!file)return;
            try{await importColors(file,true);change();}catch(err){e.target.value='';toast(errText(err));}
        };
    }
}
