import {fitsCast,statedCount} from './scenes.js';
import {palettePrompt,initPalette,strip,panel as tonePanel} from './palette.js';
import {worn} from './wardrobe.js';
// 智库 APP：生图页、参数、历史、看图、参考图、选角色、固定词
import { $, $$, esc, S, D, A, save, toast, errText, onSheet, onPage, onTab, openSheet, closeSheet, push, back, tab, initNav, ask, menu, knob, seg, segSet, longPress, dayLabel, pick, saveToAlbum, saveFile, M, db } from './ui.js';
import * as N from './lib/nai.js';
import * as AI from './lib/ai.js';
import { qualityPresets } from './lib/quality.js';
import { initLib, renderLib, setActive } from './lib.js';
import { initSettings, naiCfg } from './settings.js';
import { initLog, addLog } from './log.js';
import { initQueue, openBatchGen, queueBusy } from './queue.js';
import { initExtra, trashPut, isBlocked, blockSheet, Undo, checkClipboardCode, wildNames, expandWild, lintPrompt } from './extra.js';
import { ico } from './kit.js';
import { initGen2, renderStrLine } from './gen2.js';
import { initCharacters } from './characters.js';
import { initComic, addToComic } from './comic.js';
import { initShare } from './share.js';
import { migrateLegacyData } from './legacy-merge.js';

import { initVibes, useVibe, selected, vibeCost, vibeRefs, vibeButton } from './vibes.js';
import { initControls, tuning, viewer, genderChoice } from './controls.js';
export const VERSION = '0.3.0'.replace(/\.0$/, '');

// ═════ 启动 ═════
async function boot() {
    let raw = null;
    try { raw = await db.loadData(); } catch (e) { console.error(e); }
    // 未知字段原样留着（酒馆版导进来的、以后版本加的），再用酒馆版的 normalizeData 补齐
    S.data = raw ? { ...raw, ...M.normalizeData(structuredClone(raw)) } : M.emptyData();
    if (raw?.app) S.data.app = raw.app;
    if(!Array.isArray(S.data.genders)) {
        const old=S.data.genders;
        S.data.genders=old&&typeof old==='object'?Object.values(old):[];
        if(old)S.data.legacyGenders=old;
    }
    const a = A();
    if(!raw) (a.nai ||= {}).novelaimode=N.MODELS.find(x=>x[1].endsWith(' 5 Full'))[0];
    const migrated = migrateLegacyData(S.data, M);
    a.gen ||= { pos: '', size: '竖', count: 1, steps: 28, free: true, cw: 1024, ch: 1536 };
    a.gen.count = 1;
    a.paramSets ||= [{ id: 'daily', name: '日常', gen: { size: '竖', count: 1, steps: 28, free: true, cw: 1024, ch: 1536 }, nai: {} }];
    a.paramSetId ||= a.paramSets[0]?.id;
    a.fixed ||= [];M.syncFixed(S.data);
    // 0.2.6：固定提示词改回酒馆版的样子——一次用一段（带固定负面），存下的放在「我存的」
    if (!a.scene) { const f = a.fixed.find(x => x.on); a.scene = f ? { n: f.n, t: f.t, neg: f.neg || '', on: true, from: f.id } : { n: '', t: '', neg: '', on: true, from: null }; }
    a.recentScenes ||= [];
    a.cast ||= []; a.castPins ||= []; a.castRecent ||= [];
    if (a.useRef == null) a.useRef = true;
    applyTheme();
    db.setTavernBase(a.tavernUrl);
    AI.configureAi({ getData: D, save });
    N.configureNai({ getSettings: naiCfg, onNotice: m => { toast(m); addLog({ kind: 'nai', title: m, ok: true, detail: '' }); }, getComic: () => D().options });
    initNav(); initControls(); initVibes(); initPalette(); await initLog(); initGen(); initParams(); initCast(); initFixed(); initLib(); initSettings(); initExtra(); initGen2(); initCharacters(); initComic(); initShare(); await initQueue();
    renderGen(); showHero();

    if (!raw || migrated) save({ flush: true });
    if (window.ZK_DEMO) window.__zk = { D, A, save, M, db, renderGen, renderLib, showHero, storeResult };
    if (!a.welcomed && !window.ZK_DEMO) push('welcome');
    setTimeout(checkClipboardCode, 600);
    const app = window.Capacitor?.Plugins?.App;
    app?.addListener?.('resume', () => setTimeout(checkClipboardCode, 300));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(checkClipboardCode, 300); });
}
export function applyTheme() { const t = A().theme; if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }

