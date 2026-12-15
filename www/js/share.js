import { $, esc, D, A, save, toast, errText, onTab, onPage, push, back, ask, M, db } from './ui.js';
import { request } from './lib/http.js';

let kind = 'group', sort = 'new', nsfw = false, posts = [], current = null, offset = 0, total = 0, loading = false, requestId = 0;
const base = () => String(D().lobby?.server || 'https://soundbox.192-255-236-219.sslip.io:8443/zhiku').replace(/\/+$/,'');
const uid = () => { let x = localStorage.getItem('zk_share_uid'); if (!x) { x = crypto.randomUUID(); localStorage.setItem('zk_share_uid',x); } return x; };
async function api(path, method='GET', data) {
    const r = await request(base()+path,{method,headers:{'Content-Type':'application/json','X-Piaoce-Uid':uid()},body:data?JSON.stringify(data):undefined,timeout:30000});
    const j = await r.json().catch(()=>({})); if(!r.ok) throw new Error(j.error||`共享请求失败 ${r.status}`); return j;
}
const image = p => p.images?.[0] ? base()+(p.images[0].thumb||p.images[0].url) : '';
function cards() {
    const blocked = new Set(A().shareBlocked||[]);
    $('#shareGrid').innerHTML = posts.filter(p=>!blocked.has(p.nickname)).map(p=>`<button class="share-card" data-id="${esc(p.id)}"><span class="share-cover">${image(p)?`<img src="${esc(image(p))}" alt="" loading="lazy">`:'<i></i>'}${p.tags?.includes('剧透')?'<span class="share-spoiler">剧透　点开看</span>':''}</span><b>${esc(p.name)}</b><small>${esc(p.nickname||'匿名')}　收藏 ${p.copies||0} 次</small></button>`).join('') || '<p class="empty-line">这里还没有内容</p>';
    $('#shareMore').hidden = offset >= total;
}
async function load(reset=false) {
    if(loading&&!reset)return;
    const id=++requestId,more=$('#shareMore'),grid=$('#shareGrid');
    loading=true;more.disabled=true;more.textContent='正在加载';
    if(reset){
        offset=total=0;posts=[];more.hidden=true;
        grid.innerHTML='<p class="empty-line">正在加载</p>';
    }
    try{
        const q=new URLSearchParams({kind,sort,nsfw:nsfw?'1':'0',offset:String(offset),limit:'20'});
        const text=$('#shareQ').value.trim();if(text)q.set('q',text);
        const j=await api('/lobby/posts?'+q);
        if(id!==requestId)return;
        if(!Array.isArray(j?.items)||!Number.isFinite(j.total))throw Error('共享列表格式有误');
        posts.push(...j.items);offset=posts.length;total=j.items.length?j.total:offset;cards();
    }catch(e){
        if(id!==requestId)return;
        if(!posts.length)grid.innerHTML=`<p class="empty-line">${esc(errText(e))}</p>`;
        else toast(errText(e));
        more.hidden=false;more.textContent='重试';
    }finally{
        if(id===requestId){
            loading=false;more.disabled=false;
            if(more.textContent!=='重试')more.textContent='加载更多';
        }
    }
}
function sourceItems(){return [
    ...Object.values(D().groups||{}).map(x=>({kind:'group',id:x.id,name:x.name||x.raw||'画师串'})),
    ...Object.values(D().artists||{}).map(x=>({kind:'artist',id:x.id,name:x.name||x.tag||'画师'})),
    ...Object.values(D().characters||{}).map(x=>({kind:'character',id:x.key,name:x.name||'角色'})),
    ...Object.values(D().outfits||{}).map(x=>({kind:'outfit',id:x.id,name:x.name||'衣服'}))];}
