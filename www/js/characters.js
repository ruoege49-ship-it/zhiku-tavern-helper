import {worn,wear,isAccessory} from './wardrobe.js';
import {chooseGender,genderChoice} from './controls.js';
import { $, $$, esc, D, A, save, toast, errText, onPage, onTab, openSheet, closeSheet, push, back, tab, ask, menu, seg, segSet, longPress, M, db } from './ui.js';
import { trashPut, trashRestore, shareSheet } from './extra.js';
import { renderGen, genderOf, nextLook } from './app.js';
import * as AI from './lib/ai.js';

const C = () => D().characters ||= {};
const O = () => D().outfits ||= {};
let section = 'characters', charId = '', outfitId = '';
const genderName = g => ({ girl: '女', boy: '男', other: '其他' }[g] || '其他');
const charImage = c => c.avatar || c.image;

async function paintImages(root) {
    for (const el of root.querySelectorAll('[data-image]')) {
        const path = el.dataset.image;
        if(el.id||el.tagName!=='I'){
            el.classList.remove('has-image');
            const url=await db.preview(path);
            if(!url&&el.matches('[data-ref]'))el.remove();
            if(url&&el.dataset.image===path){el.style.backgroundImage=`url(${JSON.stringify(url)})`;el.classList.add('has-image');}
            continue;
        }
        const url=await db.preview(path);
        if(!url){el.remove();continue;}
        el.style.backgroundImage=`url(${JSON.stringify(url)})`;
        el.classList.add('has-image');
    }
}
function charCards() {
    const q=$('#charQ').value.trim().toLowerCase();
    const chars = Object.values(C()).filter(c=>!q||[c.name,c.work,...(c.aliases||[])].join(' ').toLowerCase().includes(q));
    const list = A().charView === 'list';
    if(!chars.length)return '<div class="empty"><p>还没有角色</p><button class="pbtn" id="charEmptyNew">新建角色</button></div>';
    const used=new Set(), sections=[];
    const add=(name,items)=>{items=items.filter(c=>!used.has(c.key));if(!items.length)return;items.forEach(c=>used.add(c.key));sections.push({name,items});};
    add('置顶',(A().castPins||[]).map(k=>chars.find(c=>c.key===k)).filter(Boolean));
    add('最近用过',(A().castRecent||[]).map(k=>chars.find(c=>c.key===k)).filter(Boolean));
    add('同人',chars.filter(c=>c.canonOn||c.canonTag));
    for(const name of [...new Set(chars.map(c=>c.cardName).filter(Boolean))])add(name,chars.filter(c=>c.cardName===name));
    add('自建',chars);
    const tile=c=>`<button class="char-tile${list ? ' list-mode' : ''}" data-char-id="${esc(c.key)}"><i class="char-thumb" data-image="${esc(charImage(c) || '')}">${esc((c.name || '?').slice(0,1))}</i><span class="char-tile-copy"><b>${esc(c.name || '未命名')}</b><small>${esc(c.work || genderChoice(c)?.name || genderName(genderOf(c)))}</small></span></button>`;
    return sections.map(g=>`<div class="char-group"><h2>${esc(g.name)}</h2><div class="char-subgrid">${g.items.map(tile).join('')}</div></div>`).join('');
}
// 配饰：自己标了是配饰，或者名字写着配饰，或者所有标签都是饰品类。以前「有一个饰品标签就算配饰」，整套衣服带个发饰、项链就跑进配饰里了
function outfitCards() {
    const q=$('#charQ').value.trim().toLowerCase(), filter=A().wardrobeFilter||'all';
    const byPiece=new Map();
    for(const c of Object.values(C()))for(const id of worn(c,O()).keys()){
        if(!byPiece.has(id))byPiece.set(id,[]);
        byPiece.get(id).push(c.name);
    }
    const outfits=Object.values(O()).filter(o=>{
        const accessory=isAccessory(o);
        const used=byPiece.has(o.id);
        return (!q||[o.name,...(byPiece.get(o.id)||[]),...(o.tags||[]).map(t=>t.en||t)].join(' ').toLowerCase().includes(q))&&(filter==='accessory'?accessory:filter==='unworn'?!used:!accessory);
    });
    return outfits.length ? outfits.map((o,i) => {
        const wearers = byPiece.get(o.id)||[];
        return `<button class="wardrobe-tile" data-outfit-id="${esc(o.id)}">${o.recognition?`<em>${esc(o.recognition)}</em>`:''}<i class="wardrobe-photo" data-image="${esc(o.image || '')}" style="--ratio:${i%3===1?'4/5':'3/4'}">${o.image?'':'衣'}</i><span class="wardrobe-copy"><b>${esc(o.name || '未命名')}</b><small>${esc(wearers.join('、') || '未穿')}</small></span></button>`;
    }).join('') : '<div class="empty"><p>这里还没有衣服</p><button class="pbtn" id="outfitEmptyNew">新建衣服</button></div>';
}
export function renderCharacters() {
    const wardrobe=section==='outfits';
    $('#charQ').placeholder=wardrobe?'衣服、配饰、标签':'名字、别名、原作名';
    $('#charNew').hidden=wardrobe; $('#wardrobeImport').hidden=!wardrobe; $('#charView').hidden=wardrobe; $('#wardrobeFilters').hidden=!wardrobe;
    for(const b of $('#wardrobeFilters').querySelectorAll('button'))b.classList.toggle('on',b.dataset.filter===(A().wardrobeFilter||'all'));
    $('#charList').className = 'char-list ' + (wardrobe?'as-wardrobe':A().charView === 'list' ? 'as-list' : 'as-grid');
    $('#charList').innerHTML = wardrobe ? outfitCards() : charCards();
    for(const b of $('#charView').querySelectorAll('[data-v]'))b.classList.toggle('on',b.dataset.v===(A().charView||'grid'));
    paintImages($('#charList'));
}
function createChar(name) {
    const key = M.uid('c_'); C()[key] = { key, name, aliases: [], gender: 'girl', appearance: [{ en: '1girl', zh: '女' }], nsfwBody: [], outfitMode: 'story', outfits: [], outfitId: '', negative: '', charRef: '', createdAt: Date.now() };
    save(); renderCharacters(); push('charDetail', key);
}
function createOutfit(name) {
    const id = M.uid('o_'); O()[id] = { id, name, kind:section==='outfits'&&A().wardrobeFilter==='accessory'?'accessory':'set', tags: [], image: '', createdAt: Date.now() };
    if($('#charDetail').classList.contains('on')&&C()[charId])wear(C()[charId],O()[id],O());
    save(); renderCharacters(); push('outfitDetail', id);
}
async function importCard(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let card;
    if (file.name.toLowerCase().endsWith('.json')) card = JSON.parse(new TextDecoder().decode(bytes));
    else {
        const sig = '89504e470d0a1a0a';
        if ([...bytes.slice(0,8)].map(x=>x.toString(16).padStart(2,'0')).join('') !== sig) throw new Error('这不是 PNG 角色卡');
        const dv = new DataView(bytes.buffer); let pos = 8, payload = '';
        while (pos + 12 <= bytes.length) {
            const len = dv.getUint32(pos), kind = new TextDecoder().decode(bytes.slice(pos+4,pos+8));
            if (kind === 'tEXt') { const chunk = new TextDecoder().decode(bytes.slice(pos+8,pos+8+len)); const zero=chunk.indexOf('\0'); if (['chara','ccv3'].includes(chunk.slice(0,zero))) payload=chunk.slice(zero+1); }
            pos += 12 + len; if (kind === 'IEND') break;
        }
        if (!payload) throw new Error('PNG 里没有角色卡数据');
        card = JSON.parse(decodeURIComponent(escape(atob(payload))));
    }
    const data = card.data || card; const name = String(data.name || '').trim();
    if (!name) throw new Error('角色卡没有名字');
    const key = M.uid('c_'); C()[key] = { key, name, aliases: [], gender: 'girl', appearance: [{ en: '1girl', zh: '女' }], nsfwBody: [], outfitMode: 'story', outfits: [], outfitId: '', negative: '', charRef: '', cardName: file.name, note: String(data.description || '').slice(0,6000), createdAt: Date.now() };
    save(); renderCharacters(); push('charDetail',key); toast('已读入 ' + name);
}
function renderCharDetail(key) {
    const c = C()[key]; if (!c) { back(); return; } charId=key;
    $('#charTitle').textContent = c.name; $('#charGender').textContent=(genderChoice(c)?.name||genderName(genderOf(c)))+'　'+(genderChoice(c)?.tags||'1'+genderOf(c));
    $('#charAvatar').textContent = c.avatar ? '' : (c.name || '?').slice(0,1);
    $('#charAvatar').dataset.image=c.avatar||''; $('#charAvatar').style.backgroundImage=''; paintImages($('#charDetail'));
    $('#charLooks').innerHTML = (c.appearance||[]).map((t,i)=>({t,i})).filter(({t}) => !/^1?(girl|boy|other)$/i.test(String(t.en||t))).map(({t,i})=>`<button class="tag-edit" data-look="${i}">${esc(t.en||t)}${t.zh?`<small>${esc(t.zh)}</small>`:''}</button>`).join('') + '<button class="tag-edit add" id="charAddLook">＋ 加</button>';
    const active=worn(c,O());
    const choices=new Map(active);
    for(const o of c.outfits||[])if(!choices.has(o.id))choices.set(o.id,O()[o.id]||o);
    $('#charOutfits').innerHTML = [...choices.values()].map(o=>`<button class="char-outfit-card${active.has(o.id)?' on':''}" data-wear="${esc(o.id)}"><i data-image="${esc(o.image||'')}"></i><b>${esc(o.name||'未命名')}</b><small>${active.has(o.id)?'在穿':`${(o.tags||[]).length} 个标签`}</small></button>`).join('') + '<button class="char-outfit-card add" id="charNewOutfit"><i>＋</i><b>新的一套</b></button>';
    paintImages($('#charOutfits'));
    const group = D().charRefGroups?.[c.charRef];
    $('#charRefCount').textContent=`${group?.refs?.length||0} 张`+(group?.refs?.length?`　强度 ${group.refs[0].strength??0.6}`:'');
    $('#charRefs').innerHTML = (group?.refs||[]).map(r=>`<button class="char-ref" data-ref="${esc(r.id)}" data-image="${esc(r.path)}" aria-label="角色参考图"></button>`).join('') + '<button class="char-ref add" id="charRefAdd" aria-label="添加角色参考图">＋</button>';
    paintImages($('#charRefs'));
    $('#charMore').innerHTML = `<button class="srow" data-more="alias"><span>别名</span><span class="v">${esc((c.aliases||[]).join('、'))}</span></button><button class="srow" data-more="negative"><span>这个角色的负面</span><span class="v">${esc(c.negative||'未设置')}</span></button><button class="srow" data-more="source"><span>来自哪里</span><span class="v">${esc(c.work||c.cardName||'自建')}</span></button><button class="srow" data-more="share">分享口令</button><button class="srow danger" data-more="delete">删除这个角色</button>`;
}
function renderOutfitDetail(id) {
    const o=O()[id]; if (!o) { back(); return; } outfitId=id;
    for(const b of $('#outfitKind').querySelectorAll('[data-k]')) b.classList.toggle('on',(b.dataset.k==='accessory')===isAccessory(o));
    $('#outfitTitle').textContent=o.name;
    $('#outfitAccessories').hidden=$('#outfitAddAccessory').parentElement.hidden=isAccessory(o);
    $('#retryOutfit').hidden=!o.image;
    $('#retryOutfit').disabled=['排队','识别中'].includes(o.recognition);
    $('#outfitImage').style.backgroundImage=''; $('#outfitImage span').hidden=!!o.image;
    if(o.image) db.imageUrl(o.image).then(url=>{if(outfitId===id) $('#outfitImage').style.backgroundImage=`url("${url}")`;});
    $('#outfitTags').innerHTML=(o.tags||[]).map((t,i)=>`<button class="tag-edit" data-tag="${i}">${esc(t.en||t)}${t.zh?`<small>${esc(t.zh)}</small>`:''}</button>`).join('')+'<button class="tag-edit add" id="outfitAddTag">＋ 加</button>';
    $('#outfitAccessories').innerHTML=(o.accessories||[]).map(id=>O()[id]).filter(Boolean).map(a=>`<button class="accessory-card" data-accessory="${esc(a.id)}"><i data-image="${esc(a.image||'')}"></i><b>${esc(a.name)}</b></button>`).join('')||'<p class="empty-line">还没有配饰</p>';
    paintImages($('#outfitAccessories'));
    $('#outfitWearers').innerHTML=Object.values(C()).map(c=>`<button class="srow" data-wearer="${esc(c.key)}"><i data-image="${esc(charImage(c)||'')}"></i><b>${esc(c.name)}</b><span class="box${worn(c,O()).has(id)?' on':''}"></span></button>`).join('')||'<p class="empty-line">还没有角色</p>';
    paintImages($('#outfitWearers'));
}

