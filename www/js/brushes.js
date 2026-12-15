// perfect-freehand 1.2.3, MIT, see vendor/perfect-freehand/LICENSE.txt
import {getStroke} from './vendor/perfect-freehand/index.js';

export const presets=[
    {name:'铅笔',size:12,thin:0},
    {name:'马克笔',size:32,opacity:.45,thin:0},
    {name:'软笔',size:32,opacity:.65,blur:.24},
    {name:'橡皮',size:32,erase:true},
    {name:'文字',size:32},
    {name:'钢笔',size:8,thin:.72},
    {name:'毛笔',size:24,thin:.85,taper:1.7},
    {name:'水彩',size:36,thin:.45,opacity:.28,blur:.09},
    {name:'喷枪',size:54,opacity:.42,blur:.44},
    {name:'粉笔',size:22,opacity:.7,grain:1},
    {name:'排线',size:24,lines:true},
    {name:'圆珠笔',size:4,thin:.24},
    {name:'蘸水笔',size:10,thin:.92,taper:2.8},
    {name:'点线',size:12,dotted:true}
];

export function paintStroke(x,points,tool,width,color,alpha,smooth,pen,last=false){
    if(!points.length)return;
    x.save();
    x.strokeStyle=x.fillStyle=color;
    x.globalAlpha=alpha;
    if(tool.erase)x.globalCompositeOperation='destination-out';
    if(tool.blur)x.filter='blur('+(width*tool.blur)+'px)';
    x.lineCap=x.lineJoin='round';
    if(tool.lines||tool.dotted||tool.grain){
        const count=tool.lines?5:tool.grain?21:1;
        for(let n=0;n<count;n++){
            const offset=width*((n+.5)/count-.5);
            x.lineWidth=width*(tool.lines ? .09 : tool.grain ? .042 : 1);
            if(tool.dotted)x.setLineDash([.01,width*1.7]);
            if(tool.grain)x.globalAlpha=alpha*(.3+.7*Math.abs(Math.sin(17*n)));
            x.beginPath();
            const [a,b]=points[0];
            x.moveTo(a+offset,b-offset*.45);
            x.lineTo(a+offset+.001,b-offset*.45);
            for(let i=1;i<points.length;i++){
                const jitter=tool.grain?width*.035*Math.sin(71*n+53*i):0;
                x.lineTo(points[i][0]+offset+jitter,points[i][1]-offset*.45+jitter);
            }
            x.stroke();
        }
    }else{
        const poly=getStroke(points,{size:width,thinning:tool.thin||0,smoothing:.55,streamline:smooth,
            simulatePressure:!pen,last,end:{taper:points.length>3&&tool.taper?width*tool.taper:0}});
        if(poly.length){
            x.beginPath();x.moveTo(...poly[0]);
            for(const p of poly)x.lineTo(...p);
            x.closePath();x.fill();
        }
    }
    x.restore();
}

export function sampleBrush(c,tool){
    const x=c.getContext('2d');
    const pts=Array.from({length:46},(_,i)=>[14+i*3,32-14*Math.sin(i*.14),.3+.65*Math.sin(Math.PI*i/46)]);
    paintStroke(x,pts,tool,Math.min(25,tool.size*1.45),getComputedStyle(c.parentElement).color,tool.opacity??1,.4,true,true);
}
