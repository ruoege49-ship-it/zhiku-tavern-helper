// 画师库：画师串 / 单个画师 / 收藏，两列瀑布流；新建、编辑、随机一串、长按多选组成画师串、例图
import { $, $$, esc, D, A, save, toast, errText, onPage, onTab, openSheet,closeSheet,push, back, tab, ask, menu, pick, longPress, M, db } from './ui.js';
import * as N from './lib/nai.js';
import { renderGen,applyParamSet } from './app.js';
import { ico, row } from './kit.js';
import { isBlocked, blockSheet, unblock, artistSkip, trashPut, trashRestore, recordVersion, shareSheet, checkClipboardCode } from './extra.js';
import { openBatchArt } from './queue.js';

let filterTag='';
let kind = 'str', q = '', shown = 0, list = [], hA = 0, hB = 0, obs = null, gen = 0, loading = false;
const sel = new Set(); let selecting = false,deleting=false;
let covers;
function watchCovers(){
    covers||=new IntersectionObserver(entries=>{
        for(const {target:img,isIntersecting} of entries){
            if(!isIntersecting)continue;
            covers.unobserve(img);
            const paths=JSON.parse(img.dataset.sources);
            let n=0;
            const next=async()=>{
                while(n<paths.length&&img.isConnected){
                    const url=await db.imageUrl(paths[n++]).catch(()=>'');
                    if(!url||url===img.src&&img.naturalWidth===0&&img.complete)continue;
                    const probe=new Image();probe.src=url;
                    try{await probe.decode();}catch{continue;}
                    if(img.isConnected){img.src=url;img.parentElement.style.aspectRatio=probe.naturalWidth+'/'+probe.naturalHeight;}
                    return;
                }
                if(!img.isConnected)return;
                if(img.naturalWidth){
                    img.parentElement.insertAdjacentHTML('afterend','<span class="previewOnly">仅缩略图</span>');
                }else{
                    img.parentElement.remove();
                }
            };
            next();
        }
    },{root:$('#libScroll'),rootMargin:'160px'});
    for(const img of $$('#lib img[data-sources]:not([data-watched])')){
        img.dataset.watched='1';covers.observe(img);
    }
}

