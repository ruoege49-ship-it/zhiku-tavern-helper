import {comicFrame,exportEpisode} from './episode.js';
import {charPrompt} from './app.js';
import { $, esc, D, A, save, toast, errText, onTab, onPage, push, back, ask, pick, db, M, saveToAlbum } from './ui.js';
import * as AI from './lib/ai.js';
import * as N from './lib/nai.js';

const books = () => { const s = D().comicStudio ||= {}; return s.books ||= []; };
let book = null, pageIndex = 0, drawing = false;
function list() {
    const q = $('#comicQ').value.trim().toLowerCase();
    $('#comicGrid').innerHTML = books().filter(b => !q || b.name.toLowerCase().includes(q)).map(b => `<button class="comic-book" data-id="${esc(b.id)}"><i data-cover="${esc(b.pages.find(p=>p.image)?.image||'')}"></i><b>${esc(b.name)}</b><small>${b.pages.length} 页　${new Date(b.updatedAt||b.createdAt).toLocaleDateString()}${b.pages.some(p=>!p.image)?'　分镜写好了，没画':''}</small></button>`).join('') || '<p class="empty-line">还没有漫画</p>';
    for(const el of $('#comicGrid').querySelectorAll('[data-cover]')) if(el.dataset.cover) db.thumbUrl(el.dataset.cover).then(x=>el.style.backgroundImage=`url("${x.url}")`);
}
function pages() {
    book.cast||=[];
    $('#comicDraw').textContent=book.mode==='own'?'导入图片':'生成缺页';
    $('#comicStoryboard').textContent=book.pages.length?'✨ 续写':'✨ 分镜';
    $('#comicPages').innerHTML = book.pages.map((p,i)=>`<div class="comic-page"><div class="rowb"><b>第 ${i+1} 页</b><button class="tb" data-move="${i}" aria-label="上移" ${i?'':'disabled'}>↑</button><button class="tb" data-insert="${i}">＋ 插页</button><button class="tb" data-redraw="${i}">重画</button></div><button data-edit="${i}">${esc(p.scene||'点这里写画面')}<small>${esc(p.camera||'')}</small><small>${esc(p.dialogue||'')}</small></button>${p.image?`<img data-image="${esc(p.image)}" alt="第 ${i+1} 页">`:''}</div>`).join('');
    for(const img of $('#comicPages').querySelectorAll('[data-image]'))db.thumbUrl(img.dataset.image).then(x=>img.src=x.url);
    $('#comicCast').textContent = book.cast.length ? `${book.cast.length} 个角色` : '选择角色';
}
function render(id) { book=books().find(b=>b.id===id); if(!book){back();return;}$('#comicTitle').textContent=book.name;$('#comicStory').value=book.story||'';$('#comicMode [data-mode=ai]').classList.toggle('on',book.mode!=='own');$('#comicMode [data-mode=own]').classList.toggle('on',book.mode==='own');pages(); }
async function drawPage(i) {
    const owner=book,p=owner.pages[i];if(!p)return;
    const cast=book.cast.map(k=>D().characters?.[k]).filter(Boolean).map(c=>[c.name,charPrompt(c)].join(', ')).join('; ');
    const previous=owner.pages[i-1];
    const scene=['只描绘本格，延续上格场景与服装。',previous?'上格：'+previous.scene:'','本格：'+p.scene,p.camera,cast].filter(Boolean).join('；');
    const prompt=/nai-diffusion-5/.test(N.settings().novelaimode)?scene:await AI.translateToTags(scene);
    const r=await N.generate({positive:prompt,negative:'',chars:[],width:832,height:1216});
    const img=await db.putImage(r.image);if(p.image)(p.versions||=[]).push({image:p.image,sent:p.sent});p.image=img.path;p.sent=r.sent;owner.updatedAt=Date.now();save();if(owner===book)pages();
    D().history.unshift({id:M.uid('h'),url:img.path,thumb:img.path,w:img.w,h:img.h,sent:r.sent,from:'漫画',at:Date.now()});save();
}
function reader(){if(!book)return;const p=book.pages[pageIndex];$('#readerTitle').textContent=book.name;$('#readerCount').textContent=`${pageIndex+1} / ${book.pages.length}`;$('#readerDialog').textContent=p?.image?'拖动图片上的对白调整位置':p?.dialogue||'';$('#readerPrev').disabled=pageIndex<=0;$('#readerNext').disabled=pageIndex>=book.pages.length-1;$('#readerImage').hidden=!p?.image;if(p?.image)comicFrame(p).then(c=>{if(book.pages[pageIndex]===p)$('#readerImage').src=c.toDataURL();}).catch(e=>toast(errText(e)));}
export function initComic(){
    onTab['comic:back']=list;onPage['comicEdit:back']=pages;
    const add=i=>{book.pages.splice(i,0,{scene:'',camera:'',dialogue:'',image:''});book.updatedAt=Date.now();save();pages();};
    $('#panelAdd').onclick=()=>{add(book.pages.length);$('#comicPages').lastElementChild.querySelector('[data-edit]').click();};
    $('#episode').onclick=async e=>{
        const b=e.currentTarget;b.disabled=true;
        try{await exportEpisode(book);}catch(err){toast(errText(err));}finally{b.disabled=false;}
    };
    const image=$('#readerImage');
    image.draggable=false;
    image.onpointerdown=e=>{if(book.pages[pageIndex]?.dialogue)image.setPointerCapture(e.pointerId);};
    image.onpointerup=e=>{
        if(!image.hasPointerCapture(e.pointerId))return;
        const r=image.getBoundingClientRect(),p=book.pages[pageIndex];
        p.bx=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width));p.by=Math.min(1,Math.max(0,(e.clientY-r.top)/r.height));
        save();reader();
    };
    onTab.comic=list;$('#comicQ').oninput=list;
    $('#comicNew').onclick=async()=>{const name=await ask({title:'漫画名字',input:'',ok:'新建'});if(!name)return;const b={id:M.uid('comic_'),name,story:'',cast:[],mode:'ai',pages:[],createdAt:Date.now()};books().unshift(b);save();list();push('comicEdit',b.id);};
    $('#comicGrid').onclick=e=>{const b=e.target.closest('[data-id]');if(b)push('comicEdit',b.dataset.id);};
    onPage.comicEdit=render;
    $('#comicRename').onclick=async()=>{const name=await ask({title:'改漫画名',input:book.name,ok:'保存'});if(name){book.name=name;book.updatedAt=Date.now();save();render(book.id);list();}};
    $('#comicStory').oninput=()=>{book.story=$('#comicStory').value;book.updatedAt=Date.now();save();};
    $('#comicMode').onclick=e=>{const b=e.target.closest('[data-mode]');if(!b)return;book.mode=b.dataset.mode;save();render(book.id);};
    $('#comicCast').onclick=async()=>{const cs=Object.values(D().characters||{});if(!cs.length){toast('先到角色页添加角色');return;}const key=await pick('选择入画角色',cs.map(c=>({v:c.key,t:c.name})));if(!key)return;book.cast=book.cast.includes(key)?book.cast.filter(x=>x!==key):[...book.cast,key];save();pages();};
    $('#comicStoryboard').onclick=async()=>{const story=$('#comicStory').value.trim();if(!story){toast('先写剧情');return;}const b=$('#comicStoryboard');b.disabled=true;b.textContent='在写分镜…';try{
        const raw=await AI.askLLM('你是漫画分镜师。把剧情拆成 1 到 6 页。只输出 JSON：{"pages":[{"scene":"这一页的具体画面","camera":"镜头和构图","dialogue":"角色：对白"}]}。不要解释。',JSON.stringify({剧情:story,前文:book.pages.slice(-6).map(p=>[p.scene,p.dialogue]),人物:book.cast.map(k=>D().characters?.[k]?.name),要求:'从最后一格接着写，保持人物和剧情连续，不要重复前文'}),{fn:'comic'});
        const j=AI.pickJson(raw);if(!Array.isArray(j.pages)||!j.pages.length)throw new Error('AI 没返回分镜');book.pages.push(...j.pages.slice(0,6).map(p=>({scene:String(p.scene||''),camera:String(p.camera||''),dialogue:String(p.dialogue||''),image:''})));book.updatedAt=Date.now();save();pages();toast('分镜写好了');
    }catch(e){toast(errText(e));}finally{b.disabled=false;b.textContent='写分镜';}};
    $('#comicPages').onclick=async e=>{
        const move=e.target.closest('[data-move]'),insert=e.target.closest('[data-insert]');
        if(insert)return add(+insert.dataset.insert+1);
        if(move){const i=+move.dataset.move;book.pages.splice(i-1,0,book.pages.splice(i,1)[0]);save();pages();return;}
        const edit=e.target.closest('[data-edit]'),redraw=e.target.closest('[data-redraw]');if(edit){const i=+edit.dataset.edit,p=book.pages[i];const scene=await ask({title:`第 ${i+1} 页画面`,input:p.scene,ok:'保存'});if(scene===null)return;p.scene=scene;const camera=await ask({title:'镜头',input:p.camera,ok:'保存'});if(camera!==null)p.camera=camera;const dialogue=await ask({title:'对白',input:p.dialogue,ok:'保存'});if(dialogue!==null)p.dialogue=dialogue;save();pages();}else if(redraw){try{await drawPage(+redraw.dataset.redraw);toast('已重画');}catch(er){toast(errText(er));}}};
    $('#comicDraw').onclick=async()=>{if(drawing){drawing=false;N.stopQueue();return;}if(book.mode==='own'){
        const input=document.createElement('input');input.type='file';input.accept='image/*';input.multiple=true;input.onchange=async()=>{for(const f of input.files){const img=await db.putImage(f);const free=book.pages.find(p=>!p.image);if(free)free.image=img.path;else book.pages.push({scene:'',camera:'',dialogue:'',image:img.path});save();}save();pages();toast('已排入图片');};input.click();return;
    }if(!book.pages.length){toast('先写分镜');return;}drawing=true;const btn=$('#comicDraw');btn.textContent='停止';try{for(let i=0;drawing&&i<book.pages.length;i++){if(!book.pages[i].image){await drawPage(i);toast(`已画第 ${i+1} 页`);}}}catch(e){if(e?.name!=='AbortError')toast(errText(e));}finally{drawing=false;btn.textContent='生成缺页';}};
    $('#comicRead').onclick=()=>{if(!book.pages.length){toast('还没有漫画页');return;}pageIndex=0;push('comicReader');};onPage.comicReader=reader;
    $('#readerPrev').onclick=()=>{pageIndex=Math.max(0,pageIndex-1);reader();};$('#readerNext').onclick=()=>{pageIndex=Math.min(book.pages.length-1,pageIndex+1);reader();};
    $('#readerEdit').onclick=async()=>{const p=book.pages[pageIndex],v=await ask({title:'改对白',input:p.dialogue||'',ok:'保存'});if(v!==null){p.dialogue=v;save();reader();}};
    $('#readerSave').onclick=async()=>{const p=book.pages[pageIndex];if(!p?.image)return;try{const result=await saveToAlbum((await comicFrame(p)).toDataURL(),`${book.name}-${pageIndex+1}.png`);toast(result==='album'?'已存到相册「智库」':'已开始下载');}catch(e){toast(errText(e));}};
}
