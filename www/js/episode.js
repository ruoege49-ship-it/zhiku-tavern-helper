import {db,saveFile,toast,pick} from './ui.js';
import {exportImage} from './watermark.js';
import {zip} from './settings.js';

export async function comicFrame(p){
    const im=new Image();im.src=await db.imageDataUrl(p.image);await im.decode();
    const c=document.createElement('canvas'),w=c.width=im.width,h=c.height=im.height,x=c.getContext('2d');
    x.drawImage(im,0,0);
    if(!p.dialogue?.trim())return c;
    await document.fonts.ready;
    const size=Math.max(1,Math.min(w/24,h/18)),pad=size*.65;
    x.font='600 '+size+'px "Noto Sans SC",sans-serif';
    const lines=[];let line='';
    for(const ch of p.dialogue){
        if(ch==='\n'||x.measureText(line+ch).width>w*.75){lines.push(line);line='';}
        if(ch!=='\n')line+=ch;
    }
    if(line)lines.push(line);
    const bw=Math.max(...lines.map(l=>x.measureText(l).width))+2*pad,bh=lines.length*size*1.4+2*pad;
    const scale=Math.min(1,h*.68/bh);
    const left=(p.bx??.5)*w,top=(p.by??.14)*h;
    x.translate(Math.min(w-bw*scale-pad/2,Math.max(pad/2,left-bw*scale/2)),Math.min(h-(bh+size)*scale,Math.max(pad/2,top-bh*scale/2)));
    x.scale(scale,scale);x.fillStyle='#fff';x.strokeStyle='#1e1b18';x.lineWidth=Math.max(1,size*.06);
    x.beginPath();if(x.roundRect)x.roundRect(0,0,bw,bh,size*.7);else x.rect(0,0,bw,bh);
    x.fill();x.stroke();
    x.beginPath();x.moveTo(bw*.31,bh-1);x.lineTo(bw*.25,bh+size*.85);x.lineTo(bw*.49,bh-1);x.fill();x.stroke();
    x.fillStyle='#1e1b18';x.textBaseline='middle';
    lines.forEach((l,i)=>x.fillText(l,pad,pad+size*(.7+i*1.4)));
    return c;
}
export async function exportEpisode(book){
    const pages=structuredClone(book.pages);
    if(!pages.length||pages.some(p=>!p.image))return toast('请先补齐每页图片');
    const kind=await pick('导出整话',[{v:'strip',t:'长图 PNG',ic:'img'},{v:'zip',t:'分页 ZIP',ic:'layers'}]);
    if(!kind)return;
    const name=book.name.replace(/[\\/:*?"<>|]/g,'_')||'漫画';
    const files=[],ratios=[];
    for(const [i,p] of pages.entries()){
        const c=await comicFrame(p);
        if(kind==='zip'){
            const src=await exportImage(c.toDataURL());
            files.push({name:String(i+1).padStart(3,'0')+'.png',data:new Uint8Array(await (await fetch(src)).arrayBuffer())});
        }else ratios.push(c.height/c.width);
    }
    if(kind==='zip')return saveFile(name+'.zip',zip(files));
    const total=ratios.reduce((n,r)=>n+r+.02,0);
    const c=document.createElement('canvas'),w=c.width=Math.floor(Math.min(1440,15360/total,Math.sqrt(12000000/total)));
    if(w<320)return toast('本话较长，请选分页 ZIP');
    c.height=Math.ceil(total*w);
    const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,w,c.height);
    let y=0;
    for(const [i,p] of pages.entries()){
        const panel=await comicFrame(p);x.drawImage(panel,0,y,w,w*ratios[i]);y+=w*(ratios[i]+.02);
    }
    const url=await exportImage(c.toDataURL());
    await saveFile(name+'.png',await (await fetch(url)).blob());
}