// ═════ 生图页 ═════
// 免费尺寸：Opus 一次一张、不垫图、28 步以内、面积不超过 1024×1024 就不花 Anlas。全是 64 的倍数
export const SIZE_LIST = [
    { o: '竖', r: '2:3', w: 832, h: 1216 }, { o: '竖', r: '3:4', w: 896, h: 1152 }, { o: '竖', r: '4:5', w: 896, h: 1088 }, { o: '竖', r: '9:16', w: 768, h: 1344 }, { o: '竖', r: '1:2', w: 704, h: 1408 }, { o: '竖', r: '长条', w: 640, h: 1536 },
    { o: '横', r: '3:2', w: 1216, h: 832 }, { o: '横', r: '4:3', w: 1152, h: 896 }, { o: '横', r: '5:4', w: 1088, h: 896 }, { o: '横', r: '16:9', w: 1344, h: 768 }, { o: '横', r: '2:1', w: 1408, h: 704 }, { o: '横', r: '长条', w: 1536, h: 640 },
    { o: '方', r: '1:1', w: 1024, h: 1024 },
    { o: '小', r: '竖 2:3', w: 512, h: 768 }, { o: '小', r: '横 3:2', w: 768, h: 512 }, { o: '小', r: '方', w: 640, h: 640 },
].map(x => ({ ...x, k: x.w + 'x' + x.h }));
const SIZES = Object.fromEntries(SIZE_LIST.map(x => [x.k, [x.w, x.h]]));
const LEGACY = { '竖': '832x1216', '横': '1216x832', '方': '1024x1024' };
export const sizeKey = v => LEGACY[v] || v;
export const sizeName = (v, g) => { if (v === '自定') return '自定'; const x = SIZE_LIST.find(z => z.k === sizeKey(v)); return x ? (x.o === '小' ? '小 ' + x.r : x.o + ' ' + x.r) : v; };
export const orientOf = v => { if (v === '自定') return ''; const x = SIZE_LIST.find(z => z.k === sizeKey(v)); return x ? (x.o === '小' ? (x.w > x.h ? '横' : x.w < x.h ? '竖' : '方') : x.o) : '竖'; };
const G = () => A().gen;
export const sizeOf = (g = G()) => { if (g.size === '自定') return [Math.max(64, Math.round((+g.cw || 1024) / 64) * 64), Math.max(64, Math.round((+g.ch || 1536) / 64) * 64)]; return SIZES[sizeKey(g.size)] || SIZES['832x1216']; };
export const SIZE_OF = SIZES;
export const randomCount=()=>castList().length||statedCount(G().pos);
const fixedOn = () => { const sc = A().scene; return sc?.on && String(sc.t || '').trim() && (!sc.random || fitsCast(sc,randomCount())) ? [sc] : []; };
export function nextLook(c, looks=A().nextLooks) {
    const look=looks?.[c?.key];
    return look && c ? {...c,...look,projectPrompt:null} : c;
}
const castList = (keys=A().cast,looks=A().nextLooks) => keys.map(k => nextLook(A().projectCast?.[k]||D().characters?.[k],looks)).filter(Boolean);
export function consumeExtraNegative(snap) {
    if(!snap.neg || G().neg!==snap.neg || snap.negToken!==G().negToken)return;
    G().neg='';save({flush:true});renderGen();
}
export function currentModel(snap=G()) {
    const ref=snap===G()?D().active:snap.active;
    const bound=ref && M.resolveTicket(D(),ref)?.item?.model;
    return [snap.model,bound,naiCfg().novelaimode].find(m=>N.MODELS.some(([id])=>id===m)) || N.DEFAULTS.novelaimode;
}
function costs() {
    const g = G(), [w, h] = sizeOf();
    const extra = vibeCost(currentModel(),g.free,g.palette) || !!A().ref || (A().useRef && castList().some(c => c.charRef && D().charRefGroups?.[c.charRef]?.refs?.length) && N.charRefSupported(currentModel()));
    return g.free ? extra : (g.steps > 28 || w * h > 1024 * 1024 || extra);
}
export const hasKey = () => { const s = naiCfg(); return s.naiMode === 'site' ? !!String(s.naiSite || '').trim() : !!String(s.naiKey || '').trim(); };
export function renderGen() {
    const d = D(), g = G();
    const name = d.active ? M.ticketName(d, d.active) : '';
    const blocked = d.active && isBlocked(d.active);
    $('#artName').innerHTML = (blocked ? `<span class="ban">${ico('ban', 16)}</span>` : '') + esc(name || '选择画师');
    $('#artBtn').title=name||'选择画师';
    const t = d.active && M.resolveTicket(d, d.active);
    $('#modelBtn').innerHTML=esc(modelShort(currentModel()).replace('Anime ','')) + '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>';
    vibeButton();
    $('#genPalette').innerHTML=(g.palette?`<span class="spectrum">${strip([g.palette.main,...g.palette.colors.filter(c=>c!==g.palette.main)])}</span>`:ico('palette',20))+'<span class="et">色调</span>';

    $('#artCount').textContent = t ? (t.type === 'group' ? `${t.item.members.length} 位` : '单个画师') : '';
    const cov = d.active && M.ticketCover(d, d.active), sw = $('#artSw');
    sw.hidden=!cov;sw.style.backgroundImage = '';
    if (cov) db.thumbUrl(cov.path).then(x => { if(d.active && M.ticketCover(d,d.active)?.path===cov.path)sw.style.backgroundImage = `url("${x.url}")`; }).catch(() => {});
    const cs = castList();
    $('#clearArt').hidden=!d.active;
    $('#whoNow').textContent=cs.length?cs.map(c=>c.name).join('、'):'选择角色';
    const outfit=cs.map(c=>[...worn(c,d.outfits||{}).values()].map(o=>o.name).join('、')||'跟随描述');
    $('#wearNow').textContent=cs.length&&outfit.some(x=>x!=='跟随描述')?'衣着 '+outfit.join(' / '):'衣着';
    $('#castIcon').innerHTML=cs.length?`<i data-av="${esc(cs[0].key)}"></i>`:ico('user',20);
    paintAvatars($('#castIcon'));renderShortcuts();
    $('#entRef').textContent=A().ref?'垫图 '+Math.round((A().ref.strength??.6)*100):'垫图';
    $('#entRef').previousElementSibling.innerHTML=A().ref?'<img id="entRefImg" alt="">':ico('img',20);
    renderStrLine();
    if (A().ref) db.thumbUrl(A().ref.path).then(t => { const i = $('#entRefImg'); if (i) i.src = t.url; });
    const [w, h] = sizeOf();
    $('#parTxt').textContent = `${sizeName(g.size)} ${w}×${h}  ${g.steps} 步  CFG ${naiCfg().nai3Scale}`;
    $('#goNote').textContent = costs() ? '会花 Anlas' : '免费';
    if ($('#pos').value !== g.pos && document.activeElement !== $('#pos')) $('#pos').value = g.pos;
    $('#posUndo').disabled = !posUndo.canUndo(); $('#posRedo').disabled = !posUndo.canRedo();
    const he = $('#heroEmpty');
    he.hidden=!!heroPath||hasKey();
    if(!he.hidden)he.innerHTML='<button class="act" data-page="nai" data-ic="key">设置 NovelAI 密钥</button>';
    $('#previewBox').hidden=!heroPath&&hasKey();




    $('#wearNow').parentElement.title=$('#wearNow').textContent;
}
const c0name = c => c.name || c.key;
async function paintAvatars(root) {
    for (const i of root.querySelectorAll('[data-av]')) {
        const c = A().projectCast?.[i.dataset.av]||D().characters?.[i.dataset.av]; const p = c?.avatar || c?.image;
        if (p) { const t = await db.thumbUrl(p).catch(() => null); if (t?.url) { i.style.backgroundImage = `url("${t.url}")`; i.textContent = ''; continue; } }
        i.textContent = (c?.name || '?').slice(0, 1);
    }
}
let heroPath = null;
export async function showHero(path) {
    const h = D().history;
    path ||= db.historyPath(h.find(x=>db.historyPath(x))||{})||null;
    heroPath = path;
    const img = $('#heroImg');
    $('#photoActions').hidden=!path;
    $('#entIpB').hidden=!!path;
    (path?$('#previewBox'):$('#entIpB')).after($('#ipQ'));
    $('#ipQ').hidden=true;
    $('#previewBox').hidden=!path&&hasKey();
    $('#hero').hidden=!path;


    $('#heroEmpty').hidden=!!path||hasKey();
    $('#heroDownload').hidden=!path;
    $('#fitCurrent').hidden=!path;
    $('#previewBox').classList.toggle('emptyPreview',!path);
    const hs = $('#heroSave');
    if (hs) { const it = path && D().history.find(h => h.url === path||db.historyPath(h)===path); const done = !!(path && [...Object.values(D().groups), ...Object.values(D().artists)].some(x => (x.images || []).some(i => i.path === path))); hs.hidden = !path; hs.classList.toggle('done', done); hs.innerHTML = ico(done ? 'check' : 'book', 18)+(done?'已存':'例图'); hs.setAttribute('aria-label', done ? '已是例图' : '存成例图'); hs.title = done ? '已是例图' : '存成例图'; void it; }
    if (!path) { img.classList.remove('on'); img.removeAttribute('src'); renderGen(); return; }
    const u = await db.imageUrl(path).catch(() => '');
    if (heroPath !== path) return;
    img.onerror=()=>{if(path===heroPath){db.missing(path);showHero();}};
    if(!u){img.onerror();return;}
    img.onload = () => { img.classList.add('on'); }; img.src = u;
}
// 正面提示词：撤销 重做
export const posUndo = new Undo(() => G().pos, v => { G().pos = v; $('#pos').value = v; if ($('#pePos')) $('#pePos').value = v; save(); renderGen(); });
/** 程序改正面（AI 扩写、插片段等）：记成一步，能撤销 */
export function setPos(v, label = '') { posUndo.mark(); G().pos = v; $('#pos').value = v; if ($('#pePos')) $('#pePos').value = v; posUndo.mark(label); save(); renderGen(); }
function initGen() {
    $('#artBtn').onclick = () => openSheet('arts');
    $('#pos').addEventListener('input', () => { G().pos = $('#pos').value; posUndo.typed(); save(); });
    $('#posUndo').onclick = () => posUndo.undo();
    $('#posRedo').onclick = () => posUndo.redo();
    $('#posBig').onclick = () => push('posEdit');
    $('#toTags').onclick = async () => {
        const t = $('#pos').value.trim(); if (!t) { toast('先写画什么'); return; }
        const b = $('#toTags'); if (b.disabled) return; b.disabled = true;
        try { const out = await AI.translateToTags(t, { expand: !!A().plug?.expand }); setPos(out, 'AI 写成标签'); toast('已改成标签', { action: '撤销', onAction: () => posUndo.undo() }); }
        catch (e) { toast(errText(e)); } finally { b.disabled = false; }
    };
    $('#go').onclick = () => generate();
    $('#promptTools').onclick=()=>{
        const tools=$('#textTools');tools.hidden=!tools.hidden;
        $('#promptTools').setAttribute('aria-expanded',String(!tools.hidden));
        if(!tools.hidden)tools.scrollIntoView({block:'nearest'});
    };
    $('#editCurrent').onclick=()=>{if(heroPath)push('inpaint',{path:heroPath});};
    $('#heroDelete').onclick=()=>{if(heroPath)removeHistoryImage(heroPath);};
    $('#fitCurrent').onclick=()=>{if(heroPath)push('inpaint',{path:heroPath,direct:true});};
    $('#clearArt').onclick=()=>{
        const ref=D().active,model=G().model;
        if(!ref)return;
        setActive(null,{quiet:true});
        toast('已移除画师，库中仍保留',{action:'撤销',onAction:()=>{
            if(!D().active && M.resolveTicket(D(),ref)){setActive(ref,{quiet:true});G().model=model;save();renderGen();}
        }});
    };
    $('#cntBtn').onclick = () => openBatchGen();
    const downloadHero=()=>{if(heroPath)viewerAct('album',heroPath,D().history.find(h=>db.historyPath(h)===heroPath));};
    longPress($('#hero'),'#heroImg',downloadHero,520);
    $('#heroDownload').onclick=downloadHero;
    $('#pos').onfocus=()=>{if(!$('#textTools').hidden)return;$('#textTools').hidden=false;$('#promptTools').setAttribute('aria-expanded','true');};
    $('#gen').addEventListener('click',e=>{
        if(!e.target.closest('#promptArea,#textTools') && !$('#textTools').hidden){
            $('#textTools').hidden=true;$('#promptTools').setAttribute('aria-expanded','false');
        }
    });
    $('#heroSave').onclick=()=>{if(heroPath)saveAsExample(heroPath,D().history.find(h=>db.historyPath(h)===heroPath)).catch(err=>toast(errText(err)));};
    const hero=$('#hero');
    let start,swiped=false;
    function browse(step){
        const paths=[...new Set(D().history.map(db.historyPath).filter(Boolean))];
        const i=paths.indexOf(heroPath);
        if(i<0||!paths[i+step])return toast(step>0?'没有更早的图片':'已是最新图片');
        showHero(paths[i+step]);
    }
    hero.addEventListener('pointerdown',e=>{
        swiped=false;
        if(!e.isPrimary||e.button!==0){start=null;return;}
        start=e;hero.setPointerCapture(e.pointerId);
    });
    hero.addEventListener('pointercancel',()=>start=null);
    hero.addEventListener('pointerup',e=>{
        if(!start||start.pointerId!==e.pointerId)return;
        const dx=e.clientX-start.clientX,dy=e.clientY-start.clientY;start=null;
        if(Math.abs(dx)<42||Math.abs(dx)<Math.abs(dy)*1.4)return;
        swiped=true;browse(dx<0?1:-1);
    });
    hero.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();browse(e.key==='ArrowLeft'?1:-1);}};
    hero.onclick=e=>{if(heroPath&&(!swiped||!e.detail))push('viewer',{path:heroPath});};
    longPress($('#promptArea'),'#pos',()=>{
        if(!G().pos)return;
        const old=G().pos;setPos('');
        toast('已清空正面',{action:'撤销',onAction:()=>setPos(old)});
    },650);
    onSheet.arts = () => {
        const d = D(), rec = d.recent.filter(r => r.type==='group'&&M.resolveTicket(d, r));
        const all = Object.values(d.groups).sort((a, b) => (b.usedAt || b.createdAt || 0) - (a.usedAt || a.createdAt || 0)).map(g => ({ type: 'group', id: g.id }));
        const singles=[];
        const seen = new Set(); const options = [...rec, ...all,...singles].filter(r => { const k = r.type + r.id; if (seen.has(k)) return false; seen.add(k); return true; });
        const search=$('#findStyle');
        search.value='';
        const rows=options.map(r=>({r,text:(M.ticketName(d,r)+' '+M.ticketString(d,r)).toLowerCase()}));
        function showOptions(){
        const q=search.value.trim().toLowerCase();
        const matches=q?rows.filter(x=>x.text.includes(q)):rows;
        const list=matches.slice(0,limit).map(x=>x.r);
        $('#artList').innerHTML = list.length ? '<div class="list flat">' + list.map(r => { const t = M.resolveTicket(d, r), cur = M.sameRef(r, d.active); return `<button class="qf artrow" data-t="${r.type}" data-id="${esc(r.id)}"><i class="sw" data-cover="${esc(r.type + ':' + r.id)}"></i><span class="flex1" style="font-weight:${cur ? 600 : 400};display:flex;align-items:center;gap:4px">${isBlocked(r) ? `<span class="danger" style="display:flex">${ico('ban', 16)}</span>` : ''}${esc(M.ticketName(d, r))}</span><span class="sub sm">${r.type === 'group' ? t.item.members.length + ' 位' : '单个'}</span>${cur ? '<span class="box on"></span>' : ''}</button>`; }).join('') + '</div>' : q ? '<div class="empty">没有匹配的画师</div>' : '<div class="empty"><p>画师库还是空的</p><button class="pbtn" id="goLib" data-ic="grid">去画师库</button></div>';
        $('#goLib')?.addEventListener('click', () => { closeSheet(); tab('lib'); });
        for (const i of $$('#artList [data-cover]')) { const [type, id] = i.dataset.cover.split(':'); const c = M.ticketCover(d, { type, id }); if (c) db.thumbUrl(c.path).then(t => { i.style.backgroundImage = `url("${t.url}")`; }).catch(() => {}); }
        $('#artList').scrollTop=0;
        if(matches.length>list.length){
            const more=document.createElement('button');
            more.className='act';more.textContent='查看更多';
            more.onclick=()=>{limit+=80;const y=$('#artList').scrollTop;showOptions();$('#artList').scrollTop=y;};
            $('#artList').append(more);
        }
        }
        let limit=80;
        search.oninput=()=>{limit=80;showOptions();};
        showOptions();
    };
    $('#artList').onclick = e => { const b = e.target.closest('[data-id]'); if (!b) return; setActive({ type: b.dataset.t, id: b.dataset.id }); closeSheet(); };
    initViewer(); initHistory(); initRef();
}
const modelShort = m => (N.MODELS.find(x => x[0] === m)?.[1] || m).replace('NAI Diffusion ', 'NAI ');

