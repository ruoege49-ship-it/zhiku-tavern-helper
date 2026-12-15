import {A,save,toast,esc,$,openSheet,closeSheet,errText} from './ui.js';
import {G,renderGen} from './app.js';
const valid=c=>/^#[a-f\d]{6}$/i.test(c);
const rgb=c=>c.slice(1).match(/../g).map(n=>parseInt(n,16));
const hex=c=>'#'+c.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('').toUpperCase();
const dist=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;

// 识别插画两侧成列的等宽色块。用色块中心取样，按插画里的占比推断主调。
function swatchColumn(source){
    const c=document.createElement('canvas'),scale=Math.min(1,720/Math.max(source.width,source.height));
    const w=c.width=Math.round(source.width*scale),h=c.height=Math.round(source.height*scale);
    if(w<96||h<96)return;
    const x=c.getContext('2d');x.drawImage(source,0,0,w,h);
    const pixels=x.getImageData(0,0,w,h).data;
    const at=(a,b)=>{const i=4*(a+w*b);return [pixels[i],pixels[i+1],pixels[i+2]];};
    let best=[];
    for(const side of [1,-1]){
        const columns=[];
        for(let y=0;y<h;y++){
            const start=side>0?Math.floor(.62*w):0,end=side>0?w:Math.floor(.38*w);
            for(let a=start;a<end;){
                const color=at(a,y);let b=a+1;
                while(b<end&&dist(color,at(b,y))<180)b++;
                if(a>start&&b<end&&b-a>=w*.065&&b-a<=w*.32){
                    let col=columns.find(k=>Math.abs(k.a-a)<=3&&Math.abs(k.b-b)<=3);
                    if(!col){col={a,b,rows:[]};columns.push(col);}
                    const last=col.rows.at(-1);
                    if(last&&last.end>=y-2&&dist(last.color,color)<400)last.end=y;
                    else col.rows.push({start:y,end:y,color});
                }
                a=b;
            }
        }
        for(const col of columns){
            const rows=col.rows.filter(r=>r.end-r.start>=Math.max(5,h*.015));
            if(rows.length<4||rows.length<=best.length||rows.length>24)continue;
            const height=rows.reduce((n,r)=>n+r.end-r.start,0)/rows.length;
            if(rows.some(r=>Math.abs(r.end-r.start-height)>height*.32))continue;
            const mid=Math.floor((col.a+col.b)/2);
            const ys=rows.map(r=>Math.floor((r.start+r.end)/2));
            const gaps=ys.slice(1).map((v,i)=>v-ys[i]).sort((a,b)=>a-b);
            const step=gaps[Math.floor(gaps.length/2)];
            const colors=[];
            for(const [i,y] of ys.entries()){
                if(i&&Math.abs(y-ys[i-1]-2*step)<step*.15){
                    const m=Math.round((ys[i-1]+y)/2),v=at(mid,m),dx=Math.floor((col.b-col.a)*.32);
                    if(dist(v,at(mid-dx,m))<180&&dist(v,at(mid+dx,m))<180&&dist(v,at(mid,m-Math.round(height*.64)))>400)colors.push(v);
                }
                colors.push(at(mid,y));
            }
            if(new Set(colors.map(hex)).size<4)continue;
            const votes=colors.map(()=>0);
            for(let y=0;y<h;y+=4)for(let a=side>0?0:col.b;a<(side>0?col.a:w);a+=4){
                const v=at(a,y),ds=colors.map(t=>dist(t,v)),n=Math.min(...ds);
                if(n<3600&&Math.max(...v)-Math.min(...v)>25)votes[ds.indexOf(n)]++;
            }
            best=colors.map(hex);
            if(Math.max(...votes))best.main=best[votes.indexOf(Math.max(...votes))];
        }
    }
    return best.length?best:null;
}
export function extract(source){
    const swatches=swatchColumn(source);
    if(swatches)return swatches;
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
    const detected=colors.main;
    colors=[...new Set(colors.filter(valid).map(s=>s.toUpperCase()))];
    if(!colors.length)return;
    const list=A().brush.palettes||=[],old=list.find(p=>!p.picked&&p.colors.join()===colors.join());
    const p=old||{name:name.replace(/\.[a-z0-9]+$/i,''),colors};
    p.imported=true;
    if(!old)list.unshift(p);
    if(apply)choose(p,p.main||detected);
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
    if(r>235&&g>195&&b>180&&r-b>18&&g>b)return 'peach';
    if(b>r+45&&r>g&&b<195)return hi<130?'deep violet':'violet';
    if(r>205&&b>195&&g<r-28)return 'pink';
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
    const previous=record?.main;
    main=main||(p.colors.includes(previous)?previous:mainColor(p.colors));
    if(record)record.main=main;
    G().palette={name:p.name,colors:[...p.colors],main};
}
export function palettePrompt(p){
    const colors=(p?.colors||[]).filter(valid);
    if(!colors.length)return '';
    const main=describe(colors.includes(p.main)?p.main:mainColor(colors));
    const accents=[...new Set(colors.map(describe))].filter(c=>c!==main)
        .sort((a,b)=>Number(/gray|white|black/.test(a))-Number(/gray|white|black/.test(b))).slice(0,5);
    return `limited color palette, predominantly ${main} color scheme, ${main} toned lighting and background`+
        (accents.length?', subtle '+accents.join(' and ')+' accents':'');
}
export const strip=colors=>colors.filter(valid).slice(0,12).map(c=>`<i style="background:${c}"></i>`).join('');
export function initPalette(){
    const el=$('#sh-colorRef');
    const savedCards=()=> (A().brush.palettes||[]).filter(a=>!a.picked&&(a.imported||!['画面','基本'].includes(a.name))&&a.colors?.some(valid));
    $('#genPalette').onclick=()=>{
        panel();
        if(!G().palette&&!savedCards().length)return $('#genColors').click();
        openSheet('colorRef');el.scrollTop=0;
    };
    function panel(){
        const list=savedCards(),p=G().palette;
        const main=p?.main||mainColor(p?.colors||[]);
        const card=(a,i)=>`<button data-palette="${i}" aria-pressed="${p?.colors.join()===a.colors.join()}">
            <span class="spectrum">${strip(a.colors)}</span><span>${esc(a.name)}</span></button>`;
        el.innerHTML=`<div class="refTitle"><b>色卡</b><label>＋ 导入<input id="genColors" hidden type="file" accept="image/*,.gpl,.txt,.json"></label></div>
        ${p?`<div class="refTitle"><strong>${esc(p.name)}</strong><button id="paletteOff">取消参考</button></div>
            <div id="mainColors" style="--cols:${p.colors.length<=6?p.colors.length:Math.min(6,Math.ceil(p.colors.length/2))}">${p.colors.filter(valid).map(c=>`<button style="background:${c}" data-main="${c}" aria-label="${c}" aria-pressed="${main===c}"></button>`).join('')}</div>
            <p>点颜色定主调，其他颜色作点缀。生成时持续参考。</p>`:'<p>选一张色卡，或导入图片自动提色，供 AI 生图参考。</p>'}
        ${list.length?`<h3>已导入</h3><div class="colorGrid">${list.map(card).join('')}</div>`:''}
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
            try{await importColors(file,true);change();if(!el.classList.contains('on'))openSheet('colorRef');}catch(err){e.target.value='';toast(errText(err));}
        };
    }
}
