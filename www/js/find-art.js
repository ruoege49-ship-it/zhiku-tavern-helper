import { $, $$, D, esc, save, toast, errText, push, back, tab, onPage, M, db } from './ui.js';
import { setActive } from './lib.js';
import { request } from './lib/http.js';

let query = null, kind = 'mine', run = 0;
const loadImage = src => new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => bad(new Error('图片打不开')); im.src = src; });
export async function imageFeature(src) {
    const im = await loadImage(src), c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 32, 32);
    const p = x.getImageData(0, 0, 32, 32).data, hist = new Float32Array(48), edges = new Float32Array(8), gray = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
        const k = i * 4; gray[i] = .299*p[k] + .587*p[k+1] + .114*p[k+2];
        for (let ch = 0; ch < 3; ch++) hist[ch*16 + Math.min(15, p[k+ch] >> 4)]++;
    }
    for (let y = 1; y < 31; y++) for (let x = 1; x < 31; x++) {
        const i = y*32+x, dx = gray[i+1]-gray[i-1], dy = gray[i+32]-gray[i-32];
        const angle = (Math.atan2(dy, dx) + Math.PI) / (2*Math.PI);
        edges[Math.min(7, Math.floor(angle*8))] += Math.hypot(dx,dy);
    }
    const sum = edges.reduce((a,b)=>a+b,0) || 1;
    return [...hist].map(n=>n/1024).concat([...edges].map(n=>n/sum));
}
const similarity = (a,b) => {
    const color = a.slice(0,48).reduce((n,v,i)=>n+Math.abs(v-b[i]),0)/6;
    const edge = a.slice(48).reduce((n,v,i)=>n+Math.abs(v-b[i+48]),0)/2;
    return Math.max(0, Math.min(100, Math.round((1-.75*color-.25*edge)*100)));
};
const candidates = () => {
    const d = D(), out = [];
    for (const [type, map] of [['group',d.groups],['artist',d.artists]]) for (const it of Object.values(map || {})) {
        if (kind === 'fav' && !it.fav) continue;
        for (const im of it.images || []) out.push({ type, id:it.id, name:M.ticketName(d,{type,id:it.id}), path:im.path });
    }
    return out;
};
const sharedBase = () => String(D().lobby?.server || 'https://soundbox.192-255-236-219.sslip.io:8443/zhiku').replace(/\/+$/,'');
async function sharedCandidates() {
    const base=sharedBase(), out=[];
    for (const type of ['group','artist']) {
        const r=await request(`${base}/lobby/posts?kind=${type}&sort=hot&offset=0&limit=40`,{timeout:30000});
        if(!r.ok)throw new Error(`共享列表请求失败 ${r.status}`);
        const data=await r.json();
        for(const p of data.items || []) {
            const im=p.images?.[0], path=im?.thumb || im?.url;
            if(path)out.push({type:p.kind,id:p.id,name:p.name,path:new URL(path,base+'/').href,text:p.content?.artistString || ''});
        }
    }
    return out;
}
async function remoteFeature(url) {
    const r=await request(url,{binary:true,timeout:30000});if(!r.ok)throw new Error(`例图下载失败 ${r.status}`);
    const bytes=await r.bytes();if(!bytes.length)throw new Error('例图是空的');
    const mime=r.headers.get('content-type') || 'image/jpeg';
    return imageFeature(await db.blobToDataUrl(new Blob([bytes],{type:mime})));
}
async function render() {
    const mine = ++run, status = $('#findStatus'), grid = $('#findResults'); grid.innerHTML = '';
    $$('#findTabs button').forEach(b => b.classList.toggle('on',b.dataset.kind===kind));
    if (!query) { status.textContent = '先选一张图'; return; }
    let rows;
    try { rows=kind==='share' ? await sharedCandidates() : candidates(); }
    catch(error) { status.textContent=errText(error);return; }
    status.textContent = `正在比较 ${rows.length} 张例图…`;
    const scores = [];
    for (const item of rows) {
        if (run !== mine) return;
        try {
            let f = await db.kvGet('feature:'+item.path);
            if (!f) { f = kind==='share' ? await remoteFeature(item.path) : await imageFeature(await db.imageUrl(item.path)); await db.kvSet('feature:'+item.path,f); }
            scores.push({ ...item, score:similarity(query,f) });
        } catch {}
    }
    if (run !== mine) return;
    scores.sort((a,b)=>b.score-a.score); status.textContent = scores.length ? `找到 ${scores.length} 张例图` : '没有可比较的例图';
    grid.innerHTML = scores.slice(0,90).map((r,i)=>`<button class="find-card" data-result="${i}"><i></i><b>${esc(r.name)}</b><small>${r.score}%</small></button>`).join('');
    for (const b of grid.querySelectorAll('[data-result]')) { const r=scores[+b.dataset.result]; if(kind==='share')b.querySelector('i').style.backgroundImage=`url("${r.path}")`;else db.thumbUrl(r.path).then(t=>{b.querySelector('i').style.backgroundImage=`url("${t.url}")`;}).catch(()=>{}); }
    grid.onclick = async e => { const b=e.target.closest('[data-result]'); if(!b)return; const r=scores[+b.dataset.result];let ref;
        if(kind==='share') { try { let text=r.text;if(!text){const response=await request(`${sharedBase()}/lobby/posts/${encodeURIComponent(r.id)}`,{timeout:30000});if(!response.ok)throw new Error(`共享内容请求失败 ${response.status}`);text=(await response.json()).content?.artistString || '';}if(!text)throw new Error('这份共享没有画师串');ref=M.createFromString(D(),{name:r.name,text,forceGroup:r.type==='group'}); } catch(error){toast(errText(error));return;} }
        else ref={type:r.type,id:r.id}; if(!ref)return;setActive(ref);save();back();tab('gen'); };
}
export function initFindArt() {
    $('#libFind').onclick = () => push('findArt');
    onPage.findArt = render;
    $('#findTabs').onclick = e => { const b=e.target.closest('[data-kind]'); if(!b)return;kind=b.dataset.kind;render(); };
    $('#findFile').onchange = async e => { const f=e.target.files[0];e.target.value='';if(!f)return;try{query=await imageFeature(await db.blobToDataUrl(f));render();}catch(error){toast(errText(error));} };
}
