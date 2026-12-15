import {db,A,save,toast,esc,$,openSheet,closeSheet,errText} from './ui.js';
import {G,renderGen,currentModel} from './app.js';
const valid=c=>/^#[a-f\d]{6}$/i.test(c);
const rgb=c=>c.slice(1).match(/../g).map(n=>parseInt(n,16));
const hex=c=>'#'+c.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('').toUpperCase();
const dist=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;

// 识别插画两侧成列的等宽色块。用色块中心取样，等宽色块按出现次数统计。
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
            best=colors.map(hex);
            best.weights=colors.map(()=>1);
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
    const ordered=centers.map((v,i)=>({v,n:groups[i][3]})).sort((a,b)=>b.n-a.n).filter(p=>p.n);
    const colors=ordered.map(p=>hex(p.v));colors.weights=ordered.map(p=>p.n);return colors;
}
// HSV 色相分区，接近中性的色块只参与明暗及灰度判断。
function measure(code){
    const [r,g,b]=rgb(code).map(v=>v/255),v=Math.max(r,g,b),d=v-Math.min(r,g,b),sat=v?d/v:0;
    const h=d?(360+60*(v===r?(g-b)/d:v===g?2+(b-r)/d:4+(r-g)/d))%360:0;
    const name=v<.1?'black':sat<.075?(v>.93?'white':'gray'):
        h<12||h>=348?'red':h<43?(v<.62?'brown':'orange'):h<72?'yellow':h<162?'green':
        h<196?'cyan':h<245?'blue':h<295||h<=315&&v<.8?'purple':'pink';
    return {name,sat,v,y:.299*r+.587*g+.114*b};
}
export function analyze(p){
    const scores=new Map(),values=[];
    let total=0,sat=0,light=0;
    for(const [i,c] of (p?.colors||[]).entries()){
        if(!valid(c))continue;
        const a=measure(c),w=Number(p.weights?.[i])||1;
        if(w<=0||!Number.isFinite(w))continue;
        values.push({...a,w,c});total+=w;sat+=a.sat*w;light+=a.y*w;
        const score=scores.get(a.name)||{name:a.name,n:0,chroma:0};
        score.n+=w;score.chroma+=a.sat*w;scores.set(a.name,score);
    }
    if(!total)return {tags:[],values:[]};
    const ranked=[...scores.values()].sort((a,b)=>b.n-a.n||b.chroma-a.chroma);
    const chromatic=ranked.filter(a=>a.n>=total*.06&&!['white','gray','black'].includes(a.name));
    const top=chromatic.length?chromatic:ranked;
    const themes=top.slice(0,2).filter((a,i)=>!i||a.n>=.14*total&&a.n>=.25*top[0].n);
    const tags=themes.map(a=>a.name+' theme');
    const main=values.filter(a=>a.name===themes[0].name).sort((a,b)=>b.w-a.w||b.sat-a.sat)[0].c;
    if(light/total>.68&&sat/total>=.13&&sat/total<.45)tags.push('pastel colors');
    else if(sat/total<.19)tags.push('muted color');
    if(ranked.filter(a=>a.n>=total*.04).length<=3)tags.push('limited palette');
    if(values.filter(a=>a.y<.27).reduce((n,a)=>n+a.w,0)>=total*.08&&
       values.filter(a=>a.y>.79).reduce((n,a)=>n+a.w,0)>=total*.08)tags.push('high contrast');
    return {tags,values,main};
}
export const palettePrompt=p=>analyze(p).tags.join(', ');
export const strip=colors=>colors.filter(valid).slice(0,24).map(c=>`<i style="background:${c}"></i>`).join('');
const library=()=>A().brush.palettes||=[];
const tones=[
    ['青瓷',['#F3F7F2','#CDDCD2','#8EBAAC','#518780','#214F50']],
    ['晴空',['#EFF7FF','#BDDDF3','#7FB4E2','#4E82B6','#28456F']],
    ['暮樱',['#FFF2F3','#F3D1D8','#DA939F','#A66079','#673A57']],
    ['藤紫',['#F3F1FF','#D2C8EB','#ABA0D4','#7862AB','#493B72']],
    ['夕照',['#FFF0E6','#FAC9AE','#F29874','#C75B45','#733C48']],
    ['墨色',['#F4F6F5','#CCD2D0','#939B9E','#596369','#232B32']]
].map(([name,colors])=>({name,colors}));
const saved=()=>library().filter(p=>!p.picked&&(p.imported||!['画面','基本'].includes(p.name))&&p.colors?.some(valid));
function choose(p){
    const {name,colors,weights,path}=p;
    G().palette={name,colors:[...colors],weights:weights?.slice(),path,main:analyze(p).main,vibe:false};
}
export async function importColors(file,apply=true){
    let colors=[],path;
    if(file.type.startsWith('image/')||/\.(png|jpe?g|webp|gif|avif|bmp)$/i.test(file.name)){
        const im=await createImageBitmap(file);
        try{colors=extract(im);}finally{im.close();}
        if(colors.length)path=(await db.putImage(file)).path;
    }else{
        const text=await file.text();colors=text.match(/#[a-f0-9]{6}\b/gi)||[];
        if(!colors.length)for(const m of text.matchAll(/^\s*(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})/gm))colors.push(hex(m.slice(1).map(Number)));
    }
    if(!colors.length)throw Error('没读到颜色');
    const counts=new Map();
    colors.forEach((c,i)=>{if(valid(c))counts.set(c.toUpperCase(),(counts.get(c.toUpperCase())||0)+(colors.weights?.[i]||1));});
    if(!counts.size)throw Error('没读到颜色');
    const list=library(),keys=[...counts.keys()],p=list.find(a=>!a.picked&&a.colors.join()===keys.join()&&a.name===file.name.replace(/\.[^.]+$/,''))||{};
    Object.assign(p,{name:file.name.replace(/\.[^.]+$/,''),colors:keys,weights:[...counts.values()],imported:true,path});
    if(!list.includes(p))list.unshift(p);
    if(apply)choose(p);
    save({flush:true});renderGen();return p;
}
export function initPalette(){
    $('#genPalette').onclick=()=>panel();
}
export function panel(onGrade){
    const el=$('#sh-colorRef');
    const draw=()=>{
        const list=[...saved(),...tones],p=onGrade?null:G().palette;
        const matches=a=>a.name===p?.name&&a.colors.join()===p.colors.join();
        const supported=currentModel().includes('diffusion-4');
        el.innerHTML=`<div class="refTitle"><b>${onGrade?'AI 调色':'色调'}</b><label>＋ 导入<input id="genColors" hidden type="file" accept="image/*,.gpl,.txt,.json"></label></div>
        ${onGrade?'<p>点色卡用 AI 重绘，结果另存到历史，可能消耗点数。</p>':''}
        ${!onGrade?`<div class="toneHead"><span>${p?esc(p.name):'跟随画面'}</span>${p?'<button id="toneClear">清除色调</button>':''}</div>`:''}
        ${list.length?`<div class="toneList">${list.map((a,i)=>`<button data-palette="${i}" aria-pressed="${matches(a)}">
            <span class="spectrum">${strip(a.colors)}</span><span>${esc(a.name)}</span><b>${matches(a)?'✓':''}</b></button>`).join('')}</div>`:'<p>导入色卡图片，自动识别色块。</p>'}
        ${p?`<details class="toneDetails"><summary>查看色调提示词</summary><div class="toneText">${esc(palettePrompt(p))}</div>
            ${p.path?`<label>同时用作氛围参考<input type="checkbox" id="toneVibe" ${p.vibe?'checked':''} ${supported?'':'disabled'}></label>
            <p>${supported?'强度 0.5 提取 0.15 首次编码可能扣点':'氛围参考支持 NAI 4 / 4.5'}</p>`:''}</details>`:''}
        <button class="prim" id="schemeDone">${onGrade?'取消':'完成'}</button>`;
        const change=()=>{save({flush:true});renderGen();draw();};
        if($('#toneVibe'))$('#toneVibe').onchange=e=>{p.vibe=e.target.checked;change();};
        el.onclick=e=>{
            const b=e.target.closest('button');if(!b)return;
            if(b.id==='schemeDone')return closeSheet();
            if(b.id==='toneClear'){delete G().palette;change();return;}
            const a=list[b.dataset.palette];if(!a)return;
            if(onGrade){closeSheet();return onGrade(a);}
            if(matches(a))delete G().palette;else choose(a);
            change();
        };
        $('#genColors').onchange=async e=>{
            const f=e.target.files[0];if(!f)return;
            try{
                const a=await importColors(f,!onGrade);
                if(onGrade){closeSheet();return onGrade(a);}
                draw();el.scrollTop=0;
            }catch(err){e.target.value='';toast(errText(err));}
        };
    };
    draw();openSheet('colorRef');el.scrollTop=0;
}
