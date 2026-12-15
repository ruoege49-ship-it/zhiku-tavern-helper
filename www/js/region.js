import {$,toast,pick} from './ui.js';

function neighbors(i,w,n,fn){
    if(i>=w)fn(i-w);if(i+w<n)fn(i+w);
    if(i%w)fn(i-1);if(i%w<w-1)fn(i+1);
}
export function fillPixels(img,start,color,tolerance=28){
    const {width:w,height:h,data:d}=img,n=w*h;
    const queue=new Int32Array(n),seen=new Uint8Array(n);
    const ref=d.slice(start*4,start*4+4);
    let a=0,b=0;
    function offer(i){
        if(seen[i])return;seen[i]=1;
        for(let j=0;j<4;j++)if(Math.abs(d[4*i+j]-ref[j])>tolerance)return;
        queue[b++]=i;
    }
    offer(start);
    while(a<b){const i=queue[a++];d.set(color,i*4);neighbors(i,w,n,offer);}
}
// 由选区边缘向内逐圈插值，只改蒙版内的像素。
export function healPixels(img,mask){
    const {width:w,height:h,data:d}=img,n=w*h;
    const q=new Int32Array(n),depth=new Uint32Array(n);
    let a=0,b=0;
    for(let i=0;i<n;i++)if(mask[i])neighbors(i,w,n,j=>{
        if(!mask[j]&&!depth[i]){depth[i]=1;q[b++]=i;}
    });
    if(!b)return false;
    while(a<b){
        const i=q[a++];let r=0,g=0,blue=0,alpha=0,count=0;
        neighbors(i,w,n,j=>{
            if(mask[j]&&!depth[j]){depth[j]=depth[i]+1;q[b++]=j;}
            if(depth[j]>=depth[i])return;
            r+=d[j*4];g+=d[j*4+1];blue+=d[j*4+2];alpha+=d[j*4+3];count++;
        });
        if(count){d[i*4]=r/count;d[i*4+1]=g/count;d[i*4+2]=blue/count;d[i*4+3]=alpha/count;}
    }
    return true;
}
export function editRegion(stage,c,stack,point,color){
    const bar=$('#editBar'),out=c.getContext('2d');
    let mode='',pointer,shape,points=[],piece,origin,dx,dy,sx,sy,angle;
    const reset=()=>{
        if(piece)stack.cancel();
        piece=null;pointer=null;mode='';bar.hidden=true;shape=null;points=[];
        stack.compose();
    };
    $('#localEdit').onclick=async()=>{
        if(mode)return reset();
        const t=await pick('局部修改',[{v:'lasso',t:'套索 / 移动 / 变形',ic:'scissors'},{v:'fill',t:'相邻填色',ic:'palette'},{v:'heal',t:'智能擦除',sub:'按周围颜色修补',ic:'wand'}]);
        if(!t)return;
        mode=t;bar.hidden=false;bar.innerHTML=`<span>${t==='fill'?'点按填色':t==='heal'?'圈住要擦除的区域':'圈选后拖动'}</span><button data-cancel>退出</button>`;
    };
    for(const id of ['dwLayers','dwClear','dwUndo','dwRedo','projects','dwExport','tools','brushList']){
        $('#'+id).addEventListener('click',()=>{if(mode)reset();},true);
    }
    function preview(){
        stack.rewind();
        const x=stack.ctx();
        x.save();x.globalCompositeOperation='destination-out';x.fill(shape);x.restore();
        x.save();x.translate(origin[0]+dx,origin[1]+dy);x.rotate(angle);x.scale(sx,sy);
        x.drawImage(piece,-origin[0],-origin[1]);x.restore();stack.compose();
    }
    bar.onclick=e=>{
        const b=e.target.closest('button');if(!b)return;
        if(b.hasAttribute('data-cancel'))return reset();
        if(b.hasAttribute('data-ok')){stack.commit();piece=null;reset();return;}
        if(b.hasAttribute('data-flip')){sx=-sx;preview();}
    };
    bar.oninput=()=>{
        sx=Math.sign(sx)*$('#scaleX').value/100;sy=$('#scaleY').value/100;angle=$('#turn').value*Math.PI/180;
        preview();
    };
    function down(e){
        if(!mode)return false;
        if(e.target!==c||pointer!=null)return true;
        if(!stack.current().visible){toast('先显示当前图层');return true;}
        const [x,y]=point(e);
        if(mode==='fill'){
            if(x<0||y<0||x>=c.width||y>=c.height)return true;
            stack.begin();const ctx=stack.ctx(),img=ctx.getImageData(0,0,c.width,c.height);
            fillPixels(img,Math.floor(y)*c.width+Math.floor(x),[...color().slice(1).match(/../g).map(t=>parseInt(t,16)),255]);
            ctx.putImageData(img,0,0);stack.commit();return true;
        }
        pointer=e.pointerId;stage.setPointerCapture(pointer);points=[[x,y]];
        if(!piece){shape=new Path2D();shape.moveTo(x,y);}
        return true;
    }
    function move(e){
        if(!mode)return false;
        if(pointer!==e.pointerId)return true;
        const [x,y]=point(e);
        if(piece){dx+=x-points[0][0];dy+=y-points[0][1];points[0]=[x,y];preview();}
        else{
            shape.lineTo(x,y);points.push([x,y]);stack.compose();
            out.save();out.fillStyle='#2989ff35';out.fill(shape);out.strokeStyle='#2583e0';out.lineWidth=2*c.width/c.getBoundingClientRect().width;out.stroke(shape);out.restore();
        }
        return true;
    }
    function up(e){
        if(!mode)return false;
        if(pointer!==e.pointerId)return true;
        pointer=null;
        if(e.type==='pointercancel'){reset();return true;}
        if(piece)return true;
        if(points.length<3){stack.compose();toast('请圈出一块区域');return true;}
        shape.closePath();stack.compose();stack.begin();
        const ctx=stack.ctx(),w=c.width,h=c.height;
        if(mode==='heal'){
            const temp=document.createElement('canvas');temp.width=w;temp.height=h;
            const x=temp.getContext('2d');x.fill(shape);
            const m=x.getImageData(0,0,w,h).data,mask=new Uint8Array(w*h);
            for(let i=0;i<mask.length;i++)mask[i]=m[i*4+3]>127;
            const img=ctx.getImageData(0,0,w,h);
            if(healPixels(img,mask)){ctx.putImageData(img,0,0);stack.commit();}
            else{stack.cancel();toast('请保留一部分周围背景');}
            reset();return true;
        }
        piece=document.createElement('canvas');piece.width=w;piece.height=h;
        const x=piece.getContext('2d');x.clip(shape);x.drawImage(ctx.canvas,0,0);
        origin=[0,1].map(i=>{const a=points.map(p=>p[i]);return (Math.min(...a)+Math.max(...a))/2;});
        dx=dy=angle=0;sx=sy=1;
        bar.innerHTML=`<div class="axes">${['宽','高','转'].map((t,i)=>`<label>${t}<input type="range" id="${['scaleX','scaleY','turn'][i]}" min="${i===2?-180:10}" max="${i===2?180:250}" value="${i===2?0:100}"></label>`).join('')}</div><button data-flip>镜像</button><button data-cancel>取消</button><button data-ok>完成</button>`;
        out.save();out.strokeStyle='#2583e0';out.lineWidth=3;out.stroke(shape);out.restore();return true;
    }
    return {down,move,up,reset};
}
