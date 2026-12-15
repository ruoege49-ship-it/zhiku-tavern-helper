import {db,saveFile,toast,pick} from './ui.js';
import {exportImage} from './watermark.js';
import {zip} from './settings.js';

export const layouts={
    single:{name:'单格',count:1}, pair:{name:'左右双格',count:2}, trio:{name:'一上两下',count:3}, quad:{name:'四格',count:4}
};
export function bubbles(p){
    return p.bubbles|| (p.dialogue?.trim()?[{text:p.dialogue,bx:p.bx,by:p.by}]:[]);
}
export const outside=b=>b.kind===3||(b.kind==null&&b.bx==null&&b.by==null);
export async function comicFrame(p){
    const im=new Image();im.src=await db.imageDataUrl(p.image);await im.decode();
    const c=document.createElement('canvas'),w=c.width=im.width,h=im.height,x=c.getContext('2d');
    const bs=bubbles(p);
    if(bs.length)await document.fonts.load('500 18px "Source Han Sans CN"','对白');
    const lines=bs.map((b,n)=>{
        const below=outside(b),size=Math.max(1,Math.min(w/21,h/12)*(b.scale||100)/100);
        const font='500 '+size+'px "Source Han Sans CN",sans-serif';
        x.font=font;
        const rows=[];let line='';
        for(const ch of b.text){
            if(ch==='\n'||(line&&x.measureText(line+ch).width>w*(below?.88:.72))){rows.push(line);line='';}
            if(ch!=='\n')line+=ch;
        }
        if(line||!rows.length)rows.push(line);
        const pad=size*.6,bw=Math.max(...rows.map(l=>x.measureText(l).width))+2*pad,bh=rows.length*size*1.4+pad*2;
        return {b,n,below,rows,size,font,pad,bw,bh};
    });
    const extra=lines.reduce((sum,l)=>sum+(l.below?l.bh:0),0);
    if(h+extra>15360||w*(h+extra)>32000000)throw Error('对白过长，请拆成多格');
    c.height=h+Math.ceil(extra);c.boxes=[];c.artRatio=h/c.height;
    x.drawImage(im,0,0);
    x.fillStyle='#fff';x.fillRect(0,h,w,c.height-h);
    let y=h;
    for(const {b,n,below,rows,size,font,pad,bw,bh} of lines){
        x.save();x.font=font;
        if(below){
            x.translate((w-bw)/2,y);y+=bh;
        }else{
            const scale=Math.min(1,h*.68/bh,w*.96/bw);
            const left=(b.bx??(b.kind===1?.84:.16))*w,top=(b.by??.13)*h;
            const px=Math.max(0,Math.min(w-bw*scale-pad/3,Math.max(pad/3,left-bw*scale/2)));
            const py=Math.max(0,Math.min(h-(bh+size)*scale,Math.max(pad/3,top-bh*scale/2)));
            c.boxes.push({n,x:px/w,y:py/c.height,w:bw*scale/w,h:bh*scale/c.height});
            x.translate(px,py);x.scale(scale,scale);x.fillStyle='#fff';x.strokeStyle='#1e1b18';x.lineWidth=Math.max(1,size*.06);
            x.beginPath();if(b.kind!==2&&x.roundRect)x.roundRect(0,0,bw,bh,size*.7);else x.rect(0,0,bw,bh);
            x.fill();x.stroke();
            if(b.kind!==2){
                x.save();if(b.kind===1){x.translate(bw,0);x.scale(-1,1);}
                x.beginPath();x.moveTo(bw*.31,bh-1);x.lineTo(bw*.25,bh+size*.85);x.lineTo(bw*.49,bh-1);x.fill();x.stroke();
                x.restore();
            }
        }
        x.fillStyle='#1e1b18';x.textBaseline='middle';
        rows.forEach((l,i)=>x.fillText(l,pad,pad+size*(.7+i*1.4)));
        x.restore();
    }
    return c;
}
export async function pageFrame(group){
    if(group.length===1)return comicFrame(group[0]);
    const canvas=document.createElement('canvas'),x=canvas.getContext('2d');
    const w=canvas.width=1440,h=canvas.height=group.length===2?1080:2048;
    x.fillStyle='white';x.fillRect(0,0,w,h);
    for(const [i,p] of group.entries()){
        const frame=await comicFrame(p),wide=group.length===3&&i===0;
        const cw=(wide?w:w/2)-16,ch=(group.length===2?h:h/2)-16;
        const left=wide?8:8+((group.length===3?i-1:i)%2)*w/2,top=8+(group.length===3?+(i>0):Math.floor(i/2))*h/2;
        const k=Math.min(cw/frame.width,ch/frame.height);
        x.drawImage(frame,left+(cw-frame.width*k)/2,top+(ch-frame.height*k)/2,frame.width*k,frame.height*k);
        x.lineWidth=3;x.strokeStyle='#222';x.strokeRect(left,top,cw,ch);
    }
    return canvas;
}
export async function exportEpisode(book){
    const frames=structuredClone(book.pages),count=layouts[book.layout]?.count||1,pages=[];
    for(let i=0;i<frames.length;i+=count)pages.push(frames.slice(i,i+count));
    if(!pages.length||frames.some(p=>!p.image))return toast('请先补齐每页图片');
    const kind=await pick('导出整话',[{v:'strip',t:'长图 PNG',ic:'img'},{v:'zip',t:'分页 ZIP',ic:'layers'}]);
    if(!kind)return;
    const name=book.name.replace(/[\\/:*?"<>|]/g,'_')||'漫画';
    const files=[],ratios=[];
    for(const [i,p] of pages.entries()){
        const c=await pageFrame(p);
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
        const panel=await pageFrame(p);x.drawImage(panel,0,y,w,w*ratios[i]);y+=w*(ratios[i]+.02);
    }
    const url=await exportImage(c.toDataURL());
    await saveFile(name+'.png',await (await fetch(url)).blob());
}