export function setActive(ref, { quiet = false } = {}) {
    const d = D(); if (!ref || !d.active || !M.sameRef(ref,d.active)) delete A().gen.model; d.active = ref;
    if(ref?.type==='group'){
        const g=d.groups[ref.id],p=A().paramSets.find(p=>p.id===g?.paramId);
        if(p)applyParamSet(p);
        if(g?.model)A().gen.model=g.model;
    }
    if (ref) M.touchRecent(d, ref); save(); renderGen();
    $$('#lib .art').forEach(b => b.classList.toggle('cur', !!ref && b.dataset.t === ref.type && b.dataset.id === ref.id));
    if (!quiet && ref) toast('已换成 ' + M.ticketName(d, ref));
}
const nameOf = (d, r) => M.ticketName(d, r);
function itemsFor() {
    const d = D(), ql = q.toLowerCase();
    const hay = (r, it) => (nameOf(d, r) + ' ' + (it.note || '') + ' ' + (r.type === 'group' ? M.ticketString(d, r) : it.tag)).toLowerCase();
    let out;
    if (kind === 'one') out = Object.values(d.artists).map(a => ({ type: 'artist', id: a.id, it: a })).sort((x, y) => x.it.tag.localeCompare(y.it.tag));
    else if (kind === 'fav') out = [...Object.values(d.groups).filter(g => g.fav).map(g => ({ type: 'group', id: g.id, it: g })), ...Object.values(d.artists).filter(a => a.fav).map(a => ({ type: 'artist', id: a.id, it: a }))];
    else out = Object.values(d.groups).map(g => ({ type: 'group', id: g.id, it: g })).sort((x, y) => (y.it.usedAt || y.it.createdAt || 0) - (x.it.usedAt || x.it.createdAt || 0));
    if(filterTag)out=out.filter(x=>x.it.collections?.includes(filterTag));
    return ql ? out.filter(x => hay(x, x.it).includes(ql)) : out;
}
function counts() {
    const d = D();
    const fav = Object.values(d.groups).filter(g => g.fav).length + Object.values(d.artists).filter(a => a.fav).length;
    const [a, b, c] = $$('#libTabs button');
    a.textContent = `画师串 ${Object.keys(d.groups).length}`; b.textContent = `单个画师 ${Object.keys(d.artists).length}`; c.textContent = `收藏 ${fav}`;
}
function updateArtistBlock(){
    const b=$('#aeBlock');
    if(!b||editing?.type!=='artist')return;
    const blocked=isBlocked(editing);
    b.innerHTML=ico(blocked?'undo':'ban',16)+(blocked?'移出黑名单':'加入黑名单');
    b.onclick=()=>{if(isBlocked(editing)){unblock(editing);updateArtistBlock();}else blockSheet(editing);};
}
export function renderLib() {
    updateArtistBlock();
    $('#viewer')?.dispatchEvent(new Event('artistchange'));
    const tags=Object.values(D().collections||{});
    if(!tags.some(c=>c.id===filterTag))filterTag='';
    $('#tagFilters').innerHTML=[{id:'',name:'全部'},...tags].map(c=>'<button data-tag="'+esc(c.id)+'" class="'+(filterTag===c.id?'on':'')+'">'+esc(c.name)+'</button>').join('')+'<button id="addTag">＋ 标签</button>';
    covers?.disconnect();counts(); list = itemsFor(); shown = 0; hA = hB = 0; gen++; loading = false;
    $('#colA').innerHTML = ''; $('#colB').innerHTML = '';
    $('#libMore').textContent = list.length ? '' : (q ? '没找到「' + q + '」' : kind === 'fav' ? '在画师串的更多菜单里收藏' : '画师库还是空的，点右上角 + 新建，或者到设置 → 数据导入');
    more();
}
async function more() {
    if (loading || shown >= list.length) return;
    loading = true; const my = gen;
    const d = D(), part = list.slice(shown, shown + 30);
    // 先把这一批的缩略图都拿到，再一次性按顺序插进去（中途重新渲染了就丢掉）
    const rows = await Promise.all(part.map(async x => {
        const r = { type: x.type, id: x.id }, cov = (x.it.cover && x.it.images.find(i => i.path === x.it.cover)) || M.ticketCover(d, r);
        const t = cov ? await db.thumbUrl(cov.path).catch(() => null) : null;
        return { x, r, cov, t };
    }));
    if (my !== gen) return;
    shown += part.length;
    let A = '', B = '';
    for (const { x, r, cov, t } of rows) {
        const ratio = t?.w && t?.h ? t.h / t.w : 0.67;
        const cur = M.sameRef(r, d.active), s = sel.has(x.type + ':' + x.id);
        const sub = x.type === 'group' ? [`${x.it.members.length} 位`, x.it.model ? modelShort(x.it.model) : '', x.it.note || ''].filter(Boolean).join('　') : [x.it.note || '', x.it.images.length ? x.it.images.length + ' 张例图' : ''].filter(Boolean).join('　');
        const sources=cov?[...new Set([cov.path,...x.it.images.filter(i=>!i.nsfw).map(i=>i.path)].filter(db.canResolve))]:[];
        const ph=sources.length?`<span class="ph" style="aspect-ratio:${(1/ratio).toFixed(4)}"><img draggable="false" data-sources="${esc(JSON.stringify(sources))}" ${t?.url?'src="'+esc(t.url)+'"'+(t.w?' data-preview="1"':''):''} alt="" loading="lazy"></span>`:'';
        const html = `<div class="artWrap"><button title="${x.type==='artist'?'查看画师':'单击使用，双击编辑'}" class="art${cur ? ' cur' : ''}${s ? ' sel' : ''}" data-t="${x.type}" data-id="${esc(x.id)}">${ph}${s ? '<span class="tick">✓</span>' : ''}${isBlocked(r) ? `<span class="banb" aria-label="拉黑了">${ico('ban', 18)}</span>` : ''}<b>${esc(nameOf(d, r))}</b>${sub?'<small>'+esc(sub)+'</small>':''}${x.it.collections?.length?'<small class="artTags">'+esc(x.it.collections.map(k=>d.collections[k]?.name).filter(Boolean).join(' '))+'</small>':''}</button>${x.type==='group'?'<button class="artMenu" aria-label="画师串操作">'+ico('more',18)+'</button><button class="quickDel" aria-label="删除画师串">'+ico('trash',18)+'</button>':''}</div>`;
        const h = (sources.length?ratio * 170:0) + 64 + Math.ceil(nameOf(d, r).length / 9) * 20;
        if (hA <= hB) { A += html; hA += h; } else { B += html; hB += h; }
    }
    $('#colA').insertAdjacentHTML('beforeend', A); $('#colB').insertAdjacentHTML('beforeend', B);
    watchCovers();loading = false;
    // 还没填满一屏就接着加载
    const m = $('#libMore').getBoundingClientRect(); if (m.top < innerHeight + 600) more();
}
const modelShort = m => (N.MODELS.find(x => x[0] === m)?.[1] || m).replace('NAI Diffusion ', 'NAI ');