// ── 看大图（推入页） ──
function initViewer(){ viewer(viewerAct); }
/** 存成例图：默认存进出这张图用的那串（没记下就用现在选的那串），也能挑别的；同一张图不复制一份，直接挂上去 */
export async function saveAsExample(path, item, { pickOther = false } = {}) {
    const d = D();
    const live = r => r && M.resolveTicket(d, r) ? r : null;
    let ref = !pickOther && (live(item?.ref) || (item?.artText ? null : live(d.active)));
    if (!ref) {
        const all = [...Object.values(d.groups).map(g => ({ type: 'group', id: g.id, at: g.updatedAt || g.createdAt || 0 })), ...Object.values(d.artists).map(a => ({ type: 'artist', id: a.id, at: a.updatedAt || a.createdAt || 0 }))];
        if (!all.length && !item?.artText) { toast('画师库是空的，先建一串'); return; }
        const first = [live(item?.ref), live(d.active)].filter(Boolean);
        const rest = all.filter(r => !first.some(f => M.sameRef(f, r))).sort((x, y) => y.at - x.at);
        const items = [...first, ...rest].slice(0, 60).map(r => ({ v: r.type + ':' + r.id, t: M.ticketName(d, r), ic: r.type === 'group' ? 'layers' : 'user' }));
        if (item?.artText) items.unshift({ v: 'new', t: '新建「' + (item.artName || '随机串') + '」存进去', ic: 'plus' });
        const v = await pick('存到哪一串', items); if (!v) return;
        if (v === 'new') { const r = M.createFromString(d, { name: item.artName || '随机串', text: item.artText, note: '批量随机', forceGroup: true }); if (!r) { toast('这串建不出来'); return; } if (r.type === 'group') d.groups[r.id].name = item.artName || '随机串'; ref = r; item.ref = { type: r.type, id: r.id }; }
        else { const [type, id] = v.split(':'); ref = { type, id }; }
    }
    const t = M.resolveTicket(d, ref);
    if (!t) { toast('这串已经删掉了，换一串存'); return; }
    const images=t.item.images||=[],prev=images.find(i=>i.path===path),oldCover=t.item.cover;
    t.item.images=images.filter(i=>i.path!==path);
    t.item.images.unshift(prev||{id:M.uid('i'),path,nsfw:/\bnsfw\b/i.test(item?.sent?.prompt||''),template:'',createdAt:Date.now()});
    t.item.cover=path;
    if (item) item.savedTo = { type: ref.type, id: ref.id };
    save(); renderLib(); renderGen(); showHero(heroPath);
    toast('已设为「'+M.ticketName(d,ref)+'」首张例图',{icon:'book',action:'换一串',actionIcon:'swap',onAction:async()=>{
        const next=await saveAsExample(path,item,{pickOther:true});
        if(!next||M.sameRef(ref,next)||prev)return;
        t.item.images=t.item.images.filter(i=>i.path!==path);
        if(t.item.cover===path)t.item.cover=oldCover;
        save();renderLib();renderGen();
    }});
    return ref;
}
async function removeHistoryImage(path,viewer=false){
    const history=D().history,idx=history.findIndex(h=>db.historyPath(h)===path);
    if(idx<0)return toast('这张图片不在生成历史里');
    const [it]=history.splice(idx,1);
    const tid=trashPut({kind:'img',name:'图片',cover:path,payload:{items:[it]}});
    if(viewer)back();
    const adjacent=history.slice(idx).find(h=>db.historyPath(h))||history.slice(0,idx).reverse().find(h=>db.historyPath(h));
    save({flush:true});showHero(adjacent&&db.historyPath(adjacent));
    toast('已移入回收站',{action:'撤销',onAction:async()=>{
        const {trashRestore}=await import('./extra.js');
        trashRestore(tid);showHero(path);
    }});
}
async function viewerAct(a, path, item,owner) {
    try {
        if(a==='comic')return await addToComic(path,item);
        if(a==='restore'&&item?.recipe){
            if(!await ask({title:'恢复这张图的设置？',desc:'会替换当前描述、角色、穿搭、画师和参数，不会立即生成。',ok:'恢复'}))return;
            back();tab('gen');restoreRecipe(item.recipe);showHero(path);return;
        }
        if(a==='grade'){
            const apply=async p=>{
                const button=$('[data-quick="grade"]');if(button.disabled)return;
                if(!hasKey())return toast('请先在设置里填写 NovelAI Key');
                if(busy||queueBusy())return toast('请等当前生图结束');
                const palette=structuredClone(p),model=currentModel(),free=G().free;
                const buttonText=button.innerHTML;
                button.disabled=true;button.textContent='重绘中';$('#goTxt').textContent='停止重绘';
                busy=true;ctl=new AbortController();
                const signal=ctl.signal;
                try{
                    const raw=item?.sent||{},im=new Image();
                    im.src=await db.imageDataUrl(path);await im.decode();
                    const scale=Math.min(1,free?Math.sqrt(1048576/(im.width*im.height)):1);
                    const fit=n=>Math.max(64,Math.round(n*scale/64)*64);
                    let width=fit(im.width),height=fit(im.height);
                    if(free&&width*height>1048576){if(width>height)width-=64;else height-=64;}
                    const old=palettePrompt(raw.palette);
                    const base=String(raw.prompt||'').replace(old,'').split(',').map(t=>t.trim()).filter(Boolean).join(', ');
                    const positive=[palettePrompt(palette),base].filter(Boolean).join(', ');
                    const i2i={image:await i2iImage(path,width,height),strength:.32,noise:0};
                    const refs=await vibeRefs({palette,vibes:[],free},model,null,signal);
                    const cfg={...naiCfg(),novelai_steps:String(G().steps),naiFreeOnly:String(!!free)};
                    const r=await N.withModel(model,()=>withCfg(cfg,()=>N.generate({positive,negative:raw.negative||'',
                        chars:(raw.chars||[]).map(prompt=>({prompt})),seed:raw.seed,width,height,i2i,refs,signal})));
                    r.sent.palette=palette;
                    const copy=await storeResult(r,'AI 调色',item?.ref||owner,item?.projectId||null);
                    copy.original=path;copy.toneName=palette.name;
                    await save({flush:true});
                    if($('#viewer').classList.contains('on')&&$('#viewer').dataset.path===path){
                        back();push('viewer',{path:copy.url});
                    }
                    showHero(copy.url);toast('AI 重绘已另存，原图保留');
                }catch(err){if(!signal.aborted)toast(errText(err));}
                finally{busy=false;ctl=null;button.disabled=false;button.innerHTML=buttonText;$('#goTxt').textContent='生成新图';}
            };
            if(G().palette)await apply(G().palette);else tonePanel(apply);
            return;
        }
        if(a==='vibe'){
            useVibe(path);back();tab('gen');
            toast(currentModel().includes('diffusion-4')?'已选为第一张氛围':'已存入氛围，换 NAI 4 或 4.5 后生效');return;
        }
        if(a==='artist'){
            if(owner){back();return;}
            const d=D(),ref=[item?.ref,item?.savedTo,d.active].find(r=>r&&M.resolveTicket(d,r));
            back();tab('gen');
            if(item?.artText&&!item.ref)setActive(null,{quiet:true});
            else if(ref)setActive(ref,{quiet:true});
            $('#strEdit').click();
            if(item?.artText&&!item.ref){
                $('#stName').value=item.artName||'随机串';$('#stText').value=item.artText;$('#stNeg').value='';
                $('#stSaveAs').hidden=true;
            }
            return;
        }
        if(a==='project'){back();push('draw',{project:item.projectId});return;}
        if (a === 'inpaint') { back();push('inpaint', { path }); return; }
        if (a === 'i2i' && await placeRef(path)) { back(); tab('gen'); }
        if (a === 'save') { await saveAsExample(path, owner?{ref:owner,sent:item?.sent}:item); return; }
        if (a === 'album') { const how = await saveToAlbum(await db.imageDataUrl(path), `智库_${new Date(item?.at || Date.now()).toISOString().slice(0, 10)}.png`); toast(how === 'album' ? '已存到相册「智库」' : '已开始下载'); }
        if(a==='again'&&item?.recipe){if(busy||queueBusy())return toast('请等当前生图结束');back();tab('gen');await generate({repeat:item.recipe});return;}
        if (a === 'again') { if (item?.sent?.prompt) { back(); generate({ raw: item.sent }); } else toast('这张没有记下提示词'); }
        if (a === 'copy') { const { copyText } = await import('./log.js'); await copyText(item?.sent?.prompt || ''); toast('已复制'); }
        if (a === 'find') { push('findArt', { path }); }
        if (a === 'del' && await ask({title:'删掉这张图？',danger:true,ok:'删掉'})) {
            await removeHistoryImage(path,true);
        }
    } catch (e) { toast(errText(e)); }
}