let recognition=Promise.resolve();
const waiting=new Set();
function enqueue(id){
    if(waiting.has(id)||!O()[id])return;
    waiting.add(id);
    const o=O()[id],path=o.image;
    o.recognition='排队';
    const update=()=>{
        renderCharacters();
        if(id===outfitId&&$('#outfitDetail').classList.contains('on')&&O()[id])renderOutfitDetail(id);
        save();
    };
    update();
    recognition=recognition.then(async()=>{
        if(o!==O()[id]||o.image!==path)return;
        const api=AI.currentApi();
        try{
            if(!api?.key)throw Error('missing key');
            o.recognition='识别中';update();
            const raw=await AI.askVision('识别衣服和配饰，不要人物外貌和背景。只输出 JSON：{"name":"简短中文衣服名","tags":[{"en":"English Danbooru tag","zh":"中文"}]}','识别这件衣服',await db.imageDataUrl(path),{fn:'vision',maxTokens:3000});
            const data=AI.pickJson(raw);
            if(!Array.isArray(data?.tags)||!data.tags.some(t=>t?.en))throw Error('没有返回衣服标签');
            if(o!==O()[id]||o.image!==path)return;
            const tags=o.tags||=[];
            for(const t of data.tags)if(t?.en&&!tags.some(old=>(old.en||old)===t.en))tags.push({en:String(t.en),zh:String(t.zh||'')});
            if(o.name==='新衣服')o.name=String(data.name||tags[0]?.zh||tags[0]?.en||o.name);
            delete o.recognition;syncOutfit(o);
        }catch(e){
            o.recognition='没识别';
            if([401,403].includes(e.status)||/missing key|key is missing/i.test(e.message))
                toast(`衣服识别没做：${api?.name||'AI'} 接口还没填 key\n图都存好了，填完 key 再点「重试」`,{err:false,icon:'key',action:'去填',actionIcon:'edit',onAction:()=>push('preset')});
            else toast('衣服识别没成功：'+(e.status||'')+' '+(e.status===429?'请求太频繁':e.status>=500?'接口暂时不可用':e.status?'请检查模型是否支持读图':'网络或返回格式异常'),{action:'详情',actionIcon:'info',onAction:()=>ask({title:'识别详情',desc:e.message,ok:'知道了'})});
        }
    }).catch(e=>toast(errText(e))).finally(()=>{waiting.delete(id);update();});
}
function quickWear(){
    const root=$('#sh-quickWear'),a=A();
    const chars=[...new Set([...a.cast,...Object.keys(C())])].map(k=>C()[k]||a.projectCast?.[k]).filter(Boolean);
    let c=chars[0],part=false;
    function draw(){
        const current=c&&nextLook(a.projectCast?.[c.key]||c);
        const active=current?worn(current,O()):new Map();
        const choices=new Map([...(current?.outfits||[]),...Object.values(O())].map(o=>[o.id,o]));
        const options=[...choices.values()].filter(o=>isAccessory(o)===part);
        root.innerHTML=`<header><b>下一张穿搭</b><button id="wearDone">完成</button></header>
        <div class="wearPeople">${chars.map(x=>`<button data-person="${esc(x.key)}" aria-pressed="${x===c}"><i data-image="${esc(charImage(x)||'')}">${esc(x.name?.[0]||'人')}</i>${esc(x.name||'角色')}${a.cast.includes(x.key)?' ✓':''}</button>`).join('')}</div>
        ${c?`<div class="wearKinds">${a.nextLooks?.[c.key]?'<button id="resetWear">恢复默认</button>':''}<button data-piece="0" aria-pressed="${!part}">整套</button><button data-piece="1" aria-pressed="${part}">配饰</button><button data-closet>衣柜</button></div>
        <div class="wearChoices">${options.map(o=>`<button data-dress="${esc(o.id)}" aria-pressed="${active.has(o.id)}"><i data-image="${esc(o.image||'')}">${esc(o.name?.[0]||'衣')}</i><span>${esc(o.name||'未命名')}</span>${active.has(o.id)?'<b>✓</b>':''}</button>`).join('')||'<p>衣柜里还没有这一类</p>'}</div>
        <p>${a.cast.includes(c.key)?'仅用于下次生成，不改角色默认穿搭':'换衣后会把这个角色加入生图'}</p>`:'<button id="wearNew" class="prim">新建角色</button>'}`;
        paintImages(root);
        root.querySelector('[data-person][aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
        root.onclick=e=>{
            const b=e.target.closest('button');if(!b)return;
            if(b.id==='wearDone')return closeSheet();
            if(b.id==='resetWear'){delete a.nextLooks[c.key];save({flush:true});renderGen();draw();return;}
            if(b.id==='wearNew'||b.hasAttribute('data-closet')){
                closeSheet();tab('char');$('#charTabs [data-t="'+(c?'outfits':'characters')+'"]').click();
                if(!c)$('#charNew').click();return;
            }
            if(b.dataset.person){c=chars.find(x=>x.key===b.dataset.person);draw();return;}
            if(b.dataset.piece!=null){part=b.dataset.piece==='1';draw();return;}
            const o=choices.get(b.dataset.dress);if(!o)return;
            const y=root.querySelector('.wearChoices').scrollTop;
            const draft=structuredClone(current);
            wear(draft,o,O());
            if(!o.tags?.length&&worn(draft,O()).has(o.id))return toast('这件衣服还没有标签，请到衣柜补充');
            a.nextLooks||={};
            const look={token:M.uid('look')};
            for(const k of ['outfits','outfitMode','outfitId','accessoryIds','mutedAccessories'])
                look[k]=draft[k]??(k==='outfitId'?'':k==='outfitMode'?'story':[]);
            a.nextLooks[c.key]=look;
            if(!a.cast.includes(c.key))a.cast.push(c.key);
            save({flush:true});renderGen();
            if(!part&&a.cast.length===1)return closeSheet();
            draw();root.querySelector('.wearChoices').scrollTop=y;
        };
    }
    openSheet('quickWear');draw();
}
export function initCharacters() {
    $('#quickWear').onclick=quickWear;
    onTab['char:back']=renderCharacters;
    onPage['charDetail:back']=()=>renderCharDetail(charId);
    onTab.char=renderCharacters; onPage.charDetail=renderCharDetail; onPage.outfitDetail=renderOutfitDetail;
    seg($('#charTabs'),v=>{section=v;renderCharacters();});
    $('#wardrobeFilters').onclick=e=>{const b=e.target.closest('[data-filter]');if(!b)return;A().wardrobeFilter=b.dataset.filter;save();renderCharacters();};
    $('#wardrobeImport').onclick=()=>$('#wardrobeFiles').click();
    $('#wardrobeFiles').onchange=async e=>{
        const files=[...e.target.files];e.target.value='';let count=0, imported=[];
        for(const file of files){
            try{const im=await db.putImage(file);const id=M.uid('o_');O()[id]={id,name:'新衣服',...(A().wardrobeFilter==='accessory'?{kind:'accessory'}:{}),recognition:'排队',tags:[],image:im.path,createdAt:Date.now()};imported.push({id,path:im.path});count++;}
            catch(er){toast(errText(er));}
        }
        if(count){await save({flush:true});renderCharacters();toast(`已导入 ${count} 张衣服图片`);}
        for(const {id} of imported)enqueue(id);
    };
    $('#retryOutfit').onclick=()=>enqueue(outfitId);
    for(const o of Object.values(O()))if(['排队','识别中'].includes(o?.recognition))o.recognition='没识别';
    $('#charView').onclick=e=>{const b=e.target.closest('[data-v]');if(!b)return;A().charView=b.dataset.v;save();renderCharacters();};
    $('#charQ').oninput=renderCharacters;
    const add=async()=>{
        if(section==='characters'){
            const v=await menu('加入角色',[{t:'新建角色'},{t:'导入角色卡文件'}]);
            if(v===0){const name=await ask({title:'角色名字',ok:'新建',input:''});if(name)createChar(name);}
            if(v===1){const input=document.createElement('input');input.type='file';input.accept='.png,.json,image/png,application/json';input.onchange=async()=>{try{if(input.files[0])await importCard(input.files[0]);}catch(e){toast(errText(e));}};input.click();}
        }else{const name=await ask({title:'衣服名字',ok:'新建',input:''});if(name)createOutfit(name);}
    };
    $('#charNew').onclick=add;
    $('#charList').onclick=e=>{const c=e.target.closest('[data-char-id]'),o=e.target.closest('[data-outfit-id]');if(c)push('charDetail',c.dataset.charId);else if(o)push('outfitDetail',o.dataset.outfitId);else if(e.target.closest('#charEmptyNew,#outfitEmptyNew'))add();};
    longPress($('#charList'),'[data-outfit-id]',(_,el)=>push('outfitDetail',el.dataset.outfitId));
    longPress($('#charList'),'[data-char-id]',async(_,el)=>{
        const key=el.dataset.charId, i=await menu(C()[key].name,[{t:'编辑',ic:'edit'},{t:'置顶',ic:'star'}]);
        if(i===0)push('charDetail',key);
        if(i===1){A().castPins=[key,...A().castPins.filter(x=>x!==key)];save();renderCharacters();}
    });
    $('#charGender').onclick=()=>chooseGender(C()[charId],()=>{renderCharDetail(charId);renderCharacters();});
    $('#charRename').onclick=async()=>{const c=C()[charId],name=await ask({title:'改角色名',ok:'保存',input:c.name});if(name){c.name=name;save();renderCharDetail(charId);renderCharacters();}};
    $('#charUse').onclick=()=>{if(A().projectCast)delete A().projectCast[charId];A().cast=[charId,...A().cast.filter(x=>x!==charId)];save();back();tab('gen');renderGen();toast('已选进生图');};
    $('#charLooks').onclick=async e=>{if(e.target.closest('#charAddLook')){const t=await ask({title:'添加外貌标签',ok:'添加',input:''});if(t){C()[charId].appearance.push({en:t,zh:''});save();renderCharDetail(charId);}return;}const b=e.target.closest('[data-look]');if(!b)return;const c=C()[charId],i=+b.dataset.look,t=c.appearance[i];const v=await ask({title:'修改标签（清空即删除）',ok:'保存',input:t.en||t});if(v===null)return;if(v)c.appearance[i]={...t,en:v};else c.appearance.splice(i,1);save();renderCharDetail(charId);};
    $('#charFromImage').onclick=()=>{const input=document.createElement('input');input.type='file';input.accept='image/*';input.onchange=async()=>{const f=input.files[0];if(!f)return;try{const data=await db.blobToDataUrl(f);const raw=await AI.askVision('只输出 JSON：{"tags":[{"en":"English Danbooru tag","zh":"中文"}]}。识别人物的发型、眼睛、身体外貌，不写衣服或背景。', '识别这张图的人物外貌', data,{fn:'vision'});const tags=AI.pickJson(raw).tags;if(!Array.isArray(tags))throw new Error('AI 没返回外貌标签');C()[charId].appearance.push(...tags.filter(t=>t.en).map(t=>({en:String(t.en),zh:String(t.zh||'')})));save();renderCharDetail(charId);toast('已读入外貌');}catch(er){toast(errText(er));}};input.click();};
    $('#charAvatar').onclick=()=>{const input=document.createElement('input');input.type='file';input.accept='image/*';input.onchange=async()=>{if(!input.files[0])return;const im=await db.putImage(input.files[0]);C()[charId].avatar=im.path;save();renderCharDetail(charId);renderCharacters();};input.click();};
    $('#charPickOutfit').onclick=async()=>{
        const list=Object.values(O()),c=C()[charId],active=worn(c,O());
        if(!list.length)return toast('衣柜还是空的');
        const i=await menu('选穿，再点脱下',list.map(o=>({t:o.name,ic:active.has(o.id)?'check':isAccessory(o)?'star':'user'})));
        if(i==null)return;
        wear(c,list[i],O());if(A().projectCast)delete A().projectCast[c.key];save();renderGen();renderCharDetail(charId);
    };
    $('#charOutfits').onclick=e=>{if(e.target.closest('#charNewOutfit')){createOutfit('新的一套');return;}const b=e.target.closest('[data-wear]');if(!b)return;const c=C()[charId];const o=O()[b.dataset.wear]||c.outfits.find(x=>x.id===b.dataset.wear);if(!o)return;wear(c,o,O());if(A().projectCast)delete A().projectCast[c.key];save();renderGen();renderCharDetail(charId);};
    $('#charRefFile').onchange=async e=>{const c=C()[charId];D().charRefGroups||={};if(!c.charRef){c.charRef=M.uid('cr_');D().charRefGroups[c.charRef]={id:c.charRef,name:c.name,refs:[]};}for(const f of e.target.files){const im=await db.putImage(f);D().charRefGroups[c.charRef].refs.push({id:M.uid('r_'),path:im.path,type:'character',strength:.6});}e.target.value='';save();renderCharDetail(charId);};
    $('#charRefs').onclick=async e=>{if(e.target.closest('#charRefAdd')){$('#charRefFile').click();return;}const b=e.target.closest('[data-ref]');if(!b)return;const c=C()[charId],g=D().charRefGroups[c.charRef];if(await ask({title:'删除这张角色参考？',ok:'删除',danger:true})){g.refs=g.refs.filter(r=>r.id!==b.dataset.ref);save();renderCharDetail(charId);}};
    $('#charGenerate').onclick=e=>{const b=e.target.closest('[data-shot]');if(!b)return;A().cast=[charId];A().gen.pos=({portrait:'portrait, face focus',bust:'upper body',fullbody:'full body'}[b.dataset.shot]);save();back();tab('gen');renderGen();$('#go').click();};
    $('#charMore').onclick=async e=>{const k=e.target.closest('[data-more]')?.dataset.more;if(!k)return;const c=C()[charId];if(k==='share'){shareSheet({kind:'character',item:c});return;}if(k==='delete'){if(!(await ask({title:'删除这个角色？',ok:'删除',danger:true})))return;const row=trashPut({kind:'char',name:c.name,cover:c.avatar||'',payload:{c:structuredClone(c)}});delete C()[charId];A().cast=A().cast.filter(x=>x!==charId);save();back();renderCharacters();toast('已放进回收站',{action:'撤销',onAction:()=>{trashRestore(row);renderCharacters();}});return;}const field={alias:'aliases',negative:'negative',source:'work'}[k];const old=k==='alias'?(c.aliases||[]).join('、'):c[field]||'';const v=await ask({title:k==='alias'?'别名':k==='negative'?'负面标签':'来自哪里',ok:'保存',input:old});if(v===null)return;c[field]=k==='alias'?v.split(/[、,，]/).map(x=>x.trim()).filter(Boolean):v;save();renderCharDetail(charId);};
    $('#outfitRename').onclick=async()=>{const o=O()[outfitId],name=await ask({title:'改衣服名',ok:'保存',input:o.name});if(name){o.name=name;syncOutfit(o);save();renderOutfitDetail(outfitId);renderCharacters();}};
    $('#outfitFile').onchange=async e=>{if(!e.target.files[0])return;const im=await db.putImage(e.target.files[0]);O()[outfitId].image=im.path;O()[outfitId].recognition='没识别';syncOutfit(O()[outfitId]);save();renderOutfitDetail(outfitId);};
    $('#outfitTags').onclick=async e=>{if(e.target.closest('#outfitAddTag')){const t=await ask({title:'添加衣服标签',ok:'添加',input:''});if(t){O()[outfitId].tags.push({en:t,zh:''});syncOutfit(O()[outfitId]);save();renderOutfitDetail(outfitId);}return;}const b=e.target.closest('[data-tag]');if(!b)return;const o=O()[outfitId],i=+b.dataset.tag,t=o.tags[i];const v=await ask({title:'修改标签（清空即删除）',ok:'保存',input:t.en||t});if(v===null)return;if(v)o.tags[i]={...t,en:v};else o.tags.splice(i,1);syncOutfit(o);save();renderOutfitDetail(outfitId);};
    $('#outfitAddAccessory').onclick=async()=>{const choices=Object.values(O()).filter(o=>isAccessory(o)&&o.id!==outfitId&&!(O()[outfitId].accessories||[]).includes(o.id));if(!choices.length){toast('衣柜里没有可搭配的配饰');return;}const pick=await menu('搭一件',choices.map(o=>({t:o.name})));if(pick==null)return;const o=O()[outfitId];o.accessories||=[];o.accessories.push(choices[pick].id);syncOutfit(o);save();renderOutfitDetail(outfitId);};
    $('#outfitAccessories').onclick=async e=>{const b=e.target.closest('[data-accessory]');if(!b)return;const o=O()[outfitId];if(await ask({title:'移除这件配饰？',ok:'移除'})){o.accessories=(o.accessories||[]).filter(id=>id!==b.dataset.accessory);syncOutfit(o);save();renderOutfitDetail(outfitId);}};
    $('#outfitAi').onclick=async()=>{try{const o=O()[outfitId],raw=await AI.askLLM('为角色设计一套衣服，只输出英文 Danbooru 标签，用逗号分隔，不写人物外貌或背景。',o.name,{fn:'outfit'});o.tags=raw.split(',').map(t=>({en:t.trim(),zh:''})).filter(t=>t.en);syncOutfit(o);save();renderOutfitDetail(outfitId);toast('已写好衣服标签');}catch(e){toast(errText(e));}};
    $('#outfitWearers').onclick=e=>{const b=e.target.closest('[data-wearer]');if(!b)return;const c=C()[b.dataset.wearer],o=O()[outfitId];wear(c,o,O());if(A().projectCast)delete A().projectCast[c.key];save();renderGen();renderOutfitDetail(outfitId);renderCharacters();};
    $('#outfitShare').onclick=()=>shareSheet({kind:'outfit',item:O()[outfitId]});
    $('#outfitKind').onclick=e=>{const b=e.target.closest('[data-k]');const o=O()[outfitId];if(!b||!o)return;if(isAccessory(o)!==(b.dataset.k==='accessory')){
            const users=Object.values(C()).filter(c=>worn(c,O()).has(o.id));
            if(b.dataset.k==='set'&&users.some(c=>c.outfitMode==='fixed'&&c.outfitId!==o.id))return toast('请先从当前搭配中取下配饰');
            o.kind=b.dataset.k;
            for(const c of users){
                if(isAccessory(o)){c.outfitId='';c.outfitMode='story';c.accessoryIds=[...new Set([...(c.accessoryIds||[]),o.id])];}
                else{c.accessoryIds=(c.accessoryIds||[]).filter(x=>x!==o.id);c.outfitMode='fixed';c.outfitId=o.id;}
            }
        }else o.kind=b.dataset.k;
        syncOutfit(o);save();renderGen();renderOutfitDetail(outfitId);renderCharacters();};
    $('#outfitDelete').onclick=async()=>{const o=O()[outfitId];if(!(await ask({title:`删除「${o.name}」？`,ok:'删除',danger:true})))return;const row=trashPut({kind:'outfit',name:o.name,cover:o.image||'',payload:{o:structuredClone(o),parents:Object.values(O()).filter(t=>t.accessories?.includes(o.id)).map(t=>t.id),owners:Object.values(C()).filter(c=>c.outfits?.some(x=>x.id===o.id)||c.outfitId===o.id||c.accessoryIds?.includes(o.id)).map(c=>({key:c.key,active:c.outfitId===o.id,extra:c.accessoryIds?.includes(o.id)}))}});delete O()[outfitId];for(const other of Object.values(O())){other.accessories=(other.accessories||[]).filter(id=>id!==outfitId);syncOutfit(other);}for(const c of Object.values(C())){c.accessoryIds=(c.accessoryIds||[]).filter(id=>id!==outfitId);c.outfits=(c.outfits||[]).filter(x=>x.id!==outfitId);if(c.outfitId===outfitId){c.outfitId='';c.outfitMode='story';}}save();back();renderCharacters();toast('已放进回收站',{action:'撤销',onAction:()=>{trashRestore(row);renderCharacters();}});};
}
function syncOutfit(o){for(const c of Object.values(C()))c.outfits=(c.outfits||[]).map(x=>x.id===o.id?{...o}:x);}