function selUi() { $('#lib').classList.toggle('picking',selecting);
    $('#lib').classList.toggle('deleting',deleting);
    $('#batchDelete').setAttribute('aria-label',deleting?'取消批量删除':'批量删除');
    $('#batchDelete').innerHTML=deleting?ico('x',22):'<svg class="i" width="22" height="22" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="m9 9 6 6m0-6-6 6"/></svg>';
    $('#deleteBar').hidden=!deleting;
    $('#delCount').textContent='已选 '+sel.size;
    $('#delAll').textContent=list.length&&sel.size===list.length?'全不选':'全选';
    $('#delConfirm').disabled=!sel.size;
    $('#selBar').hidden = !selecting||deleting; $('#selN').textContent = `选了 ${sel.size} 位`; }
function toggleSel(b, on) { const k = b.dataset.t + ':' + b.dataset.id; if (on ?? !sel.has(k)) sel.add(k); else sel.delete(k); const has = sel.has(k); b.classList.toggle('sel', has); b.querySelector('.tick')?.remove(); if (has) b.insertAdjacentHTML('afterbegin', '<span class="tick">✓</span>'); selUi(); }
function endSel() { deleting=false;selecting = false; sel.clear(); $$('#lib .art.sel').forEach(b => { b.classList.remove('sel'); b.querySelector('.tick')?.remove(); }); selUi(); }