// ── 拼提示词 ──
const stripNotes = t => { let r = String(t || ''), prev; do { prev = r; r = r.replace(/（[^（）]*）/g, ''); } while (r !== prev); return r; };
const joinTags = arr => arr.map(x => stripNotes(x).trim().replace(/^,+|,+$/g, '').trim()).filter(Boolean).join(', ');
function dropRepeats(text, ...before) {
    const seen = new Set(M.tokenize(before.filter(Boolean).join(', ')).map(t => t.text.toLowerCase()));
    return M.tokenize(text).filter(t => { const k = t.text.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).map(t => t.raw || (Math.abs(t.weight - 1) < 0.001 ? t.text : `${M.fmtWeight(t.weight)}::${t.text}::`)).join(', ');
}
const tagText = arr => (Array.isArray(arr) ? arr : []).map(x => typeof x === 'string' ? x : x?.en).filter(Boolean).join(', ');
const GENDER_WORD = /^(?:1?(?:boy|girl|other)s?|futanari|intersex|cuntboy|androgynous|featureless crotch)$/i;
export function genderOf(c) { if(c.projectCount)return c.projectCount; const choice=genderChoice(c); if(choice)return choice.count; const t = (c.appearance || []).map(x => String(x.en || x).toLowerCase()).find(x => /^1?(boy|girl|other)$/.test(x)); return t ? t.replace(/^1/, '') : (['boy','other'].includes(c.gender)?c.gender:'girl'); }
function lookTags(c) {
    const skip=genderChoice(c)?GENDER_WORD:/^1?(?:boy|girl|other)s?$/i;
    const tag = String(c?.canonTag || '').trim();
    if (!c?.canonOn || !tag) return tagText((c?.appearance || []).filter(x => !skip.test(String(x.en || x).trim())));
    const rest = c.canonKeepLook ? tagText((c.appearance || []).filter(x => !skip.test(String(x.en || x).trim()))) : '';
    return [tag, rest].filter(Boolean).join(', ');
}
export function charPrompt(c) {
    if(c.projectPrompt)return c.projectPrompt;
    const tags=[...worn(c,D().outfits||{}).values()].flatMap(o=>o.tags||[]);
    return joinTags([genderChoice(c)?.tags ?? genderOf(c), dropRepeats(lookTags(c),genderChoice(c)?.tags), dropRepeats(tagText(tags))]);
}
export function peopleTags(cs) {
    const n = { girl: 0, boy: 0, other: 0 }; for (const c of cs) {const key=genderOf(c);if(key in n)n[key]++;}
    const w = (k, s) => n[k] ? (n[k] === 1 ? `1${k}` : `${n[k]}${k}s`) : '';
    return joinTags([w('boy'), w('girl'), w('other'), cs.length === 1 ? 'solo' : '']);
}
export { joinTags };
export async function toEnglish(text,model=currentModel()) {
    const g = G();
    if (/nai-diffusion-5/.test(model)||!AI.hasChinese(text)) return text;
    A().trCache ||= {};
    if (g.posZh === text && g.posEn) return g.posEn;
    if (A().trCache[text]) return A().trCache[text];
    if (!AI.currentApi()) {
        throw new Error('NovelAI 4.5 看不懂中文：先点「标签」，或者到设置 → AI 预设加一个接口');
    }
    toast('先把中文写成标签…');
    const en = await AI.translateToTags(text);
    const keys = Object.keys(A().trCache); if (keys.length > 60) delete A().trCache[keys[0]];
    A().trCache[text] = en; save();
    return en;
}
/** 固定提示词有中文：转过一次记住（按原文记） */
async function sceneEnglish(sc,model) { const t = expandWild(sc.t); if (!AI.hasChinese(t)) return t; return toEnglish(t,model); }
async function fixedEnglish(f) { const t = expandWild(f.t); if (!AI.hasChinese(t)) return t; if (/nai-diffusion-5/.test(currentModel())) return t; if (t === f.t && f.en && f.zh === f.t) return f.en; const en = await toEnglish(t); if (t === f.t) { f.en = en; f.zh = f.t; save(); } return en; }
/** 生图页现在的设置拍一份（批量用：排队时就定下来，中途改生图页不影响） */
function pickParams(src){
    return Object.fromEntries(PARAM_NAI.filter(k=>k!=='naiRetry' && src?.[k]!=null).map(k=>[k,src[k]]));
}
export function recipe(snap=snapshot()){
    const r=structuredClone(snap),d=D();
    r.looks||={};r.cast||=[];
    r.model=currentModel(snap);
    if(r.active && M.resolveTicket(d,r.active)){
        r.artistText??=M.ticketString(d,r.active);
        r.artistNeg??=M.ticketNeg(d,r.active);
        r.artistName??=M.ticketName(d,r.active);
    }
    for(const c of castList(r.cast,r.looks)){
        const look=r.looks[c.key]||={};
        for(const k of ['outfitId','outfitMode','accessoryIds','mutedAccessories'])look[k]=structuredClone(c[k]);
        if(!look.token)look.token=M.uid('look');
    }
    return r;
}
function restoreRecipe(src){
    const r=structuredClone(src),a=A(),d=D(),g=G();
    d.active=r.active&&M.resolveTicket(d,r.active)?r.active:null;
    a.cast=r.cast.filter(k=>d.characters?.[k]||a.projectCast?.[k]);
    a.nextLooks||={};
    for(const k of a.cast){
        if(r.looks?.[k])a.nextLooks[k]=r.looks[k];
        else delete a.nextLooks[k];
    }
    a.useRef=r.useRef;a.ref=r.ref||null;
    a.vibeIds=r.vibes||[];d.vibeActive=Object.values(d.vibeGroups||{}).find(v=>v?.vibes?.length&&v.vibes.length===a.vibeIds.length&&v.vibes.every((x,i)=>x.id===a.vibeIds[i]))?.id||null;a.scene=r.scene?{...r.scene,on:true}:{...a.scene,on:false};
    Object.assign(a.nai,pickParams(r.params));
    for(const k of [...PARAM_GEN,'model','palette','neg'])if(k in r)g[k]=r[k];
    g.negToken=M.uid('neg');g.comboOn=!!r.comboData;if(g.comboOn)g.combo=r.comboData;
    setPos(r.pos||'');save({flush:true});
    toast(a.cast.length!==r.cast.length||(!d.active&&r.active)?'部分角色或画师已不在库中':'已恢复设置，可继续修改');
}
export function snapshot() {
    const g = G();
    return { negToken:g.negToken,params:pickParams(naiCfg()), comboData:g.comboOn?structuredClone(g.combo):null, looks:structuredClone(Object.fromEntries(A().cast.filter(k=>A().nextLooks?.[k]).map(k=>[k,A().nextLooks[k]]))),palette:structuredClone(g.palette),projectId:A().projectId,model:g.model, vibes:selected().map(v=>v.id), active: D().active, cast: [...A().cast], scene: fixedOn()[0] ? { t: A().scene.t, neg: A().scene.neg || '', n: A().scene.n || '' } : null, pos: g.pos, neg: g.neg || '', combo: g.comboOn ? (g.combo || []).filter(x => x.it).map(x => x.it[1]) : [], size: g.size, cw: g.cw, ch: g.ch, steps: g.steps, free: g.free, useRef: A().useRef, ref: A().ref ? { ...A().ref } : null };
}
/** 拼出要发给 NovelAI 的提示词。snap 不给就用生图页现在的 */
export function negativeParts(q,aneg,sc,cs,extra){
    const parts=[['s5','模型预设',q.ucp],['s1','画师默认',aneg],['s3','固定词附带',sc?.neg||''],['s2','角色',joinTags(cs.map(c=>c.negative||''))]];
    const base=joinTags(parts.map(x=>x[2]));
    parts.push(['s6','仅下次',extra?dropRepeats(extra,base):'']);
    return parts;
}
export async function composeNow(snap = snapshot(), { posText, charExtra = {}, scene } = {}) {
    const sc = scene !== undefined ? scene : snap.scene;
    const d = D(), s = {...naiCfg(),...pickParams(snap.params),novelaimode:currentModel(snap)};
    const artist = M.cleanArtistPrefixes(snap.artistText ?? (snap.active && M.resolveTicket(d, snap.active) ? M.ticketString(d, snap.active) : ''));
    const aneg = snap.artistNeg ?? (snap.active && M.resolveTicket(d, snap.active) ? M.ticketNeg(d, snap.active) : '');
    const cs = castList(snap.cast,snap.looks||{});
    const pos = joinTags([await toEnglish(expandWild(String(posText ?? snap.pos).trim()),s.novelaimode),palettePrompt(snap.palette)]);
    const fixed = sc?.t ? [await sceneEnglish(sc,s.novelaimode)] : [];
    const q = qualityPresets({ ...s, UCP_novelai: N.ucpValue(s) });
    if (String(s.UCP_novelai) === 'custom') q.ucp = String(s.UCP_custom || '').trim();
    const body = joinTags([peopleTags(cs), pos, ...fixed, ...(snap.combo || [])]);
    const positive = joinTags([artist, body, String(s.AQT_novelai) !== '' ? dropRepeats(q.aqt, body) : '']);
    const negative=joinTags(negativeParts(q,aneg,sc,cs,snap.neg).map(x=>x[2]));
    const multi = cs.length > 1;
    const chars = multi ? cs.map(c => ({ prompt: joinTags([charPrompt(c), charExtra[c.key] || '']), uc: '' })) : [];
    const single = cs.length === 1 ? joinTags([charPrompt(cs[0]), charExtra[cs[0].key] || '']) : '';
    let director = null;
    if (snap.useRef && N.charRefSupported(s.novelaimode)) {
        const refs = cs.flatMap(c => D().charRefGroups?.[c.charRef]?.refs || []);
        if (refs.length) director = await Promise.all(refs.map(async r => ({ key: M.uid('k'), data: (await db.imageDataUrl(r.path)).split(',')[1], type: r.type || 'character', strength: Number(r.strength ?? 0.6) })));
    }
    return { positive: single ? joinTags([artist, peopleTags(cs), dropRepeats(single,peopleTags(cs)), pos, ...fixed, ...(snap.combo || []), s.AQT_novelai ? dropRepeats(q.aqt, body + ', ' + single) : '']) : positive, negative, chars, director };
}
export async function placeRef(path,drawn=false,strength=drawn ? .55 : .6) {
    try{
        const im=new Image(); im.src=await db.imageDataUrl(path); await im.decode();
        const [w,h]=sizeOf(), small=w*h<=640*640;
        const diff=x=>Math.abs(Math.log((x.w/x.h)/(im.width/im.height)));
        const best=SIZE_LIST.filter(x=>small===(x.o==='小')).sort((a,b)=>diff(a)-diff(b))[0];
        G().size=best.k; A().ref={path,strength,noise:0,drawn}; save(); renderGen();
        if(!drawn)toast('已放进垫图　'+orientOf(best.k)+' '+best.w+'×'+best.h);
        return true;
    }catch(e){toast('底图打不开，保留原设置');return false;}
}
export async function i2iImage(path, w, h) {
    const src = await db.imageDataUrl(path);
    const im = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('垫图打不开')); i.src = src; });
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    const k = Math.min(w / im.naturalWidth, h / im.naturalHeight); const dw = im.naturalWidth * k, dh = im.naturalHeight * k;
    x.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh);
    return c.toDataURL('image/png').split(',')[1];
}
/** 按一份设置出一张，存进历史。批量和单张都走这里 */
export async function genOne(snap, { posText, charExtra, scene, seed, from = '生图', signal } = {}) {
    const s = naiCfg();
    const savedRecipe=recipe(snap);
    if(posText!=null)savedRecipe.pos=posText;
    if(scene!==undefined)savedRecipe.scene=scene;
    const [w, h] = sizeOf(snap);
    const p = await composeNow(snap, { posText, charExtra, scene });
    const i2i = snap.ref ? { image: await i2iImage(snap.ref.path, w, h), strength: snap.ref.strength ?? 0.6, noise: snap.ref.noise ?? 0 } : null;
    const cfg = { ...s, ...pickParams(snap.params), novelai_steps: String(snap.steps), naiFreeOnly: String(!!snap.free) };
    const model=currentModel(snap);
    p.refs=await vibeRefs(snap,model,p.director,signal);
    const r = await N.withModel(model, () => withCfg(cfg, () => N.generate({ ...p, width: w, height: h, i2i, seed, signal })));
    if(snap.palette)r.sent.palette=snap.palette;
    r.recipe=savedRecipe;
    return storeResult(r, from, snap.active,snap.projectId||null);
}
export async function storeResult(r, from, ref = null,projectId=A().projectId) {
    const im = await db.putImage(r.image);
    const item = { id: M.uid('h'), projectId, url: im.path, thumb: im.path, w: im.w, h: im.h, sent: r.sent, recipe:r.recipe, from, ref: ref ? { type: ref.type, id: ref.id } : null, at: Date.now() };
    D().history.unshift(item); save(); if(D().history.length===+A().hisCap)toast('历史已达到提醒张数，可手动整理');
    return item;
}
let busy = false, ctl = null;
export async function generate({ raw,repeat } = {}) {
    if (busy) { ctl?.abort(); N.stopQueue(); return; }
    if (!hasKey()) { toast('先到设置 → NovelAI 填 key'); push('nai'); return; }
    const g = G();
    if (!repeat && !raw && !g.pos.trim() && !castList().length && !D().active && !fixedOn().length) { toast('先写画什么'); return; }
    if (!raw && D().active && isBlocked(D().active)) { /* 拉黑的也照样能生图，不拦 */ }
    if(!repeat && !raw && A().ref?.drawn && !g.pos.trim() && !fixedOn().length && !castList().length){
        $('#pos').focus();toast('先写想画的人物和动作，或选角色');return;
    }
    const hero = $('#hero');
    busy = true; ctl = new AbortController(); hero.classList.add('busy'); $('#goTxt').textContent = '停止';
    try {
        let item;
        if(repeat){
            item=await genOne({...repeat,free:!!(repeat.free||g.free)},{signal:ctl.signal});
        }else if (raw) {
            const w = raw.params?.width || sizeOf()[0], h = raw.params?.height || sizeOf()[1];
            const refs=raw.palette?.vibe?await vibeRefs({palette:raw.palette,vibes:[],free:G().free},currentModel(),null,ctl.signal):null;
            const r = await N.withModel(currentModel(),()=>N.generate({ refs,positive: raw.prompt, negative: raw.negative, chars: (raw.chars || []).map(c => ({ prompt: c })), width: w, height: h, signal: ctl.signal }));
            if(raw.palette)r.sent.palette=raw.palette;
            item = await storeResult(r, '生图');
        } else { const snap=snapshot();item=await genOne(snap,{signal:ctl.signal});consumeExtraNegative(snap); }
        if(item.sent?.i2i)$('#refQ').hidden=true;
        showHero(item.url);
        $('.gen-scroll').scrollTop=0;
        { const sc = fixedOn()[0]; if (sc) { const r = A().recentScenes.filter(x => x.t !== sc.t); r.unshift({ n: sc.n, t: sc.t, neg: sc.neg || '', tags: sc.tags || [],castHints:sc.castHints||[], at: Date.now() }); A().recentScenes = r.slice(0, 30); } }
        A().castRecent = [...A().cast, ...A().castRecent.filter(k => !A().cast.includes(k))].slice(0, 20);
        if (D().active) M.touchRecent(D(), D().active);
        save();
        $('#hero').animate?.([{ opacity: .6 }, { opacity: 1 }], { duration: 300 });
    } catch (e) { if (e?.name !== 'AbortError') toast(errText(e)); }
    finally { busy = false; ctl = null; hero.classList.remove('busy'); $('#goTxt').textContent = '生成新图'; renderGen(); }
}
// 生图参数临时盖在设置上（步数、只出不花）
export async function withCfg(over, fn) { S.naiOver = over; try { return await fn(); } finally { S.naiOver = null; } }