async function imageData(file){
    const url=await db.blobToDataUrl(file), img=await new Promise((ok,bad)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=bad;i.src=url;});
    const scale=Math.min(1,1000/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    let q=.82, out;do{out=c.toDataURL('image/jpeg',q);q-=.1;}while(out.length>1300000&&q>.3);
    if(out.length>1350000)throw new Error('这张例图太大，请换一张');return out;
}
export function initShare(){
    onTab.share=()=>load(true);
    $('#shareKind').onclick=e=>{const b=e.target.closest('[data-kind]');if(!b)return;kind=b.dataset.kind;for(const x of $('#shareKind').children)x.classList.toggle('on',x===b);load(true);};
    let timer;$('#shareQ').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>load(true),350);};
    const setSort=v=>{sort=v;$('#shareSort').classList.toggle('on',v==='new');$('#shareHot').classList.toggle('on',v==='hot');load(true);};
    $('#shareSort').onclick=()=>setSort('new');$('#shareHot').onclick=()=>setSort('hot');
    $('#shareNsfw').onclick=()=>{nsfw=!nsfw;$('#shareNsfw .box').classList.toggle('on',nsfw);load(true);};
    $('#shareMore').onclick=()=>load();
    $('#shareGrid').onclick=e=>{const b=e.target.closest('[data-id]');if(b)push('shareItem',b.dataset.id);};
    onPage.shareItem=id=>{current=posts.find(x=>x.id===id);if(!current)return;$('#shareItemTitle').textContent=current.name;
        $('#shareImages').innerHTML=(current.images||[]).map(i=>`<img src="${esc(base()+i.url)}" alt="例图">`).join('');
        $('#shareInfo').textContent=`${current.nickname||'匿名'}　${new Date(current.createdAt).toLocaleDateString()}　收藏 ${current.copies||0} 次`;
        $('#shareBody').innerHTML=`<p>${esc(current.note||'')}</p><pre>${esc(current.content?.artistString||'')}</pre>`;
        $('#shareCollect').textContent=({group:'收进画师库',artist:'收进画师库',character:'收进角色',outfit:'收进衣柜'})[current.kind]||'收下';};
    $('#shareBlock').onclick=async()=>{if(!current)return;if(!(await ask({title:'屏蔽这位作者？',ok:'屏蔽',danger:true})))return;A().shareBlocked=[...new Set([...(A().shareBlocked||[]),current.nickname])];save();back();cards();toast('已屏蔽作者');};
    $('#shareCollect').onclick=async()=>{
        const button=$('#shareCollect'),post=current;
        if(!post||button.disabled)return;
        button.disabled=true;
        try{
        const c=current.content||{};
        if(['group','artist'].includes(current.kind)){if(!c.artistString)throw new Error('这份分享没有画师串');const ref=M.createFromString(D(),{name:post.name,text:c.artistString,note:post.note||'',neg:c.negative||c.neg||'',forceGroup:post.kind==='group'});
            if(!ref)throw Error('这份分享没有有效画师串');}
        else if(current.kind==='character'){const key=M.uid('c_');D().characters[key]={...(c.character||c),key,name:current.name};}
        else {const id=M.uid('o_');D().outfits[id]={...(c.outfit||c),id,name:current.name};}
        await save({flush:true});
        if(!post.copied)await api('/lobby/posts/'+post.id+'/copy','POST',{}).then(()=>{post.copied=true;}).catch(()=>{});
        toast('已收下');
    }catch(e){toast(errText(e));}finally{button.disabled=false;}};
    $('#shareUpload').onclick=()=>push('sharePost');
    onPage.sharePost=()=>{const items=sourceItems();$('#shareSource').innerHTML=items.map((x,i)=>`<option value="${i}">${esc(x.name)}　${({group:'画师串',artist:'画师',character:'角色',outfit:'衣服'})[x.kind]}</option>`).join('');$('#shareNick').value=A().shareNick||'';};
    $('#shareSend').onclick=async()=>{const b=$('#shareSend');if(b.disabled)return;const item=sourceItems()[Number($('#shareSource').value)];if(!item){toast('先选要上传的内容');return;}const nick=$('#shareNick').value.trim();if(!nick){toast('先写署名');return;}b.disabled=true;
        try{let content;if(['group','artist'].includes(item.kind)){const ref={type:item.kind,id:item.id},artistString=M.ticketString(D(),ref);content={artistString,members:M.parseArtistString(artistString).members,negative:M.ticketNeg(D(),ref)};}else content={ [item.kind]:D()[item.kind==='character'?'characters':'outfits'][item.id] };
            const images=[];for(const f of [...$('#shareFiles').files].slice(0,6))images.push({data:await imageData(f),nsfw:$('#sharePostNsfw').checked});
            await api('/lobby/posts','POST',{kind:item.kind,name:item.name,nickname:nick,note:$('#shareNote').value,tags:$('#shareSpoiler').checked?['剧透']:[],nsfw:$('#sharePostNsfw').checked,content,images});A().shareNick=nick;save();back();load(true);toast('已上传');
        }catch(e){toast(errText(e));}finally{b.disabled=false;}};
}