function newTag(name){
    const d=D(),n=name?.trim().replace(/^#/,'').trim();
    if(!n)return;
    const old=Object.values(d.collections).find(c=>c.name===n);if(old)return old.id;
    const id=M.uid('c_');d.collections[id]={id,name:n,createdAt:Date.now()};return id;
}
async function editTag(id){
    const d=D(),c=d.collections[id];if(!c)return;
    const op=await menu(c.name,[{t:'改名'},{t:'删除标签',danger:true}]);
    if(op===0){
        const name=await ask({title:'标签名称',input:c.name,ok:'保存'});if(!name)return;
        if(Object.values(d.collections).some(x=>x!==c&&x.name===name))return toast('已有同名标签');
        c.name=name;
    }else if(op===1&&await ask({title:'删除「'+c.name+'」？',desc:'画师和画师串会保留',danger:true,ok:'删除'})){
        for(const it of [...Object.values(d.groups),...Object.values(d.artists)])it.collections=(it.collections||[]).filter(k=>k!==id);
        delete d.collections[id];
    }else return;
    save({flush:true});endSel();renderLib();
}
export function editTags(r){
    const d=D(),t=M.resolveTicket(d,r);if(!t)return;
    const fields=$('#panelFields'),done=$('#panelDone');
    $('#panelTitle').textContent='编辑标签';
    fields.innerHTML='<input class="line" id="newTagName" placeholder="新标签，多项用逗号分隔">'+Object.values(d.collections).map(c=>'<label class="checkC"><input type="checkbox" value="'+esc(c.id)+'" '+(t.item.collections?.includes(c.id)?'checked':'')+'>'+esc(c.name)+'</label>').join('');
    done.textContent='保存';
    done.onclick=()=>{
        const keys=[...fields.querySelectorAll('input:checked')].map(el=>el.value);
        t.item.collections=[...new Set([...keys,...$('#newTagName').value.split(/[,，]/).map(newTag).filter(Boolean)])];
        closeSheet();save({flush:true});renderLib();
        if($('#aeTags')&&editing&&M.sameRef(editing,r))$('#aeTags').textContent=tagTitle(t.item);
    };
    openSheet('panel');fields.scrollTop=0;
}
const tagTitle=it=>'标签　'+((it.collections||[]).map(k=>D().collections[k]?.name).filter(Boolean).join('、')||'添加');
export function initLib() {
    selUi();
    $('#tagFilters').onclick=async e=>{
        const b=e.target.closest('button');if(!b)return;
        if(b.id==='addTag'){
            const id=newTag(await ask({title:'新建标签',input:'',ok:'添加'}));if(!id)return;
            save();renderLib();return;
        }
        filterTag=b.dataset.tag;endSel();renderLib();$('#libScroll').scrollTop=0;
    };
    longPress($('#tagFilters'),'[data-tag]',(_,b)=>editTag(b.dataset.tag));
    $('#batchDelete').onclick=()=>{
        if(deleting)return endSel();
        deleting=selecting=true;selUi();
    };
    $('#delCancel').onclick=endSel;
    $('#delAll').onclick=()=>{
        const clear=sel.size===list.length;sel.clear();
        if(!clear)for(const x of list)sel.add(x.type+':'+x.id);
        $$('#lib .art').forEach(b=>toggleSel(b,!clear));selUi();
    };
    $('#delConfirm').onclick=async()=>{
        const d=D(),picked=list.filter(x=>sel.has(x.type+':'+x.id));
        if(!picked.length)return;
        const groups=picked.filter(x=>x.type==='group').map(x=>x.it);
        const artists=picked.filter(x=>x.type==='artist').map(x=>x.it);
        const artistIds=new Set(artists.map(a=>a.id)),links=[];
        for(const g of Object.values(d.groups)){
            if(groups.includes(g))continue;
            g.members.forEach((m,idx)=>{if(artistIds.has(m.artistId))links.push({gid:g.id,idx,m});});
        }
        const note=links.length?'另有 '+new Set(links.map(l=>l.gid)).size+' 个画师串会移除这些成员。':'';
        if(!await ask({title:'删除选中的 '+picked.length+' 项？',desc:`画师串 ${groups.length} 个，画师 ${artists.length} 位。${note}可从回收站恢复。`,ok:'移入回收站',danger:true}))return;
        const id=trashPut({kind:'artBatch',name:'批量删除 '+picked.length+' 项',payload:structuredClone({groups,artists,links,active:d.active})});
        for(const g of groups)M.deleteGroup(d,g.id);
        for(const a of artists)M.deleteArtist(d,a.id);
        endSel();save({flush:true});renderLib();renderGen();toast('已移入回收站',{action:'撤销',onAction:()=>trashRestore(id)});
    };
    onTab.lib = () => { if (!list.length || $('#colA').children.length === 0) renderLib(); };
    $('#libQ').addEventListener('input', () => { q = $('#libQ').value.trim(); if(deleting)sel.clear();renderLib();selUi(); });
    $('#libTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $$('#libTabs button').forEach(x => x.classList.toggle('on', x === b)); kind = b.dataset.t; endSel(); renderLib(); $('#libScroll').scrollTop = 0; });
    obs = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) more(); }, { root: $('#libScroll'), rootMargin: '600px' });
    obs.observe($('#libMore'));
    const cols = $('#lib .cols');
    let pendingTap;
    const cancelTap=()=>{clearTimeout(pendingTap?.timer);pendingTap=null;};
    document.addEventListener('pointerdown',e=>{
        if(pendingTap && e.target.closest('.art')!==pendingTap.card) {
            const use=pendingTap.use;cancelTap();use();
        }
    },true);
    cols.addEventListener('keydown',e=>{
        const b=e.target.closest('.art');
        if(b&&e.key==='F2'&&!selecting){
            e.preventDefault();cancelTap();push('artEdit',{type:b.dataset.t,id:b.dataset.id});
        }
    });
    cols.addEventListener('click', e => {
        const more=e.target.closest('.artMenu');
        if(more&&!selecting){groupMenu({type:'group',id:more.parentNode.querySelector('.art').dataset.id});return;}
        const del=e.target.closest('.quickDel');
        if(del&&!selecting){
            const id=del.parentNode.querySelector('.art').dataset.id;
            delTicket({type:'group',id});return;
        }
        const b = e.target.closest('.art'); if (!b) return;
        const r = { type: b.dataset.t, id: b.dataset.id };
        if (selecting) { if (deleting||r.type === 'artist') toggleSel(b); return; }
        if(r.type==='artist'){cancelTap();push('artEdit',r);return;}
        if(pendingTap?.card===b){
            cancelTap();push('artEdit',r);return;
        }
        cancelTap();
        const use=()=>{if(b.isConnected&&!selecting&&M.resolveTicket(D(),r))setActive(r);};
        if(e.detail===0&&!e.pointerType)return use();
        pendingTap={card:b,use,timer:setTimeout(()=>{pendingTap=null;use();},310)};
    });
    // 长按：单个画师进入多选（按住滑动连选）；画师串弹菜单
    let sweep = null;
    longPress(cols, '.art', (e, b) => {
        cancelTap();if(deleting){toggleSel(b);return;}
        if (b.dataset.t === 'artist') { selecting = true; toggleSel(b, true); sweep = { on: true }; try { cols.setPointerCapture(e.pointerId); } catch { } return; }
        editTags({type:b.dataset.t,id:b.dataset.id});
    });
    cols.addEventListener('pointermove', e => { if (!sweep) return; const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.art[data-t=artist]'); if (el && !sel.has('artist:' + el.dataset.id)) toggleSel(el, true); });
    const stop = () => { sweep = null; }; cols.addEventListener('pointerup', stop); cols.addEventListener('pointercancel', stop);
    $('#selClear').onclick = endSel;
    $('#selMore').onclick = async () => {
        const refs = [...sel].map(k => ({ type: 'artist', id: k.split(':')[1] }));
        const i = await menu(`选了 ${sel.size} 位`, [{ t: '全选', ic: 'check' }, { t: '加到标签', ic: 'tag' }, { t: '批量出例图', ic: 'compare' }, { t: '拉黑', ic: 'ban' }]);
        if (i === 0) { $$('#lib .art[data-t=artist]').forEach(b => toggleSel(b, true)); for (const x of list) if (x.type === 'artist') sel.add('artist:' + x.id); selUi(); }
        if (i === 1) { if (!refs.length) { toast('先选几位'); return; } const d = D(); const cols = Object.values(d.collections || {}); const v = await pick('加到哪个标签', [...cols.map(c => ({ v: c.id, t: '#' + c.name, ic: 'tag' })), { v: '+', t: '新的标签', ic: 'plus' }]); if (v === undefined) return; let id = v; if (v === '+') { const n = await ask({ title: '新标签的名字', ok: '加上', input: '', placeholder: '厚涂、平涂、水彩…' }); if (!n) return; id = M.uid('c_'); (d.collections ||= {})[id] = { id, name: n.replace(/^#/, '').slice(0, 20), createdAt: Date.now() }; } for (const r of refs) { const a = d.artists[r.id]; if (!a) continue; a.collections ||= []; if (!a.collections.includes(id)) a.collections.push(id); } save(); endSel(); toast(`已把 ${refs.length} 位加到 #${d.collections[id].name}`, { icon: 'tag' }); }
        if (i === 2) { if (!refs.length) { toast('先选几位'); return; } endSel(); openBatchArt(refs); }
        if (i === 3) { if (!refs.length) { toast('先选几位'); return; } endSel(); blockSheet(refs); }
    };
    $('#libMoreBtn').onclick = async () => {
        const i = await menu('画师库', [{ t: '批量出例图', ic: 'compare' }, { t: '看图找画师', ic: 'search' }, { t: '粘贴口令', ic: 'paste' }, { t: '黑名单', ic: 'ban' }]);
        if (i === 0) openBatchArt(); if (i === 1) push('findArt', {}); if (i === 2) checkClipboardCode(true); if (i === 3) push('blacklist');
    };
    $('#selMake').onclick = async () => {
        const d = D(); const tags = [...sel].map(k => d.artists[k.split(':')[1]]?.tag).filter(Boolean);
        if (tags.length < 2) { toast('至少选 2 位'); return; }
        const name = await ask({ title: '组成画师串', ok: '保存', input: tags.slice(0, 2).map(t => t.replace(/^artist:/, '')).join(' + ') }); if (!name) return;
        const r = M.createFromString(d, { name, text: tags.join(', '), forceGroup: true }); if (r?.type === 'group') d.groups[r.id].name = name;
        endSel(); setActive(r, { quiet: true }); save(); kind = 'str'; $$('#libTabs button').forEach(x => x.classList.toggle('on', x.dataset.t === 'str')); renderLib(); toast('已保存，正在用');
    };
    $('#rnd').onclick=async()=>{
        const d=D(),key=await pick('从哪个标签抽画师？',[{v:'',t:'全部画师'},...Object.values(d.collections).map(c=>({v:c.id,t:c.name}))],filterTag);
        if(key==null)return;
        const pool=M.tagPool(d,key?[key]:[]).filter(a=>!artistSkip(a.tag,'rnd'));
        if(pool.length<2)return toast('这个范围至少需要两位画师');
        while(true){
            const a=[...pool];
            for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
            const tags=a.slice(0,4+Math.floor(Math.random()*3)).map(x=>x.tag);
            const action=await pick('预览 '+(d.collections[key]?.name||'全部画师'),[{v:'use',t:'保存并使用',ic:'check',sub:tags.join('，')},{v:'again',t:'再抽一次',ic:'dice'},{v:'cancel',t:'取消',ic:'x'}]);
            if(action==='again')continue;
            if(action!=='use')return;
            const r=M.createFromString(d,{name:tags.slice(0,2).join(' + '),text:tags.join(', '),forceGroup:true,collections:key?[key]:[]});
            setActive(r);renderLib();return;
        }
    };
    $('#libNew').onclick = () => push('artEdit', null);
    initEdit();
}
async function groupMenu(r) {
    const d = D(), t = M.resolveTicket(d, r); if (!t) return;
    const bl = isBlocked(r);
    const acts = [
        ['fav', t.item.fav ? '取消收藏' : '收藏', 'heart'], ['use', '拿去生图', 'star'], ['edit', '编辑', 'edit'], ['one', '出一张例图', 'img'], ['batch', '批量出例图', 'compare'],
        ['share', '分享口令', 'share'], ...(r.type === 'group' ? [['ver', '改动记录', 'clock']] : []), ['ban', bl ? '解除拉黑' : '拉黑', bl ? 'undo' : 'ban'], ['del', '删除', 'trash'],
    ];
    const i = await menu(nameOf(d, r), acts.map(([, t, ic], k) => ({ t, ic, danger: acts[k][0] === 'del' })));
    const k = acts[i]?.[0]; if (!k) return;
    if (k === 'fav') { t.item.fav = !t.item.fav; save(); renderLib(); toast(t.item.fav ? '已收藏' : '已取消收藏', { icon: 'heart' }); }
    if (k === 'use') { setActive(r); tab('gen'); }
    if (k === 'edit') push('artEdit', r);
    if (k === 'one') sampleFor(r);
    if (k === 'batch') openBatchArt([r]);
    if (k === 'share') shareSheet({ kind: r.type, ref: r });
    if (k === 'ver') push('versions', r.id);
    if (k === 'ban') { if (bl) { unblock(r); toast('已解除拉黑'); } else blockSheet(r); }
    if (k === 'del') delTicket(r);
}
/** 删除画师串或画师：先放进回收站 */
export function delTicket(r) {
    const d = D(), name = nameOf(d, r), t = M.resolveTicket(d, r); if (!t) return;
    let tid;
    if (r.type === 'group') { const g = structuredClone(d.groups[r.id]); tid = trashPut({ kind: 'group', name, cover: M.ticketCover(d, r)?.path || '', payload: { g } }); M.deleteGroup(d, r.id); }
    else { const a = structuredClone(d.artists[r.id]); const members = []; for (const g of Object.values(d.groups)) { const idx = g.members.findIndex(m => m.artistId === r.id); if (idx >= 0) members.push({ gid: g.id, m: structuredClone(g.members[idx]), idx }); } tid = trashPut({ kind: 'artist', name, cover: M.ticketCover(d, r)?.path || '', payload: { a, members } }); M.deleteArtist(d, r.id); }
    save({flush:true}); renderLib(); renderGen();
    toast('已放进回收站', { action: '撤销', onAction: () => trashRestore(tid) });
}
/** 用默认模板（胸像）给这串出一张例图 */
async function sampleFor(r) {
    const d = D(), tpl = d.templates.bust || Object.values(d.templates)[0];
    toast('在出例图…');
    try {
        const pos = [M.ticketString(d, r), tpl?.positive||'solo, upper body'].filter(Boolean).join(', ');
        const res = await N.generate({ positive: pos, negative: [tpl?.negative, M.ticketNeg(d, r)].filter(Boolean).join(', '), width: 832, height: 1216 });
        const im = await db.putImage(res.image);
        M.resolveTicket(d, r).item.images.push({ id: M.uid('i'), path: im.path, nsfw: false, template: 'bust', createdAt: Date.now() });
        d.history.unshift({ id: M.uid('h'), url: im.path, thumb: im.path, w: im.w, h: im.h, sent: res.sent, from: '例图', at: Date.now() });
        save(); renderLib(); toast('已出好例图');
    } catch (e) { toast(errText(e)); }
}

// ── 新建 / 编辑画师串 ──
let editing = null;
function initEdit() {
    onPage['artEdit:back']=drawImgs;
    onPage.artEdit = r => {
        editing = r; const d = D(), t = r && M.resolveTicket(d, r);
        $('#artEdit').classList.toggle('individual',r?.type==='artist');
        $('#aeTitle').textContent = r?.type==='artist'?t.item.tag.replace(/^artist:/,''):r ? (r.type === 'group' ? t.item.name || '画师串' : '单个画师') : '新建画师串';
        $('#aeVer').hidden = r?.type !== 'group';
        const it = t?.item || {};$('#aeForm').after($('#aeImgs'));
        $('#aeForm').innerHTML = `
          ${r?.type === 'artist' ? `<div class="aeTools"><button id="aeSample"></button><button id="aeBlock"></button></div>` : `<div class="fld"><label for="aeName">名字</label><input id="aeName" class="line" value="${esc(it.name || '')}" placeholder="不填就用前两位画师的名字"></div>
          <div class="fld"><label for="aeStr">画师串</label><textarea id="aeStr" class="line" rows="5" placeholder="artist:xxx, 1.2::artist:yyy::">${esc(r ? M.ticketString(d, r) : '')}</textarea></div>
          <div class="fld"><label for="aeNeg">默认负面</label><textarea id="aeNeg" class="line" rows="2" placeholder="这串专用的负面，可以不写">${esc(it.neg || '')}</textarea></div>`}
          <div class="fld"><label for="aeNote">备注</label><input id="aeNote" class="line" value="${esc(it.note || '')}" placeholder="比如适合什么题材"></div>
          ${r?.type === 'artist' ? '' : `<div class="list flat">${row({ ic: 'model', t: '绑定模型', v: esc(it.model ? modelShort(it.model) : '跟着设置'), attrs: ' id="aeModel"' })}</div>`}`;
        const form=$('#aeForm');
        if(r?.type==='artist'){
            updateArtistBlock();
            const sample=$('#aeSample');
            sample.innerHTML=ico('img',18)+'生成例图';
            sample.onclick=async()=>{
                if(isBlocked(r)&&!await ask({title:'为黑名单画师生成一张例图？',desc:'仅本次使用，保留黑名单设置',ok:'生成一次'}))return;
                sample.disabled=true;sample.textContent='正在生成';
                try{await sampleFor(r);}finally{
                    sample.disabled=false;sample.innerHTML=ico('img',18)+'生成例图';
                    if(editing===r)drawImgs();
                }
            };
        }
        if(r){
            const tags=document.createElement('button');tags.className='act';tags.id='aeTags';tags.textContent=tagTitle(it);
            tags.onclick=()=>editTags(r);form.append(tags);
        }
        form.dataset.param=it.paramId||'';
        if(r?.type!=='artist'){
            const binding=document.createElement('button');binding.id='aeBinding';binding.className='act';
            const label=()=>binding.textContent='绑定参数　'+(A().paramSets.find(x=>x.id===form.dataset.param)?.name||'跟随生图页');
            binding.onclick=async()=>{const id=await pick('绑定参数方案',[{v:'',t:'跟随生图页'},...A().paramSets.map(x=>({v:x.id,t:x.name,sub:x.gen.steps+' 步'}))],form.dataset.param);
                if(id!=null){form.dataset.param=id;label();}
            };label();form.append(binding);
        }
        $('#aeForm').dataset.model = it.model || '';
        $('#aeModel')?.addEventListener('click', async () => { const v = await pick('绑定模型', [{ v: '', t: '跟着设置', ic: 'sliders' }, ...N.MODELS.map(([v, t]) => ({ v, t, ic: 'model' }))], $('#aeForm').dataset.model); if (v === undefined) return; $('#aeForm').dataset.model = v; $('#aeModel .v').textContent = v ? modelShort(v) : '跟着设置'; });
        drawImgs();
    };
    $('#aeVer').onclick = () => { if (editing?.type === 'group') push('versions', editing.id); };
    $('#aeSave').onclick = () => {
        const d = D(); const note = $('#aeNote')?.value.trim() || '';
        if (editing?.type === 'artist') { d.artists[editing.id].note = note; save({flush:true}); back(); renderLib(); toast('已保存'); return; }
        const text = $('#aeStr').value.trim(); if (!text) { toast('画师串是空的'); return; }
        const neg = $('#aeNeg').value.trim(); let name = $('#aeName').value.trim();
        const p = M.parseArtistString(text); if (!name) name = p.members.slice(0, 2).map(m => m.tag.replace(/^artist:/, '')).join(' + ') || '新画师串';
        let r = editing;
        if (r) { const oldT = M.ticketString(d, r), oldN = d.groups[r.id]?.neg || ''; M.overwriteGroup(d, r, text, neg); const g = d.groups[r.id]; if (g) { g.name = name; g.note = note; recordVersion(r.id, oldT, oldN, M.ticketString(d, r), neg); } }
        else { r = M.createFromString(d, { name, text, note, neg, forceGroup: true }); if (r?.type === 'group') { d.groups[r.id].name = name; recordVersion(r.id, null, '', M.ticketString(d, r), neg); } }
        const g = r?.type === 'group' && d.groups[r.id]; if (g) { g.paramId=$('#aeForm').dataset.param;if(M.sameRef(r,d.active)){
            delete A().gen.model;
            applyParamSet(A().paramSets.find(x=>x.id===g.paramId));
            if($('#aeForm').dataset.model)A().gen.model=$('#aeForm').dataset.model;
        }if ($('#aeForm').dataset.model) g.model = $('#aeForm').dataset.model; else delete g.model; }
        if(g&&M.sameRef(r,d.active)&&g.model)A().gen.model=g.model;save(); back(); renderLib(); renderGen(); if (!editing && r) setActive(r, { quiet: true }); toast('已保存');
    };
}
async function drawImgs() {
    const box = $('#aeImgs'); const item = editing && M.resolveTicket(D(), editing)?.item;
    if (!item) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="sec"><h2>例图 ${item.images.length || ''}</h2><label class="act">${ico('plus', 16)}从相册加<input type="file" id="aeAdd" accept="image/*" multiple hidden></label></div>` + (item.images.length ? `<div class="imgs">${item.images.map(i => `<button data-p="${esc(i.path)}" aria-label="例图"></button>`).join('')}</div>` : '<p class="ctr sub">暂无例图</p>');
    $('#aeAdd').onchange = async e => { const fs = [...e.target.files]; e.target.value = ''; for (const f of fs) { try { const im = await db.putImage(f); item.images.push({ id: M.uid('i'), path: im.path, nsfw: false, template: '', createdAt: Date.now() }); } catch (er) { toast(errText(er)); } } save(); drawImgs(); renderLib(); toast(`已加 ${fs.length} 张`); };
    if(editing.type==='artist')$('#aeForm').before(box);
    else $('#aeForm').after(box);
    const title=box.querySelector('h2');
    for(const b of box.querySelectorAll('[data-p]')){
        b.hidden=true;
        db.preview(b.dataset.p).then(url=>{
            if(!b.isConnected)return;
            if(url){b.style.backgroundImage=`url(${JSON.stringify(url)})`;b.hidden=false;}
            else b.remove();
            title.textContent='例图 '+box.querySelectorAll('[data-p]:not([hidden])').length;
        });
    }
    box.onclick = async e => {
        const b = e.target.closest('[data-p]'); if (!b) return;
        const i = await menu('这张例图', [{ t: '看大图', ic: 'expand' }, { t: '设为封面', ic: 'img' }, { t: '删掉', ic: 'trash', danger: true }]);
        if (i === 0) push('viewer', { path: b.dataset.p, owner:editing });
        if (i === 1) { item.cover = b.dataset.p; save(); renderLib(); toast('已设为封面'); }
        if (i === 2) { if (item.cover === b.dataset.p) delete item.cover; const im = item.images.find(x => x.path === b.dataset.p); item.images = item.images.filter(x => x !== im); save(); drawImgs(); renderLib(); toast('已删掉', { action: '撤销', onAction: () => { item.images.push(im); save(); drawImgs(); renderLib(); } }); }
    };
}