// ── 参数面板 ──
let stepSet;
const PARAM_GEN = ['size', 'steps', 'free', 'cw', 'ch','model'];
const PARAM_NAI = ['novelaimode', 'novelai_sampler', 'Schedule', 'nai3Scale', 'cfg_rescale', 'UCP_novelai', 'UCP_custom', 'AQT_novelai','naiRetry','nai3Variety','novelai_seed'];
const paramValues = () => ({ gen: { ...Object.fromEntries(PARAM_GEN.map(k => [k, G()[k]])), model:currentModel(), count: 1 }, nai: Object.fromEntries(PARAM_NAI.map(k => [k, A().nai?.[k] ?? N.DEFAULTS[k]])) });
const activeParam = () => A().paramSets.find(x => x.id === A().paramSetId);
const paramDirty = () => { const p = activeParam(); if (!p) return true; const cur = paramValues(); return PARAM_GEN.some(k => p.gen?.[k]!=null && cur.gen[k] !== p.gen[k]) || PARAM_NAI.some(k => cur.nai[k] !== (p.nai?.[k] ?? N.DEFAULTS[k])); };
export function applyParamSet(p){
    if(!p)return;
    for(const key of PARAM_GEN)if(p.gen?.[key]!=null)G()[key]=p.gen[key];
    Object.assign(A().nai ||= {},pickParams(p.nai));
    if(!p.gen?.model&&p.nai?.novelaimode)G().model=p.nai.novelaimode;
    A().paramSetId=p.id;
}
function renderShortcuts(){
    for(const [i,b] of $$('#shpSeg button').entries()){
        b._original??=b.innerHTML;
        const p=A().paramSets.find(x=>x.id===A().paramSlots?.[i]);
        b.dataset.preset=p?.id||'';
        b.setAttribute('aria-label',p?.name||b.dataset.v);b.title=p?.name||b.dataset.v;
        if(p){b.textContent=p.name;b.classList.toggle('on',p.id===A().paramSetId&&!paramDirty());}
        else if(!b.querySelector('span'))b.innerHTML=b._original;
    }
}
async function assignSlot(i){
    const id=await pick('首页快捷位 '+(i+1),[{v:'',t:'恢复默认方向'},...A().paramSets.map(p=>({v:p.id,t:p.name,sub:sizeName(p.gen.size)+' '+p.gen.steps+' 步'}))],A().paramSlots?.[i]);
    if(id!==undefined)(A().paramSlots||=[])[i]=id;
    paramSync();openSheet('params');
}
function renderParamCards() {
    $('#slotList').innerHTML=['竖','横','方'].map((v,i)=>'<button data-slot="'+i+'">'+esc(A().paramSets.find(p=>p.id===A().paramSlots?.[i])?.name||v)+' '+ico('edit',15)+'</button>').join('');
    $('#paramCards').innerHTML = A().paramSets.map(p => `<button class="param-card${p.id === A().paramSetId ? ' on' : ''}" data-id="${esc(p.id)}"><b>${esc(p.name)}</b><small>${esc(sizeName(p.gen?.size || '竖'))}　${p.gen?.steps || 28} 步${p.id === A().paramSetId && paramDirty() ? '　改过' : ''}</small></button>`).join('');
}
function initParams() {
    $('#slotList').onclick=e=>{const b=e.target.closest('[data-slot]');if(b)assignSlot(+b.dataset.slot);};
    longPress($('#shpSeg'),'button',(_,b)=>assignSlot($$('#shpSeg button').indexOf(b)));
    $('#shpSeg').addEventListener('click',e=>{
        const id=e.target.closest('button')?.dataset.preset;if(!id)return;
        e.stopImmediatePropagation();applyParamSet(A().paramSets.find(p=>p.id===id));paramSync();
    },true);
    $('#paramCards').onclick = e => { const b = e.target.closest('[data-id]'); if (!b) return; const p = A().paramSets.find(x => x.id === b.dataset.id); if (!p) return; applyParamSet(p); paramSync(); toast('已换成 ' + p.name); };
    $('#paramSave').onclick = async () => { const name = await ask({ title: '存成一套参数', ok: '保存', input: '', placeholder: '方案名字' }); if (!name) return; const p = { id: M.uid('ps_'), name, ...paramValues() }; A().paramSets.push(p); A().paramSetId = p.id; paramSync(); openSheet('params'); toast('已保存，可绑定到首页快捷位'); };
    longPress($('#paramCards'), '.param-card', async (_, el) => {
        const p = A().paramSets.find(x => x.id === el.dataset.id); if (!p) return;
        const choice = await menu(p.name, [{ t: '改名' }, { t: '用现在的设置覆盖' }, { t: '删除这套参数', danger: true }]);
        if (choice === 0) { const name = await ask({ title: '改方案名', ok: '保存', input: p.name }); if (name) p.name = name; }
        if (choice === 1 && await ask({ title: '覆盖「' + p.name + '」？', ok: '覆盖' })) Object.assign(p, paramValues());
        if (choice === 2 && A().paramSets.length > 1 && await ask({ title: '删除「' + p.name + '」？', ok: '删除', danger: true })) { A().paramSets = A().paramSets.filter(x => x !== p); if (A().paramSetId === p.id) A().paramSetId = A().paramSets[0].id; }
        paramSync();openSheet('params');
    });
    $('#sizeGrid').onclick = e => { const b = e.target.closest('[data-sz]'); if (!b) return; G().size = b.dataset.sz; paramSync(); };
    stepSet = knob($('#stepK'), 1, 50, 28, v => { const g = G(); g.steps = v; $('#stepN').textContent = v; if (v > 28 && g.free) { g.free = false; toast('超过 28 步会花 Anlas'); } paramSync(); });
    for (const id of ['cw', 'ch']) $('#' + id).addEventListener('change', () => { G()[id] = Math.max(64, Math.round((+$('#' + id).value || 1024) / 64) * 64); $('#' + id).value = G()[id]; paramSync(); });
    $('#freeT').onclick = () => { const g = G(); g.free = !g.free; if (g.free && g.steps > 28) g.steps = 28; paramSync(); };
    onSheet.params = paramSync;
}
function paramSync() {
    const g = G(), [w, h] = sizeOf();
    const cur = g.size === '自定' ? '自定' : sizeKey(g.size), box = (w, h) => { const m = 28 / Math.max(w, h); return `<span class="szb" style="width:${Math.round(w * m)}px;height:${Math.round(h * m)}px"></span>`; };
    $('#sizeGrid').innerHTML = ['竖', '横', '方', '小'].map(o => `<p class="szh">${o === '小' ? '小图 出得快' : o}</p><div class="szg">${SIZE_LIST.filter(x => x.o === o).map(x => `<button data-sz="${x.k}" class="${cur === x.k ? 'on' : ''}" aria-label="${x.o} ${x.r} ${x.w}×${x.h}">${box(x.w, x.h)}<b>${x.r}</b><small>${x.w}×${x.h}</small></button>`).join('')}${o === '小' ? `<button data-sz="自定" class="${cur === '自定' ? 'on' : ''}"><span class="szb cus"></span><b>自定</b><small>${cur === '自定' ? g.cw + '×' + g.ch : '自己填'}</small></button>` : ''}</div>`).join('');
    $('#customRow').hidden = g.size !== '自定'; $('#cw').value = g.cw; $('#ch').value = g.ch;
    $('#sizeTxt').textContent = w * h > 1024 * 1024 ? (g.free ? '这个尺寸超出免费范围，出图时会压到 1024×1024 以内' : '这个尺寸超出免费范围，会花 Anlas') : '';
    stepSet(g.steps, true); $('#stepN').textContent = g.steps;
    $('#freeT').classList.toggle('on', !!g.free); $('#freeT .box').classList.toggle('on', !!g.free);
    tuning(paramSync); renderParamCards();
    save(); renderGen();
}

