import {$,A,save,esc,toast,openSheet,closeSheet} from './ui.js';
import {ico} from './kit.js';

function stamp(c,o){
    const x=c.getContext('2d'),w=c.width,h=c.height;
    const pad=Math.min(w,h)*.04;
    x.save();
    x.font='600 '+Math.max(1,Math.min(w,h)*o.size/100)+'px "Source Han Sans CN",sans-serif';
    x.globalAlpha=o.alpha/100;
    x.fillStyle=o.color;
    x.shadowColor=o.color==='#ffffff'?'#0009':'#fff9';
    x.shadowBlur=Math.max(1,pad/10);
    x.textAlign='center';x.textBaseline='middle';
    const width=Math.min(w*.88,x.measureText(o.text).width);
    if(o.corner==='tile'){
        x.translate(w/2,h/2);x.rotate(-Math.PI/6);
        const span=Math.hypot(w,h);
        for(let y=-span/2;y<=span/2;y+=Math.max(h/4,2*pad))
            for(let a=-span/2;a<=span/2;a+=w*.5)x.fillText(o.text,a,y,w*.38);
    }else{
        const left=o.corner.endsWith('l'),top=o.corner.startsWith('t');
        const cy=pad+Math.min(w,h)*o.size/200;
        x.fillText(o.text,left?pad+width/2:w-pad-width/2,top?cy:h-cy,w*.88);
    }
    x.restore();
}
export async function exportImage(src){
    const o=A().watermark;
    if(!o?.on||!o.text?.trim())return src;
    await document.fonts.load('600 16px "Source Han Sans CN"','水印');
    const im=new Image();im.src=src;await im.decode();
    const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;
    c.getContext('2d').drawImage(im,0,0);stamp(c,o);
    return c.toDataURL('image/png');
}
export function editWatermark(done,preview){
    const o={on:false,text:'智库',alpha:65,size:5,corner:'br',color:'#ffffff',...A().watermark};
    const root=$('#editor');
    root.innerHTML=`<h2>导出水印<button id="wmToggle"></button></h2>
    <canvas id="wmPreview" width="600" height="260"></canvas>
    <label>文字<input id="wmText" maxlength="48" value="${esc(o.text)}"></label>
    <label>位置<select id="wmCorner"><option value="br">右下</option><option value="bl">左下</option><option value="tr">右上</option><option value="tl">左上</option><option value="tile">平铺</option></select>
    <select id="wmColor" aria-label="颜色"><option value="#ffffff">白色</option><option value="#1e1b18">黑色</option></select></label>
    <label>大小<input id="wmSize" type="range" min="2" max="12" value="${o.size}"><output></output></label>
    <label>不透明度<input id="wmAlpha" type="range" min="10" max="100" value="${o.alpha}"><output></output></label>
    <p class="sub ctr">只影响导出的图片，不改原图</p>
    <button id="wmSave" class="pbtn">${ico('check',18)}保存</button>`;
    $('#wmColor').value=o.color;$('#wmCorner').value=o.corner;
    const c=$('#wmPreview'),x=c.getContext('2d');
    if(preview){c.width=Math.min(700,preview.width);c.height=c.width*preview.height/preview.width;}
    function update(){
        $('#wmToggle').textContent=o.on?'✓ 已开':'关闭';
        o.text=$('#wmText').value.trim();o.corner=$('#wmCorner').value;o.color=$('#wmColor').value;
        o.size=+$('#wmSize').value;o.alpha=+$('#wmAlpha').value;
        $('#wmSize').nextElementSibling.value=o.size+'%';$('#wmAlpha').nextElementSibling.value=o.alpha+'%';
        x.fillStyle='#a29b92';x.fillRect(0,0,c.width,c.height);
        if(preview)x.drawImage(preview,0,0,c.width,c.height);
        if(o.on)stamp(c,o);
    }
    $('#wmToggle').onclick=()=>{o.on=!o.on;update();};
    root.querySelectorAll('input,select').forEach(b=>b.oninput=()=>{o.on=true;update();});
    $('#wmSave').onclick=()=>{
        if(o.on&&!o.text)return toast('请填写水印文字');
        A().watermark=o;save({flush:true});closeSheet();done?.();
    };
    update();openSheet('editor');
}