// ── 历史 ──
let hisShown = 0, hisObs = null, hisPick = null;
/** 从历史里挑一张（垫图用） */
export function pickFromHistory(cb, title = '挑一张') { openSheet('history'); hisPick = cb; $('#sh-history h2').textContent = title; }
export const heroNow = () => heroPath;
function initHistory() {
    onSheet.history = () => { hisShown = 0; $('#hisGrid').innerHTML = ''; $('#hisN').textContent = D().history.length + ' 张'; moreHistory(); };
    hisObs = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) moreHistory(); }, { root: $('#hisScroll'), rootMargin: '400px' });
    hisObs.observe($('#hisMore'));
    $('#hisGrid').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; if (hisPick) { const f = hisPick; hisPick = null; closeSheet(); f(b.dataset.p); return; } showHero(b.dataset.p); push('viewer', { path: b.dataset.p }); };
    $('#sh-history').addEventListener('closed', () => { hisPick = null; $('#sh-history h2').textContent = '历史'; });
}
function moreHistory() {
    const h = D().history.filter(db.historyPath); $('#hisN').textContent=h.length+' 张'; $('#hisMore').textContent = h.length ? '' : D().history.length?'暂无可显示的图片':'还没有出过图';
    if (!$('#sh-history').classList.contains('on') || hisShown >= h.length) return;
    const part = h.slice(hisShown, hisShown + 60); let html = '', lastDay = hisShown ? dayLabel(h[hisShown - 1].at) : '';
    for (const it of part) { const day = dayLabel(it.at); if (day !== lastDay) { html += `<div class="hisday">${day}</div>`; lastDay = day; } html += `<button data-p="${esc(db.historyPath(it))}" aria-label="${day} 的图"></button>`; }
    $('#hisGrid').insertAdjacentHTML('beforeend', html);
    const pending=[...$('#hisGrid').querySelectorAll('button:not([data-l])')];
    Promise.all(pending.map(async b=>{
        b.dataset.l=1;
        const p=b.dataset.p;
        let url=await db.preview(p);
        if(!b.isConnected)return;
        if(!url){
            const it=h.find(x=>x.url===p);
            db.missing(p);
            if(it&&db.historyPath(it)){
                b.dataset.p=db.historyPath(it);
                url=await db.preview(b.dataset.p);
            }
        }
        if(url)b.style.backgroundImage=`url(${JSON.stringify(url)})`;
        else {db.missing(b.dataset.p);b.remove();}
    })).then(()=>{
        const count=D().history.filter(db.historyPath).length;
        $('#hisN').textContent=count+' 张';
        if(!count)$('#hisMore').textContent='暂无可显示的图片';
        if(pending.some(b=>!b.isConnected)&&$('#sh-history').classList.contains('on')){
            hisShown=$('#hisGrid').querySelectorAll('button').length;
            if($('#hisMore').getBoundingClientRect().top<innerHeight+400)moreHistory();
        }
    });
    hisShown += part.length;
}

// ── 参考图（垫图） ──
let refSet;
function initRef() {
    refSet = knob($('#refK'), 1, 99, 70, v => { if (A().ref) { A().ref.strength = v / 100; $('#refN').textContent = v; save(); } });
    onSheet.ref = async () => {
        const r = A().ref; $('#refPrev').hidden = !r; $('#refClear').hidden = !r; $('#refFind').hidden = !r;
        if (r) { $('#refImg').src = (await db.thumbUrl(r.path)).url; const v = Math.round((r.strength ?? 0.6) * 100); refSet(v, true); $('#refN').textContent = v; }
    };
    $('#refFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const im = await db.putImage(f); await placeRef(im.path);  closeSheet(); } catch (er) { toast(errText(er)); } };
    $('#refClear').onclick = () => { A().ref = null; save(); renderGen(); closeSheet(); };
    $('#refFind').onclick = () => { const p = A().ref?.path; closeSheet(); if (p) push('findArt', { path: p }); };
}

// ═════ 选入画角色 ═════
let castQ = '', canonHits = [], canonTimer = null, canonFor = '';
function initCast() {
    onSheet.cast = () => { castQ = ''; $('#castQ').value = ''; canonHits = []; $('#refToggle').classList.toggle('on', !!A().useRef); $('#refToggle .box').classList.toggle('on', !!A().useRef); renderCast(); };
    $('#castQ').oninput = () => { castQ = $('#castQ').value.trim(); renderCast(); clearTimeout(canonTimer); if (castQ.length >= 2 && AI.currentApi()) canonTimer = setTimeout(() => findCanon(castQ), 700); };
    $('#castDone').onclick = () => { closeSheet(); renderGen(); };
    $('#refToggle').onclick = () => { A().useRef = !A().useRef; $('#refToggle .box').classList.toggle('on', A().useRef); save(); renderGen(); };
    const body = $('#castBody');
    body.addEventListener('click', e => {
        const t = e.target.closest('.ct'); if (t) { const k = t.dataset.c, a = A(); a.cast = a.cast.includes(k) ? a.cast.filter(x => x !== k) : [...a.cast, k]; renderGen();t.classList.toggle('sel', a.cast.includes(k)); t.setAttribute('aria-pressed', a.cast.includes(k)); $('#castN').textContent = a.cast.length; save(); return; }
        const f = e.target.closest('[data-addfan]'); if (f) { addCanon(canonHits[+f.dataset.addfan]); return; }
        if (e.target.closest('[data-newc]')) newChar(castQ);
    });
    let drag = null;
    longPress(body, '.ct', (e, t) => {
        const k = t.dataset.c, a = A();
        if (t.closest('#pinGrid')) { drag = { t, id: e.pointerId }; t.classList.add('lift'); try { t.setPointerCapture(e.pointerId); } catch { } return; }
        a.castPins = [k, ...a.castPins.filter(x => x !== k)]; save(); toast('已置顶 ' + (D().characters[k]?.name || '')); renderCast();
    });
    body.addEventListener('pointermove', e => { if (!drag) return; const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('#pinGrid .ct'); if (el && el !== drag.t) { const g = $('#pinGrid'), arr = [...g.children]; const i = arr.indexOf(drag.t), j = arr.indexOf(el); g.insertBefore(drag.t, i < j ? el.nextSibling : el); } });
    const end = () => { if (!drag) return; drag.t.classList.remove('lift'); A().castPins = [...$('#pinGrid').children].map(x => x.dataset.c); save(); drag = null; };
    body.addEventListener('pointerup', end); body.addEventListener('pointercancel', end);
}
const charHay = c => [c.name, ...(c.aliases || []), c.canonTag, c.work].filter(Boolean).join(' ').toLowerCase();
function tile(c) { const sel = A().cast.includes(c.key); return `<button class="ct${sel ? ' sel' : ''}" data-c="${esc(c.key)}" aria-pressed="${sel}"><i data-av="${esc(c.key)}"></i><span>${esc(c.name)}</span></button>`; }
function renderCast() {
    const chars = Object.values(D().characters || {}).filter(c => c && c.key);
    const a = A(); let h = '';
    if (castQ) {
        const q = castQ.toLowerCase(); const mine = chars.filter(c => charHay(c).includes(q));
        if (canonHits.length) h += '<div class="shd"><h2>认出来的同人</h2></div><div class="list flat">' + canonHits.map((r, i) => { const have = chars.find(c => c.canonTag === r.canon); return `<div class="qf"><span class="flex1"><b style="font-weight:600">${esc(r.zh)}</b>　<span class="sub sm">${esc(r.canon)}</span></span><button class="act" data-addfan="${i}">${ico('plus', 16)}${have && a.cast.includes(have.key) ? '已选' : '选上'}</button></div>`; }).join('') + '</div>';
        if (mine.length) h += '<div class="shd"><h2>你的角色</h2></div><div class="cg">' + mine.map(tile).join('') + '</div>';
        if (!mine.length && !canonHits.length) h = `<p class="sub mt24 ctr">${canonFor === castQ ? '没找到「' + esc(castQ) + '」' : AI.currentApi() && castQ.length >= 2 ? '在认…' : '没找到「' + esc(castQ) + '」'}</p><div class="rowc" style="justify-content:center"><button class="act" data-newc>${ico('plus', 16)}新建这个角色</button></div>`;
    } else if (!chars.length) {
        h = '<div class="empty"><p>还没有角色，搜个名字试试</p></div>';
    } else {
        const by = k => chars.find(c => c.key === k);
        const pins = a.castPins.map(by).filter(Boolean), pinK = new Set(pins.map(c => c.key));
        const recent = a.castRecent.map(by).filter(c => c && !pinK.has(c.key));
        const used = new Set([...pinK, ...recent.map(c => c.key)]);
        const fans = chars.filter(c => !used.has(c.key) && c.canonOn && c.canonTag);
        const groups = {}; for (const c of chars) if (!used.has(c.key) && !(c.canonOn && c.canonTag)) (groups[c.cardName || c.card || '自建'] ||= []).push(c);
        const sec = (t, list, id) => list.length ? `<div class="shd"><h2>${esc(t)}</h2></div><div class="cg"${id ? ` id="${id}"` : ''}>${list.map(tile).join('')}</div>` : '';
        h = sec('置顶', pins, 'pinGrid') + sec('最近用过', recent) + sec('同人', fans) + Object.entries(groups).sort((x, y) => (x[0] === '自建') - (y[0] === '自建')).map(([k, l]) => sec(k === '自建' ? '自建' : k, l)).join('');
    }
    $('#castBody').innerHTML = h; $('#castN').textContent = a.cast.length; paintAvatars($('#castBody'));
}
async function findCanon(q) {
    try { const r = await AI.identifyCanon(q); if (castQ !== q) return; canonFor = q; canonHits = r.canon ? [r] : []; renderCast(); }
    catch (e) { if (castQ === q) { canonFor = q; renderCast(); toast(errText(e)); } }
}
function addCanon(r) {
    const d = D(); d.characters ||= {};
    let c = Object.values(d.characters).find(x => x.canonTag === r.canon);
    if (!c) { const key = M.uid('c_'); c = d.characters[key] = { key, name: r.zh || castQ, aliases: [], canonTag: r.canon, canonOn: true, work: r.work, series: r.series, appearance: [{ en: '1' + r.gender, zh: r.gender === 'boy' ? '男' : '女' }], nsfwBody: [], outfitMode: 'story', outfits: [], outfitId: '', negative: '', charRef: '', createdAt: Date.now() }; }
    const a = A(); if (!a.cast.includes(c.key)) a.cast.push(c.key);
    save(); toast('已选上 ' + c.name); renderCast();
}
async function newChar(name) {
    const g = await menu('「' + name + '」是', [{ t: '女', ic: 'user' }, { t: '男', ic: 'user' }]); if (g == null) return;
    const d = D(); d.characters ||= {}; const key = M.uid('c_');
    d.characters[key] = { key, name, aliases: [], appearance: [{ en: g ? '1boy' : '1girl', zh: g ? '男' : '女' }], nsfwBody: [], outfitMode: 'story', outfits: [], outfitId: '', negative: '', charRef: '', createdAt: Date.now() };
    A().cast.push(key); A().castPins.push(key); save(); castQ = ''; $('#castQ').value = ''; renderCast(); toast('已新建');
}

// ═════ 固定词 ═════
function initFixed() {
    onPage.fixed = renderFix;
    $('#qfix').innerHTML = AI.FIX_KEYS.map(k => `<button class="act" data-k="${k}">${ico('wand', 16)}${k}</button>`).join('');
    const busyBtn = async (b, fn) => { if (b.disabled) return; b.disabled = true; try { await fn(); } catch (e) { toast(errText(e)); } finally { b.disabled = false; } };
    $('#aiWrite').onclick = () => busyBtn($('#aiWrite'), async () => { const t = $('#ask').value.trim(); if (!t) { toast('先写想要的场景'); return; } $('#aiTags').value = await AI.fixedFromText(t); $('#aiOut').hidden = false; });
    $('#qfix').onclick = e => { const b = e.target.closest('[data-k]'); if (b) busyBtn(b, async () => { $('#aiTags').value = await AI.reviseTags($('#aiTags').value, b.dataset.k); }); };
    $('#saveFix').onclick = () => busyBtn($('#saveFix'), async () => {
        const t = $('#aiTags').value.trim(); if (!t) return;
        let n = t.slice(0,16);
        n = await ask({ title: '存成固定提示词', ok: '保存', input: n }); if (!n) return;
        const f = { id: M.uid('f'), n, t, neg: '', tags: [] }; A().fixed.unshift(f); A().scene = { n, t, neg: '', on: true, from: f.id }; save(); renderFix(); renderGen(); toast('已存下，正在用');
    });
    $('#appendFix').onclick = () => { const t = $('#aiTags').value.trim(); if (!t) return; const g = G(); setPos(g.pos.trim() ? g.pos.trim().replace(/[,，]\s*$/, '') + ', ' + t : t, '接上固定提示词'); toast('已接在正面后面', { action: '撤销', onAction: () => posUndo.undo() }); };
    const L = $('#fixList');
    L.addEventListener('click', e => {
        const d = e.target.closest('[data-del]'); if (d) { const id = d.dataset.del, f = A().fixed.find(x => x.id === id), i = A().fixed.indexOf(f); A().fixed = A().fixed.filter(x => x.id !== id); const tid = trashPut({ kind: 'fixed', name: f.n, payload: { f, i } }); save(); renderFix(); renderGen(); toast('已放进回收站', { action: '撤销', onAction: () => import('./extra.js').then(x => { x.trashRestore(tid); renderFix(); }) }); return; }
        const b = e.target.closest('[data-tog]'); if (!b) return; const f = A().fixed.find(x => x.id === b.dataset.tog); f.on = !f.on; b.classList.toggle('on', f.on); b.setAttribute('aria-pressed', f.on); save(); renderGen();
    });
    let fd = null;
    L.addEventListener('pointerdown', e => { const h = e.target.closest('.hdl'); if (!h) return; const row = h.closest('.frow'); fd = { row }; row.classList.add('drag'); h.setPointerCapture(e.pointerId); });
    L.addEventListener('pointermove', e => { if (!fd) return; const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.frow'); if (el && el !== fd.row && el.parentElement === L) { const a = [...L.children]; const i = a.indexOf(fd.row), j = a.indexOf(el); L.insertBefore(fd.row, i < j ? el.nextSibling : el); } });
    const endDrag = () => { if (!fd) return; fd.row.classList.remove('drag'); const order = [...L.children].map(r => r.dataset.id); A().fixed.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); save(); fd = null; renderGen(); };
    L.addEventListener('pointerup', endDrag); L.addEventListener('pointercancel', endDrag);
    let sw = null;
    L.addEventListener('touchstart', e => { if (e.target.closest('.hdl')) return; const row = e.target.closest('.frow'); if (!row) return; sw = { row, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0 }; }, { passive: true });
    L.addEventListener('touchmove', e => { if (!sw) return; const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y; if (Math.abs(dy) > Math.abs(dx) && !sw.dx) { sw = null; return; } sw.dx = Math.min(0, Math.max(-88, dx)); sw.row.style.transition = 'none'; sw.row.style.transform = `translateX(${sw.dx}px)`; }, { passive: true });
    L.addEventListener('touchend', () => { if (!sw) return; const open = sw.dx < -44; sw.row.style.transition = ''; sw.row.style.transform = open ? 'translateX(-88px)' : ''; [...L.children].forEach(r => { if (r !== sw.row) r.style.transform = ''; }); sw = null; });
}
export function renderFix() {
    const list = A().fixed;
    $('#fixList').innerHTML = list.length ? list.map(f => `<div class="frow" data-id="${esc(f.id)}"><div style="flex:1"><div>${esc(f.n)}</div><div class="tg">${esc(f.t)}</div></div><span class="hdl" aria-label="按住拖动排序"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg></span><button class="del" data-del="${esc(f.id)}">${ico('trash', 18)}删除</button></div>`).join('') : '<div class="empty1">还没有存下的固定提示词</div>';
}

export { G, castList, fixedOn, queueBusy, blockSheet, wildNames, lintPrompt };
boot();
