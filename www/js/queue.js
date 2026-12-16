import * as background from './lib/background.js';
import {fitsCast} from './scenes.js';
// 批量：批量出例图、批量出图共用一个队列。排队的内容存在本地，关掉 APP 再打开接着出
import { $, $$, esc, D, A, save, toast, errText, onSheet, onPage, openSheet, closeSheet, push, back, tab, ask, pick, menu, longPress, saveToAlbum, M, db } from './ui.js';
import { isAccessory } from './wardrobe.js';
import { POOLS, poolByKey, allItems } from './pools.js';
import { pcfg, poolItems, cats, isOn, setOn, CHAR_CATS, onCats, rollSet, randDraw, deckDraw, shuffle } from './combo.js';
import { ico, row, boxEl, sleep } from './kit.js';
import * as N from './lib/nai.js';
import { renderGen, showHero, snapshot, consumeExtraNegative, genOne, hasKey, generate, G, SIZE_LIST, sizeName } from './app.js';
import { renderLib } from './lib.js';
import { addLog } from './log.js';
import { skipIn, artistSkip, expandWild, hasWild, paintThumbs } from './extra.js';

let savingAlbum = false, Q = null, running = false, ctl = null, wake = null;
const persist = () => db.kvSet('queue', Q ? JSON.parse(JSON.stringify(Q)) : null).catch(() => toast('队列未保存，关闭应用可能丢失进度'));
export const queueBusy = () => !!Q && Q.jobs.some(j => j.st === 'wait' || j.st === 'run');
const albumErrors = () => Q.jobs.filter(j=>j.st==='ok' && j.albumError).length;
const albumSummary = () => albumErrors() ? '　未存相册 '+albumErrors()+' 张' : '';
const done = () => Q.jobs.filter(j => j.st === 'ok').length, fail = () => Q.jobs.filter(j => j.st === 'err').length, total = () => Q.jobs.filter(j => j.st !== 'skip').length;

// ═════ 跑队列 ═════
async function runQueue() {
    if (running || !Q) return;
    if (!hasKey()) { toast('先到设置 → NovelAI 填 key'); return; }
    running = true; Q.paused = false; persist(); draw();
    const guarded=await background.beginBatch(total(),done()+fail());
    if(!guarded){
        wake=await keepAwake(true);
        if(window.Capacitor?.getPlatform?.()==='android')toast('后台服务未启动，请保持应用在前台');
    }
    notifyStart();
    try {
        while (Q && !Q.paused) {
            const j = Q.jobs.find(x => x.st === 'wait'&&!Q.rounds[x.round].paused); if (!j) break;
            j.st = 'run'; persist(); draw();
            ctl = new AbortController();
            try {
                const it = await runJob(j, ctl.signal);
                j.st = 'ok'; j.path = it.url;
            } catch (e) {
                if (e?.name === 'AbortError') { if (j.st === 'run') j.st = Q?.stopped||Q.rounds[j.round].stopped ? 'skip' : 'wait'; if(!Q.paused&&Q.rounds[j.round].stopped)continue;if(!Q.stopped)Q.paused=true;break; }
                j.st = 'err'; j.err = errText(e);
                addLog({ kind: 'batch', title: `批量 第 ${Q.jobs.indexOf(j) + 1} 张失败`, ok: false, detail: j.label + '\n' + j.err });
                if ([401, 402, 403].includes(e?.status)) { Q.paused = true; toast(j.err); }
            }
            persist(); draw(); notifyProgress();
            if (Q && !Q.paused && Q.jobs.some(x => x.st === 'wait') && Q.rounds[j.round].opts.gap) await background.backgroundDelay(Q.rounds[j.round].opts.gap * 1000);
        }
    } finally {
        ctl=null;
        await background.endBatch();
        if(!guarded)await keepAwake(false,wake);
        wake=null;running=false;
        if (Q && !queueBusy()) finish(); else { persist(); draw(); notifyProgress(); if(Q&&!Q.paused&&Q.jobs.some(j=>j.st==='wait'&&!Q.rounds[j.round].paused))setTimeout(runQueue,0); }
    }
}
function finish() {
    if (!Q || Q.finished) { draw(); return; }
    Q.finished = true; persist(); draw();
    const msg = `${Q.title}出完 ${done()} 张${fail() ? '　失败 ' + fail() : ''}` + albumSummary();
    addLog({ kind: 'batch', title: msg, ok: !fail() && !albumErrors(), detail: Q.jobs.filter(j => j.st === 'err').map(j => j.label + '  ' + j.err).join('\n') });
    notifyEnd(msg);
    if (!$('#batchRun').classList.contains('on')) toast(msg, { action: '去看看', actionIcon: 'go', onAction: () => push('batchRun') });
    renderLib(); renderGen();
}
const reweight = (text, w) => Math.abs(w - 1) < 0.001 ? text : M.tokenize(text).map(t => t.isArtist ? `${M.fmtWeight(t.weight * w)}::${t.text}::` : (t.raw || (Math.abs(t.weight - 1) < 0.001 ? t.text : `${M.fmtWeight(t.weight)}::${t.text}::`))).join(', ');
async function runJob(j, signal) {
    const round=Q.rounds[j.round],opts=round.opts;
    const d = D(), p = j.p, o = p.tpl ? {...opts,tpl:p.tpl,char:p.char} : opts;
    if (Q.kind === 'gen') {
        const seed = o.seedMode === 'inc' ? round.seed + j.seq : o.seedMode==='same'?round.seed:undefined;
        const base=p.override?{...round.snap,...p.override}:round.snap;
        const it = await genOne(base, { posText: p.posText, charExtra: p.charExtra, scene: p.scene, seed, from: '批量', signal });
        consumeExtraNegative(round.snap);
        if (o.album) await storeBatchPhoto(j, it.url);
        return it;
    }
    // 出例图
    let text = p.text, neg = p.neg || '';
    if (p.ref) { const t = M.resolveTicket(d, p.ref); if (!t) throw new Error('这串已经删掉了'); text = M.ticketString(d, p.ref); neg = M.ticketNeg(d, p.ref) || ''; }
    let pos = '', tneg = '';
    if (o.tpl?.type === 'tpl') { const t = d.templates[o.tpl.key]; pos = t?.positive || ''; tneg = t?.negative || ''; }
    if (o.tpl?.type === 'fixed') { const f = A().fixed.find(f => f.id === o.tpl.id);if(!f)throw Error('这条固定提示词已删除，请重新选择'); pos = f?.t || ''; tneg = [tneg, f?.neg].filter(Boolean).join(', '); }
    if (o.tpl?.type === 'own') pos = o.tpl.text || '';
    if (o.tpl?.type === 'scene') { pos = o.tpl.text || ''; tneg = o.tpl.neg || ''; }
    if (o.tpl?.type === 'srand') { const pool=(o.tpl.list||[]).filter(x=>fitsCast(x,o.char?1:0)); const sc = p.scene || pool[Math.floor(Math.random()*pool.length)]; if(!sc||!fitsCast(sc,o.char?1:0))throw Error('没有符合出场人数的固定词，请重新选择'); pos = sc?.t || ''; tneg = sc?.neg || ''; }
    const group=p.ref?.type==='group'?d.groups[p.ref.id]:null;
    const param=A().paramSets.find(x=>x.id===group?.paramId);
    const snap = { active:p.ref||null, model:group?.model||param?.gen?.model||param?.nai?.novelaimode||G().model,params:param?.nai, artistText: reweight(text, o.weight || 1), artistNeg: [neg, tneg, o.negExtra || ''].filter(Boolean).join(', '), cast: o.char ? [o.char] : [], looks:o.looks||{}, fixed: [], pos, size: o.size || '竖', steps: Math.min(G().free?28:50,param?.gen?.steps||G().steps), free: G().free, useRef: false, ref: null };
    const it = await genOne(snap, { seed: o.sameSeed ? (round.seed+Math.max(0,(p.rep||1)-1))>>>0 : undefined, from: '例图', signal });
    // 记下这张是哪串出的：之后在大图、对比页点「存成例图」直接存对地方；随机串没收进画师库的，记下串的内容，存的时候能一键新建
    if (p.ref) it.ref = { type: p.ref.type, id: p.ref.id }; else { it.artText = text; it.artName = p.label; }
    if (o.attach) {
        let ref = p.ref;
        if(!ref && p.rowId!=null)ref=Q.jobs.find(x=>x.p.text===p.text&&x.p.ref)?.p.ref;
        if (!ref) { ref = M.createFromString(d, { name: p.label, text, note: '批量随机', forceGroup: true }); if (ref?.type === 'group') d.groups[ref.id].name = p.label; p.ref = ref; }
        if(ref)p.ref=ref;
        const item = ref && M.resolveTicket(d, ref)?.item;
        if (item) { it.ref = { type: ref.type, id: ref.id }; delete it.artText; item.images.push({ id: M.uid('i'), path: it.url, nsfw: false, template: o.tpl?.key || '', createdAt: Date.now() }); save(); }
    }
    return it;
}
async function storeBatchPhoto(job, path) {
    try {
        await saveToAlbum(await db.imageDataUrl(path), '智库批量.png');
        delete job.albumError;
        return true;
    } catch (e) {
        job.albumError = errText(e);
        addLog({kind:'batch',title:'图片未存入相册',ok:false,detail:job.albumError});
        return false;
    }
}
let roundFilter=-1;
function initRounds(){
    if(!Q||Q.rounds)return;
    Q.rounds=[{opts:Q.opts,snap:Q.snap,seed:Q.seed}];
    Q.jobs.forEach((j,i)=>{j.round=0;j.seq=i;});
}
function startQueue(kind, title, jobs, opts, snap) {
    if(savingAlbum){toast('正在存相册，请稍候');return false;}
    if(!jobs.length)return toast('没有要出的');
    const append=Q&&(queueBusy()||running||opts.repeatRound);
    if(append&&Q.kind!==kind){toast('当前正在执行另一类任务');return false;}
    if(!append)Q={id:M.uid('q'),kind,title,jobs:[],opts,snap:snap||null,at:Date.now(),paused:false,rounds:[]};
    initRounds();
    const round=Q.rounds.length,seed=Math.floor(Math.random()*4294967000)+1;
    Q.rounds.push({opts:structuredClone(opts),snap:structuredClone(snap||null),seed});
    if(!round)Q.seed=seed;
    jobs.forEach((p,i)=>Q.jobs.push({id:Q.jobs.length,label:p.label,st:'wait',p:structuredClone(p),round,seq:i}));
    Q.finished=Q.stopped=Q.seen=false;
    roundFilter=-1;
    if(append)toast('已追加第 '+(round+1)+' 批，共 '+Q.jobs.length+' 张');
    addLog({ kind: 'batch', title: `${title}开始 ${jobs.length} 张`, ok: true, detail: '' });
    persist(); if ($('#batchArt').classList.contains('on')) back(); if(!$('#batchRun').classList.contains('on'))push('batchRun'); draw(); if(!Q.paused)runQueue(); return true;
}

// ═════ 批量时屏幕保持亮着（锁屏后安卓会把网页暂停） ═════
async function keepAwake(on, lock) {
    const ka = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.KeepAwake : null;
    try { if (ka) { await (on ? ka.keepAwake() : ka.allowSleep()); return null; } } catch { }
    try { if (on) return await navigator.wakeLock?.request('screen'); await lock?.release(); } catch { }
    return null;
}
// ═════ 通知（手机通知栏） ═════
const LN = () => (window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.LocalNotifications : null);
async function notifyStart() { const ln = LN(); if (!ln) return; try { const p = await ln.checkPermissions(); if (p.display !== 'granted') await ln.requestPermissions(); await ln.registerActionTypes({ types: [{ id: 'zk-batch', actions: [{ id: 'pause', title: '暂停' }, { id: 'stop', title: '停止', destructive: true }] }] }); } catch { } if(running)notifyProgress(); }
async function notifyProgress() { if(background.protectedBatch())return background.progress(total(),done()+fail()); const ln = LN(); if (!ln || !Q) return; try { await ln.schedule({ notifications: [{ id: 7, title: `智库 ${Q.title} ${done()}/${total()}`, body: Q.paused ? '暂停了，点开继续' : fail() ? `失败 ${fail()} 张` : '在出图，屏幕会保持亮着', ongoing: queueBusy(), autoCancel: !queueBusy(), actionTypeId: queueBusy() ? 'zk-batch' : undefined, extra: { go: 'batchRun' } }] }); } catch { } }
async function notifyEnd(msg) { const ln = LN(); if (!ln) return; try { await ln.cancel({ notifications: [{ id: 7 }] }); await ln.schedule({ notifications: [{ id: 8, title: '智库', body: msg, autoCancel: true, extra: { go: 'batchRun' } }] }); } catch { } }

// ═════ 进行中页面 ═════
let view='table',picked=new Set(), onlyPicked=false;
function exampleRef(j){
    return j.p.ref || D().history.find(h=>h.url===j.path)?.ref;
}
function isExample(j){
    const ref=exampleRef(j);
    return ref && M.resolveTicket(D(),ref)?.item.images.some(i=>i.path===j.path);
}
function savePicked(){
    let n=0;
    const refs=new Map();
    for(const id of picked){
        const j=Q.jobs[id],p=j.p;
        let ref=exampleRef(j);
        if(!ref && p.text){
            ref=refs.get(p.text)||M.createFromString(D(),{name:p.rowName||j.label,text:p.text,note:'批量随机',forceGroup:true});
            if(ref){refs.set(p.text,ref);p.ref=ref;const h=D().history.find(h=>h.url===j.path);if(h)h.ref=ref;}
        }
        const item=ref&&M.resolveTicket(D(),ref)?.item;
        if(!item||isExample(j))continue;
        item.images.push({id:M.uid('i'),path:j.path,nsfw:false,template:(p.tpl||Q.opts.tpl)?.key||'',createdAt:Date.now()});n++;
    }
    save();persist();draw();toast(n?'已存 '+n+' 张例图':'未找到对应画师');
}
function matrix(jobs,g){
    const rows=new Map(),cols=new Map();
    for(const j of Q.jobs){
        const p=j.p,t=p.tpl||Q.rounds[j.round].opts.tpl,who=p.char??Q.rounds[j.round].opts.char;
        const rk=p.text|| (p.ref?p.ref.type+':'+p.ref.id:p.rowId??j.id);
        const name=p.rowName||(p.ref&&M.resolveTicket(D(),p.ref)?M.ticketName(D(),p.ref):j.label);
        const ck=JSON.stringify([j.round,who,p.scene?.t||t?.id||t?.key||t?.text||'',p.rep||0]);
        const title=[p.charName||D().characters?.[who]?.name,p.scene?.n||p.tplName||(t&&t.type!=='none'?tplName(t):''),p.rep?'第 '+p.rep+' 张':''].filter(Boolean).join('  ')||'例图';
        if(!rows.has(rk))rows.set(rk,{name,cells:new Map()});
        const cells=rows.get(rk).cells;
        let key=ck,i=1;
        while(cells.has(key))key=ck+'#'+(++i);
        cols.set(key,{title:title+(i>1?'  '+i:''),round:j.round});cells.set(key,j);
    }
    const visible=new Set(jobs);
    const active=new Set();
    for(const r of rows.values())for(const [k,j] of r.cells)if(visible.has(j))active.add(k);
    const keys=[...cols.keys()].filter(k=>active.has(k));
    g.style.setProperty('--cols',keys.length);
    g.classList.toggle('single',keys.length===1);
    g.classList.toggle('wide',keys.length>=3);
    const shared=new Set(keys.map(k=>cols.get(k).title)).size===1;
    g.classList.toggle('allSaved',jobs.length>0&&jobs.every(isExample));
    const parts=[];
    function label(cls,txt){const el=document.createElement('span');el.className=cls;el.textContent=txt;parts.push(el);}
    label('brHead brAxis',Q.jobs.some(j=>j.p.ref?.type==='artist')?'画师':'画师串');
    for(const k of keys){
        const {round,title}=cols.get(k);
        label('brHead',Q.rounds.length===1?title:'第 '+(round+1)+' 批'+(shared?'':'  '+title));
    }
    for(const r of rows.values()){
        if(![...r.cells.values()].some(j=>visible.has(j)))continue;
        label('brAxis',r.name);
        const ref=[...r.cells.values()][0].p.ref;
        if(ref&&M.resolveTicket(D(),ref)){
            const name=parts.pop(),b=document.createElement('button');
            b.className='brAxis';b.textContent=name.textContent;b.dataset.edit=[...r.cells.values()][0].id;
            b.setAttribute('aria-label','编辑 '+r.name);parts.push(b);
        }
        for(const k of keys){
            const j=r.cells.get(k);
            if(visible.has(j))parts.push(brNodes.get('ok:'+j.id));
            else label('brMissing',!j||onlyPicked?'':({wait:'排队中',run:'生成中',err:'失败',skip:'跳过'})[j.st]||'');
        }
    }
    // Keep the same image elements and scroll position when a new result arrives.
    parts.forEach((el,i)=>{
        const old=g.children[i];
        if(old===el)return;
        if(!old)g.append(el);
        else if(old.dataset.j)g.insertBefore(el,old);
        else if(el.dataset.j||el.dataset.edit!==old.dataset.edit||old.textContent!==el.textContent||old.className!==el.className)old.replaceWith(el);
    });
    while(g.children.length>parts.length)g.lastChild.remove();
}
let brMode='', brOwner=null, brShown='', brNodes=new Map();
function draw() {
    const strip=$('#qStrip'), page=$('#batchRun');
    if(!Q){strip.hidden=true;return;}
    initRounds();
    const groups={wait:[],ok:[],err:[],skip:[],run:[]};
    for(const j of Q.jobs)groups[j.st].push(j);
    const {ok,wait,err,skip,run}=groups, current=run[0], next=wait[0];
    const processed=ok.length+err.length, count=Q.jobs.length;
    const fraction=processed/Math.max(count,1)*100+'%';
    const pause=Q.paused||(!running&&!Q.rounds.some(r=>r.paused)), finished=Q.finished;
    const status=Q.stopped?'已停止':finished?(err.length?'已结束':'已完成'):pause?(current?'本张生成后暂停':'已暂停'):current?'正在生成':!running&&Q.rounds.some(r=>r.paused)?'本批已暂停':'准备生成';
    const summary=['成功 '+ok.length+' 张',err.length?'失败 '+err.length+' 张':'',skip.length?'跳过 '+skip.length+' 张':''].filter(Boolean).join('    ');
    strip.hidden=!!(finished&&Q.seen);
    $('#qBar').style.width=fraction;
    $('#qTxt').textContent=finished?Q.title+'  '+summary:Q.title+'  '+processed+'/'+count+(pause?'  已暂停':'');
    if(!page.classList.contains('on'))return;
    if(finished)Q.seen=true;
    const g=$('#brGrid');
    if(brOwner!==Q){roundFilter=-1;brMode='';brOwner=Q;view='table';picked.clear();onlyPicked=false;brNodes.clear();brShown='';g.replaceChildren();}
    $('#brTitle').textContent=Q.title;
    $('#brState').hidden=false;
    const line=$('#brBatches');
    line.hidden=Q.kind!=='art'&&Q.rounds.length<2;
    $('#brAgain').hidden=Q.kind!=='art';
    const pick=$('#brRound');
    pick.hidden=Q.rounds.length<2;
    if(pick.options.length!==Q.rounds.length+1){
        pick.replaceChildren(new Option('全部批次','-1'));
        Q.rounds.forEach((r,i)=>pick.add(new Option('第 '+(i+1)+' 批',i)));
    }
    pick.value=roundFilter;
    const selected=Q.rounds[roundFilter];
    $('#brAgain').textContent='再出一批';
    $('#brAgain').disabled=!!Q.stopped&&running;
    $('#brRoundPause').hidden=$('#brRoundStop').hidden=!selected||!Q.jobs.some(j=>j.round===roundFilter&&['run','wait'].includes(j.st));
    $('#brRoundPause').textContent=selected?.paused?'继续本批':'暂停本批';
    if(selected)for(const k of ['wait','ok','err'])groups[k]=groups[k].filter(j=>j.round===roundFilter);
    $('#brStatus').textContent=status;
    $('#brSpin').hidden=!current||!!Q.stopped;
    $('#brName').textContent=finished||Q.stopped?summary:current?.label||next?.label||summary;
    $('#brTxt').textContent=processed+' / '+count;
    $('#brBar').style.width=fraction;
    $('#brMeter').setAttribute('aria-valuemax',count);
    $('#brMeter').setAttribute('aria-valuenow',processed);
    const pa=$('#brPause'),stop=$('#brStop');
    pa.hidden=stop.hidden=!!(finished||Q.stopped);
    pa.innerHTML=ico(pause?'play':'pause',18)+(pause?'继续':'暂停');
    const available=['ok','wait','err'].filter(k=>groups[k].length);
    if(!available.includes(brMode))brMode='';
    const mode=brMode||available[0]||'';
    const tabs=$('#brTabs');tabs.hidden=!mode||available.length===1&&mode==='ok';
    for(const b of tabs.children){
        const k=b.dataset.mode,n=groups[k].length;
        b.hidden=!n;b.textContent=({ok:'已生成',wait:'待生成',err:'失败'})[k]+'  '+n;
        b.setAttribute('aria-pressed',String(mode===k));
        b.disabled=available.length===1;
    }
    const art=Q.kind==='art',show=art&&mode==='ok';
    $('#brViews').hidden=!show;
    for(const b of $('#brViews').children)b.setAttribute('aria-pressed',String(b.dataset.view===view));
    if(!picked.size)onlyPicked=false;
    const table=show&&view==='table';
    const jobs=show&&onlyPicked?groups.ok.filter(j=>picked.has(j.id)):groups[mode]||[];
    g.classList.toggle('matrix',table);
    g.classList.toggle('art',art);
    if(brShown!==mode){brShown=mode;g.replaceChildren();g.parentElement.scrollTop=0;}
    g.dataset.mode=mode;
    const ids=new Set(jobs.map(j=>j.id));
    for(const child of [...g.children])if((child.dataset.j!==undefined&&!ids.has(+child.dataset.j))||(!table&&child.dataset.j===undefined))child.remove();
    let at=0;
    for(const j of jobs){
        const key=j.st+':'+j.id;
        let node=brNodes.get(key);
        if(!node){
            node=document.createElement(mode==='wait'?'div':'button');
            node.dataset.j=j.id;
            if(mode==='ok'){
                node.className='brPhoto';
                node.innerHTML='<span class="brPicture"></span><span class="brLabel"></span>';
                node.title=j.label;node.setAttribute('aria-label','查看大图 '+j.label);
                const pic=node.firstChild;
                if(art){
                    const box=document.createElement('div');box.className='brCell';box.dataset.j=j.id;
                    box.append(node);node=box;
                    const zoom=document.createElement('button');zoom.className='brZoom';zoom.setAttribute('aria-label','查看大图 '+j.label);zoom.innerHTML=ico('expand',18);node.append(zoom);
                    const check=document.createElement('i');check.innerHTML=ico('check',18);pic.append(check);
                }
                db.thumbUrl(j.path).then(t=>{
                    if(!t?.url)throw Error();
                    const im=new Image();im.alt='';im.loading='lazy';im.decoding='async';
                    im.onerror=()=>{pic.textContent='缩略图不可用';};im.src=t.url;pic.append(im);
                }).catch(()=>{pic.textContent='缩略图不可用';});
            }else{
                node.className='brRow';
                node.innerHTML='<span class="brIndex"></span><span class="brLabel"></span>';
                node.firstChild.textContent=String(j.id+1).padStart(2,'0');
                if(mode==='err'){
                    const reason=document.createElement('small');reason.textContent=j.err||'生成失败';node.append(reason);
                    const retry=document.createElement('span');retry.innerHTML=ico('refresh',16)+'重试';node.append(retry);
                }
            }
            node.querySelector('.brLabel').textContent=j.label;
            brNodes.set(key,node);
        }
        if(show){
            const btn=node.firstChild;
            btn.setAttribute('aria-pressed',String(picked.has(j.id)));
            btn.setAttribute('aria-label','选择 '+j.label);
            node.classList.toggle('saved',!!isExample(j));
        }
        if(!table&&g.children[at]!==node)g.insertBefore(node,g.children[at]||null);
        at++;
    }
    if(table)matrix(jobs,g);else g.classList.remove('wide','single','allSaved');
    for(const key of brNodes.keys()){
        const [st,id]=key.split(':');
        if(Q.jobs[+id]?.st!==st)brNodes.delete(key);
    }
    $('#brEmpty').hidden=!!mode||!finished;
    $('#brEmpty').textContent='没有生成图片';
    const main=$('#brMain'),retry=$('#brRetry');
    const unsaved=show?[...picked].filter(id=>!isExample(Q.jobs[id])).length:0;
    main.hidden=art?!unsaved:!ok.length||(Q.opts?.album&&!finished);
    $('#brFilter').hidden=$('#brClear').hidden=!show||!picked.size;
    $('#brFilter').textContent=onlyPicked?'显示全部':'只看已选 '+picked.size;
    $('#brFilter').setAttribute('aria-pressed',String(onlyPicked));
    retry.hidden=mode!=='err'||err.length<2;
    main.innerHTML=Q.kind==='art'?'存为例图 '+unsaved:ico('download',20)+(savingAlbum?'正在保存':albumErrors()?'重存失败的图片':'全部存进相册');
    main.disabled=savingAlbum||main.hidden;
    main.parentElement.hidden=main.hidden&&retry.hidden&&$('#brFilter').hidden;
    $('#brAlbum').textContent=albumSummary().trim();
    $('#brAlbum').hidden=!albumErrors();
}


// ═════ 批量出图（生图页点「1 张」）：同一句 / 每张换（构图 姿势 动作 表情 背景 光线 衣服 词卡） / 一行一张 ═════
let bg = { mode: 'same', src: 'combo', n: 1, how: 'norep', perChar: false, seedMode: 'rand', album: false, gap: 3 }, plan = [];
function makeScenePlan() {
    const L = sceneF?.list || [];
    if (!L.length) return [];
    const mk = p => [{ sl: { c: { k: 'scene', n: '固定提示词', ic: 'book' }, who: null }, it: [p.n || p.t.slice(0, 10), p.t], scene: p }];
    if (bg.how === 'all') return L.slice(0, 100).map(mk);
    if (bg.how === 'rand') return Array.from({ length: bg.n }, () => mk(L[Math.floor(Math.random() * L.length)]));
    let d = []; return Array.from({ length: bg.n }, () => { if (!d.length) d = shuffle(L); return mk(d.pop()); });
}
let sceneF = null;
function makePlan() {
    if (bg.src === 'scene') return makeScenePlan();
    const on = onCats();
    const cs = A().cast.map(k => D().characters?.[k]).filter(Boolean);
    const per = bg.perChar && cs.length > 1;
    // 要抽的格子：每一类一格；分角色换时，姿势 动作 表情 衣服 每个角色各一格
    const slots = []; for (const c of on) { if (per && CHAR_CATS.includes(c.k)) for (const ch of cs) slots.push({ c, who: ch }); else slots.push({ c, who: null }); }
    if (!slots.length) return [];
    if (bg.how === 'all') {
        // 全部组合：一格一格往下展开，对不上的组合直接去掉，最多 100 张
        let rows = [[]];
        for (const sl of slots) {
            const next = [];
            for (const r of rows) {
                const fitsAll = shuffle(sl.c.items).filter(it => rollSet([...r.map(x => ({ c: { ...x.sl.c, items: x.it ? [x.it] : [] }, who: x.sl.who })), { ...sl, c: { ...sl.c, items: [it] } }], (s2, ok2) => ok2[0]).at(-1).it);
                if (!fitsAll.length) next.push([...r, { sl, it: null, why: sl.c.k === 'face' ? '看不到脸' : '' }]);
                for (const it of fitsAll) { next.push([...r, { sl, it }]); if (next.length >= 100) break; }
                if (next.length >= 100) break;
            }
            rows = next.slice(0, 100);
        }
        return rows;
    }
    const draw = bg.how === 'rand' ? randDraw : deckDraw();
    return Array.from({ length: bg.n }, () => rollSet(slots, draw));
}
const rowLabel = r => r.filter(x => x.it).map(({ sl, it }) => (sl.who ? sl.who.name + ' ' : '') + it[0]).join(' ');
export async function openBatchGen() { bg = { ...bg, ...(A().bgOpts || {}) }; if (bg.mode === 'wild') bg.mode = 'mix'; sceneF = (await import('./gen2.js')).sceneFilter(); plan = []; drawBg(); openSheet('batchGen'); }
function drawBg() {
    $$('#bgMode button').forEach(b => b.classList.toggle('on', b.dataset.v === bg.mode));
    const mix = bg.mode === 'mix'; $('#bgMix').hidden = !mix; $('#bgPrevBox').hidden = !mix;
    const lines = G().pos.split('\n').map(s => s.trim()).filter(Boolean).length;
    if (mix) {
        $$('#bgSrc button').forEach(b => b.classList.toggle('on', b.dataset.v === bg.src));
        const cs = A().cast.length;
        if (bg.src === 'scene') {
            $('#bgCatsT').textContent = '从哪些固定提示词里换';
            const f = sceneF; const chips = [f.tab, ...(f.count?[f.count+' 人']:[]), ...f.tags.map(t => '#' + t), ...(f.q ? ['搜「' + f.q + '」'] : [])];
            $('#bgCats').innerHTML = `<div class="srow static" style="flex-wrap:wrap;padding:8px 16px;gap:8px">${chips.map(c => `<span class="cchip">${esc(c)}</span>`).join('')}<span class="sub sm">共 ${f.list.length} 条</span></div>` + row({ ic: 'tag', t: '改从哪些里换', v: '到固定提示词里选标签', attrs: ' data-o="goScene"' });
        } else {
            $('#bgCatsT').textContent = '每张换什么';
            const on = onCats();
            $('#bgCats').innerHTML = `<div class="srow static" style="flex-wrap:wrap;padding:8px 16px;gap:8px">${on.length ? on.map(c => `<span class="cchip">${ico(c.ic, 16)}${esc(c.n)}</span>`).join('') : '<span class="sub">还没点亮要换的</span>'}</div>` + row({ ic: 'edit', t: '改换哪几样', v: '随机搭配', attrs: ' data-o="goCombo"' })
                + (cs > 1 ? row({ ic: 'user', t: '每个角色分开换', v: '姿势 动作 表情 衣服', go: false, tail: boxEl(bg.perChar), attrs: ' data-o="perChar"' }) : '');
        }
        $$('#bgHow button').forEach(b => b.classList.toggle('on', b.dataset.v === bg.how));
    }
    const all = mix && bg.how === 'all';
    $('#bgCount').hidden = all || bg.mode === 'lines';
    if (mix) {
        if (!plan.length || (!all && plan.length !== bg.n)) plan = makePlan();
        const total = plan.length;
        $('#bgPrevT').textContent = all ? `${bg.src === 'scene' ? '每条出一张' : '全部组合'} ${total} 张${total >= 100 ? '　最多出 100 张' : ''}` : '先看看会出什么';
        $('#bgHow [data-v=all]').textContent = bg.src === 'scene' ? '每条一张' : '全部组合';
        $('#bgReroll').hidden = all;
        $('#bgPrev').innerHTML = plan.length ? plan.slice(0, 4).map((r, i) => `<div class="pvr"><span class="pvn">${i + 1}</span>${r.map(({ sl, it, why }) => `<span class="pvc"${it ? '' : ' style="color:var(--hint);text-decoration:line-through"'}>${sl.who ? `<b>${esc(sl.who.name)}</b>` : ''}${esc(it ? it[0] : why || '')}</span>`).join('')}</div>`).join('') + (plan.length > 4 ? `<div class="pvmore">还有 ${plan.length - 4} 张</div>` : '') : '<div class="pvmore">上面至少点亮一类</div>';
    }
    $('#bgN').textContent = bg.n; $$('#bgQuick button').forEach(b => b.classList.toggle('on', +b.textContent === bg.n));
    $('#bgOpts').innerHTML = [
        bg.mode!=='lines'&&(hasWild(G().pos)||hasWild(A().scene?.on?A().scene.t:''))?row({ic:'braces',t:'随机词库每张重抽',go:false,tail:boxEl(bg.rerollWild),attrs:' data-o="rerollWild"'}):'',
        bg.mode === 'lines' ? row({ ic: 'list', t: '正面有几行', v: lines + ' 行', go: false }) : '',
        row({ ic: 'seed', t: '种子', v: bg.seedMode === 'inc' ? '固定后每张加 1' : '每张随机', attrs: ' data-o="seed"' }),
        row({ ic: 'download', t: '出完存进相册', go: false, tail: boxEl(bg.album), attrs: ' data-o="album"' }),
        row({ ic: 'clock', t: '每张间隔', v: bg.gap + ' 秒', attrs: ' data-o="gap"' }),
    ].join('');
    const n = bg.mode === 'lines' ? lines : mix ? plan.length : bg.n;
    $('#bgGo').innerHTML = ico('play', 20) + (n <= 1 && bg.mode === 'same' ? '生成 1 张' : `开始出 ${n} 张`);
    $('#bgGo').disabled = !n;
    $('#cntN').textContent = Math.max(1, n || 1);
}
function startBg() {
    A().bgOpts = { mode: bg.mode, rerollWild:!!bg.rerollWild, src: bg.src, n: bg.n, how: bg.how, perChar: bg.perChar, seedMode: bg.seedMode, album: bg.album, gap: bg.gap }; save();
    const snap = snapshot();
    if (bg.mode === 'same' && bg.n <= 1) { closeSheet(); generate(); return; }
    if(!bg.rerollWild&&bg.mode!=='lines'){
        snap.pos=expandWild(snap.pos);
        if(snap.scene)snap.scene.t=expandWild(snap.scene.t);
    }
    let jobs;
    if (bg.mode === 'lines') { const L = snap.pos.split('\n').map(s => s.trim()).filter(Boolean); if (!L.length) { toast('正面是空的'); return; } jobs = L.map(l => ({ label: l.slice(0, 12), posText: l })); }
    else if (bg.mode === 'same') { const fixedPos = snap.pos; jobs = Array.from({ length: bg.n }, (_, i) => ({ label: '第 ' + (i + 1) + ' 张', posText: fixedPos })); }
    else {
        if (!plan.length) { toast(bg.src === 'scene' ? '选的标签下没有固定提示词' : '先点亮要换的那几类'); return; }
        const base = snap.pos.trim().replace(/[,，]\s*$/, '');
        jobs = plan.map(r => {
            const glob = r.filter(x => !x.sl.who && x.it).map(x => x.it[1]);
            const charExtra = {}; for (const x of r) if (x.sl.who && x.it) charExtra[x.sl.who.key] = [charExtra[x.sl.who.key], x.it[1]].filter(Boolean).join(', ');
            if (r[0]?.scene) return { label: r[0].scene.n || '固定提示词', posText: base, scene: { t: r[0].scene.t, neg: r[0].scene.neg || '', n: r[0].scene.n || '' } };
            return { label: rowLabel(r), posText: [base, ...glob].filter(Boolean).join(', '), charExtra };
        });
    }
    closeSheet(); plan = [];
    startQueue('gen', '批量出图', jobs, { seedMode: bg.seedMode, album: bg.album, gap: bg.gap }, snap);
}
// 挑词页
let ppKey = null, ppTab = '';
function drawPool() {
    const p = poolByKey(ppKey), c = pcfg(ppKey), off = new Set(c.off);
    $('#ppTitle').textContent = p.n;
    const groups = [...Object.keys(p.g), '我加的'];
    if (!groups.includes(ppTab)) ppTab = groups[0];
    $('#ppTabs').innerHTML = groups.map(g => `<button data-g="${esc(g)}"${g === ppTab ? ' class="on"' : ''}>${esc(g)}</button>`).join('');
    const list = ppTab === '我加的' ? c.mine : p.g[ppTab];
    $('#ppList').innerHTML = list.length ? list.map(([zh, en], i) => `<button class="pitem${off.has(en) ? '' : ' on'}" data-en="${esc(en)}" data-i="${i}"><b>${esc(zh)}</b><span>${esc(en)}</span></button>`).join('') : '<p class="ctr sub" style="grid-column:1/-1">点右上角「加一个」</p>';
    const n = poolItems(ppKey).length; $('#ppDone').innerHTML = ico('check', 20) + `用这 ${n} 个`;
    const allOn = list.length && list.every(([, en]) => !off.has(en)); $('#ppAll').innerHTML = ico(allOn ? 'x' : 'check', 16) + (allOn ? '全不选' : '全选');
}
// ═════ 批量出例图 ═════
let ba = null;
function storeBatchPrefs(){
    const {refs,imported,includeBlocked,...prefs}=ba;
    A().baOpts=structuredClone({...prefs,mode:imported?'sel':ba.mode});save();
}
function baDefaults() { const d = D(); return { mode: 'sel', refs: [], rndN: 6, tpl: { type: 'tpl', key: d.templates.bust ? 'bust' : Object.keys(d.templates)[0] }, char: '', size: '竖', weight: 1, per: 1, sameSeed: true, skipHave: true, attach: true, onlyNoImg: true, tags: [], range: '3-5', negExtra: '', ...(A().baOpts || {}) }; }
export function openBatchArt(refs) { ba = baDefaults(); ba.includeBlocked=false; ba.refs = refs?.length ? refs : (ba.refs || []).filter(r => M.resolveTicket(D(), r)); if(refs?.length)ba.tags=[]; if (refs?.length) ba.mode = refs.every(r => r.type === 'artist') ? 'one' : 'sel'; push('batchArt'); }

function tagChips() {
    const d = D(), cols = Object.values(d.collections || {});
    if (!cols.length) return '<p class="ctr sub" style="font-size:14px">还没有画师标签：在画师库长按画师多选，点「⋯」→「加到标签」</p>';
    const cnt=id=>M.tagPool(d,[id]).length;
    return `<div class="tagrow mx16" style="flex-wrap:wrap"><button data-tagc=""${ba.tags.length ? '' : ' class="on"'}>全部画师</button>${cols.map(c => `<button data-tagc="${esc(c.id)}"${ba.tags.includes(c.id) ? ' class="on"' : ''}>#${esc(c.name)} ${cnt(c.id)}</button>`).join('')}</div>`;
}
function initArtistImport(){
    const input=$('#artistText'),file=$('#artistFile'),apply=$('#artistApply');
    let rows=[],draft='',omitted=new Set();
    function preview(){
        draft=input.value;
        const tags=new Map(),d=D();
        let repeats=0,existing=0,eligible=0;
        const known=new Map(Object.values(d.artists).map(a=>[M.artistKey(a.tag),a]));
        for(const {tag} of draft.split(/[，,、;；\n\r]+/).flatMap(x=>M.parseArtistList(x))){
            const key=M.artistKey(tag);
            if(!key || M.fakeArtistName(tag))continue;
            if(tags.has(key)){repeats++;continue;}
            tags.set(key,tag);
        }
        rows=[];
        $('#artistPreview').innerHTML=[...tags].map(([key,tag],i)=>{
            const a=known.get(key);
            const reason=!ba.includeBlocked&&artistSkip(tag,'batch')?'已拉黑':ba.skipHave&&a?.images?.length?'有例图，跳过':'';
            const yes=!omitted.has(key)&&!reason;
            if(yes){rows.push(tag);if(a)existing++;eligible++;}
            return `<label><input type="checkbox" data-key="${esc(key)}" ${yes?'checked':''} ${reason?'disabled':''}><span>${esc(tag)}</span><small>${reason||(a?'已在库中':'新增')}</small></label>`;
        }).join('');
        $('#artistStats').textContent=`去重 ${repeats} 项，已选 ${rows.length} 位，新增 ${rows.length-existing} 位，预计 ${eligible*ba.per*columnCount()} 张`;
        apply.disabled=!rows.length;
        apply.textContent='导入画师库并选用 '+rows.length+' 位';
    }
    $('#importArtists').onclick=()=>{push('artistImport');input.value=draft;preview();};
    input.oninput=()=>{omitted.clear();preview();};
    $('#artistPreview').onchange=e=>{
        const key=e.target.dataset.key;
        if(e.target.checked)omitted.delete(key);else omitted.add(key);
        preview();
    };
    file.onchange=async()=>{
        const f=file.files[0];file.value='';if(!f)return;
        try{
            let text=await f.text();
            if(/\.json$/i.test(f.name)){
                const data=JSON.parse(text),list=Array.isArray(data)?data:Object.values(data.artists||{});
                text=list.map(x=>typeof x==='string'?x:x?.tag||x?.name).filter(Boolean).join('\n');
                if(!text)throw Error();
            }else if(/\.csv$/i.test(f.name)){
                const lines=text.trim().split(/\r?\n/);
                const idx=lines[0].split(',').findIndex(x=>/^(artist|tag|name|画师|画师名)$/i.test(x.replaceAll('"','').trim()));
                if(idx>=0)text=lines.slice(1).map(l=>l.split(',')[idx]).join('\n');
                text=text.replaceAll('"','');
            }
            input.value=[input.value,text].filter(Boolean).join('\n');preview();
        }catch{toast('无法读取画师名单，请检查文件格式');}
    };
    apply.onclick=async()=>{
        if(!rows.length||apply.disabled)return;
        apply.disabled=true;
        const d=D(),refs=rows.map(tag=>({type:'artist',id:M.ensureArtist(d,tag).id}));
        if(await save({flush:true})===false){apply.disabled=false;return toast('未存入画师库，请重试');}
        ba.mode='one';ba.tags=[];ba.imported=true;ba.refs=refs;
        draft='';omitted.clear();back();drawBa();renderLib();$('#baBody').scrollTop=0;
    };
}
function baList() {
    const d = D();
    if (ba.mode === 'sel') return ba.refs.filter(r => M.resolveTicket(d, r) && (ba.includeBlocked||!skipIn(r,'batch')) && !(ba.skipHave && M.resolveTicket(d, r).item.images.length));
    if (ba.mode === 'one') { const base = ba.imported ? ba.refs : ba.refs.length && ba.refs.every(r => r.type === 'artist') ? ba.refs : Object.values(d.artists).map(a => ({ type: 'artist', id: a.id })); const allowed=new Set(M.tagPool(d,ba.tags));return base.filter(r => { const a = d.artists[r.id]; return a && allowed.has(a) && (ba.includeBlocked||!artistSkip(a.tag,'batch')) && !(ba.skipHave && a.images.length); }); }
    return Array.from({ length: ba.rndN }, () => null);
}
function tplName(t) { const d = D(); if(t?.type==='none')return '未设置'; if (t?.type === 'own') return t.text.slice(0, 16); if (t?.type === 'scene') return t.n || t.text.slice(0, 12); if (t?.type === 'srand') return '按标签随机 ' + t.label; if (t?.type === 'fixed') return '固定提示词 ' + (A().fixed.find(f => f.id === t.id)?.n || ''); const x = d.templates[t?.key]; return x?.name || ({ head: '头像', bust: '胸像', full: '立绘' }[t?.key]) || t?.key || '默认'; }
function drawBa() {
    const d=D();
    ba.tags=(ba.tags||[]).filter(k=>d.collections[k]);
    if(ba.tpl?.type==='tpl'){
        const k=ba.tpl.key,t=d.templates[k];
        const id=A().templateLinks?.[JSON.stringify([k,String(t?.positive||'').trim(),String(t?.negative||'').trim()])];
        if(id)ba.tpl={type:'fixed',id};
        else if(!t)ba.tpl={type:'none'};
    }
    if(ba.tpl?.type==='fixed'&&!A().fixed.some(f=>f.id===ba.tpl.id))ba.tpl={type:'none'};
    ba.chars=(ba.chars||[ba.char]).filter(k=>d.characters?.[k]);
    ba.char=ba.chars[0]||'';
    ba.extra=(ba.extra||[]).filter(id=>A().fixed.some(x=>x.id===id)&&id!==ba.tpl.id);
    const L=baList(),n=L.length*ba.per*columnCount();storeBatchPrefs();
    $$('#baMode button').forEach(b => b.classList.toggle('on', b.dataset.v === ba.mode));
    let top = '';
    if (ba.mode === 'sel') {
        top = `<div class="sec"><h2>选了 ${ba.refs.length} 串</h2><button class="act" id="baPick">${ico('plus', 16)}选择画师串</button></div>` + (ba.refs.length ? `<div class="pks">${ba.refs.map((r, i) => M.resolveTicket(d, r) ? `<button class="pk" data-rm="${i}"><i data-cv="${esc(M.ticketCover(d, r)?.path || '')}"></i><span>${esc(M.ticketName(d, r))}</span>${ico('x', 16)}</button>` : '').join('')}</div>` : '<p class="ctr sub">选择要生成例图的画师串</p>');
    } else if (ba.mode === 'one') {
        const all = ba.imported || ba.refs.length && ba.refs.every(r => r.type === 'artist');
        top = all ? `<div class="sec"><h2>选了 ${ba.refs.length} 位画师</h2></div>` : `<div class="sec"><h2>从哪些画师里出</h2></div>${tagChips()}`;
        if(all)top+='<div class="artistList">'+ba.refs.map((r,i)=>`<button data-rm="${i}">${esc(d.artists[r.id]?.tag||'已移除')}${ico('x',16)}</button>`).join('')+'</div>';
        top+=`<p class="ctr sub">本次 ${L.length} 位</p>`;
    } else {
        const pool = M.tagPool(d,ba.tags).filter(a=>(ba.includeBlocked||!artistSkip(a.tag,'batch')));
        top = `<div class="sec"><h2>从哪些画师里抽</h2></div>${tagChips()}<p class="ctr sub">能抽的画师 ${pool.length} 位</p>
          <div class="sec"><h2>每串几位</h2></div><div class="seg2 mx16" id="baRange">${['2-4', '3-5', '3-7', '5-8'].map(r => `<button data-rg="${r}"${ba.range === r ? ' class="on"' : ''}>${r.replace('-', ' 到 ')} 位</button>`).join('')}</div>
          <div class="list mt12"><div class="srow static">${ico('dice', 22)}<span class="t">组几串</span><span class="stp"><button data-st="-1" aria-label="减">${ico('neg', 18)}</button><b>${ba.rndN}</b><button data-st="1" aria-label="加">${ico('plus', 18)}</button></span></div></div>`;
    }
    const wseg = `<input class="batchNum" aria-label="权重" type="number" inputmode="decimal" id="baWeight" step="any" min="0.01" max="100" value="${Number(ba.weight)}">`;
    const stat = (ic, t, tail, attrs = '') => `<div class="srow static"${attrs}>${ico(ic, 22)}<span class="t">${t}</span>${tail}</div>`;
    const chName=ba.chars.map(k=>d.characters[k].name).join('、')||'不要';
    $('#baBody').innerHTML = top + `
      <div class="sec"><h2>画什么</h2></div><div class="list">
        ${row({ ic: 'book', t: '固定正面', v: esc(tplName(ba.tpl)), attrs: ' data-ba="tpl"' })}
        <div class="srow static">${ico('neg', 22)}<span class="t" style="flex:0 0 auto">固定负面</span><input class="line" id="baNeg" style="flex:1;height:36px;text-align:left;background:var(--bg);box-shadow:none" value="${esc(ba.negExtra || '')}" placeholder="每串都带上"></div>
        ${A().fixed.some(x=>x.id!==ba.tpl.id)?row({ic:'compare',t:'追加对照模板',v:ba.extra.length?ba.extra.length+' 套':'不追加',attrs:' data-ba="extra"'}):''}
        ${row({ ic: 'user', t: '角色', v: esc(chName), attrs: ' data-ba="char"' })}
        ${row({ ic: 'shape', t: '尺寸', v: sizeName(ba.size), attrs: ' data-ba="size"' })}
      </div>
      <div class="sec"><h2>怎么出</h2></div><div class="list">
        ${row({ic:'ban',t:ba.mode==='sel'?'本次包含黑名单画师串':'本次包含黑名单画师',go:false,tail:boxEl(!!ba.includeBlocked),attrs:' data-tg="includeBlocked"'})}
        ${stat('gauge', '权重', wseg)}
        ${stat('img',columnCount()>1?'每格张数':ba.mode==='one'?'每位张数':'每串张数',`<input class="batchNum" aria-label="每串张数" type="number" inputmode="numeric" id="baNumber" min="1" max="100" step="1" value="${Number(ba.per)}">`)}
        ${row({ ic: 'seed', t: '同一个种子', go: false, tail: boxEl(ba.sameSeed), attrs: ' data-tg="sameSeed"' })}
        ${ba.mode === 'rnd' ? '' : row({ ic: 'check', t: '已有例图的跳过', go: false, tail: boxEl(ba.skipHave), attrs: ' data-tg="skipHave"' })}
        ${row({ ic: 'book', t: ba.mode === 'rnd' ? '出完收进画师库并挂例图' : '出完自动挂例图', go: false, tail: boxEl(ba.attach), attrs: ' data-tg="attach"' })}
      </div>`;
    paintThumbs($('#baBody'));
    $('#baGo').innerHTML = ico('play', 20) + `开始出 ${n} 张<span class="gonote">${G().free && n ? '不花 Anlas' : n ? '会花 Anlas' : ''}</span>`;
    $('#baGo').disabled = !n;
}
function multiPick(title, items, sel) {
    return new Promise(resolve => {
        $('#pickT').textContent = title;
        const draw = () => { $('#pickList').innerHTML = items.map((it, i) => `<button class="pick${sel.has(it.v) ? ' on' : ''}" data-i="${i}"><i class="th" data-cv="${esc(it.cover || '')}"></i><span>${esc(it.t)}</span><span class="box${sel.has(it.v) ? ' on' : ''}"></span></button>`).join('') + `<div style="position:sticky;bottom:0;padding:12px 0 0;background:var(--card)"><button class="prim" id="mpDone">${ico('check', 20)}选好了 ${sel.size}</button></div>`; paintThumbs($('#pickList')); };
        draw();
        const sh = $('#sh-pick'); let fin = false;
        const end = () => { if (fin) return; fin = true; sh.removeEventListener('closed', end); resolve(sel); };
        $('#pickList').onclick = e => { if (e.target.closest('#mpDone')) { closeSheet(); return; } const b = e.target.closest('[data-i]'); if (!b) return; const v = items[+b.dataset.i].v; sel.has(v) ? sel.delete(v) : sel.add(v); b.classList.toggle('on', sel.has(v)); b.querySelector('.box').classList.toggle('on', sel.has(v)); $('#mpDone').lastChild.textContent = '选好了 ' + sel.size; };
        openSheet('pick'); sh.addEventListener('closed', end);
    });
}
function columnCount(){return Math.max(1,ba.chars?.length||0)*(1+(ba.extra?.length||0));}
function startBa() {
    const d = D(), L = baList(); storeBatchPrefs();
    const jobs = [];
    const pool = () => M.tagPool(d,ba.tags).filter(a=>(ba.includeBlocked||!artistSkip(a.tag,'batch')));
    const [lo, hi] = (ba.range || '3-5').split('-').map(Number);
    for (const r of L) {
        let shared;
        for (let k = 0; k < ba.per; k++) {
            if(shared){jobs.push({...shared});continue;}
            if (r) { jobs.push({ label: M.ticketName(d, r) + (ba.per > 1 ? ' ' + (k + 1) : ''), ref: r }); continue; }
            const P = pool(); if (P.length < 2) { toast('画师太少了，先导入或新建几位'); return; }
            const pk = [...P].sort(() => Math.random() - .5).slice(0, Math.min(P.length, lo + Math.floor(Math.random() * (hi - lo + 1)))).map(a => a.tag);
            jobs.push(shared={ label: '随机 ' + pk.slice(0, 2).map(t => t.replace(/^artist:/, '')).join(' + '), text: pk.join(', ') });
        }
    }
    const chars=ba.chars.length?ba.chars:[''];
    const templates=[ba.tpl,...ba.extra.map(id=>({type:'fixed',id}))];
    const columns=[];
    const scenePool=ba.tpl.type==='srand'?ba.tpl.list.filter(x=>fitsCast(x,ba.char?1:0)):[];
    if(ba.tpl.type==='srand'&&!scenePool.length)return toast('没有符合出场人数的固定词，请换一组标签');
    let deck=[];
    for(const char of chars)for(const tpl of templates)for(let k=0;k<ba.per;k++){
        if(tpl.type==='srand'&&!deck.length)deck=shuffle(scenePool);
        const scene=tpl.type==='srand'?deck.pop():undefined;
        const fixed=tpl.type==='fixed'?A().fixed.find(x=>x.id===tpl.id):null;
        const resolved=fixed?{type:'scene',n:fixed.n,text:fixed.t,neg:fixed.neg}:tpl;
        const charName=d.characters?.[char]?.name||'';
        const tplNameText=tpl.type==='none'?'':tplName(tpl).replace(/^固定提示词 /,'');
        columns.push({char,charName,tpl:tpl.type==='srand'?{type:'srand'}:resolved,tplName:tplNameText,scene,rep:ba.per>1?k+1:0});
    }
    const batch=[];
    for(let i=0;i<jobs.length;i+=ba.per){
        const base=jobs[i],rowName=base.ref?M.ticketName(d,base.ref):base.label;
        for(const col of columns)batch.push({...base,...col,rowId:i,rowName,label:[rowName,col.charName,col.scene?.n||col.tplName,col.rep||''].filter(Boolean).join('  ')});
    }
    startQueue('art', '批量出例图', batch, { includeBlocked:!!ba.includeBlocked,negExtra: ba.negExtra, tpl: ba.tpl, char: ba.char, looks:Object.fromEntries(chars.filter(k=>A().nextLooks?.[k]).map(k=>[k,structuredClone(A().nextLooks[k])])), size: ba.size, weight: ba.weight, sameSeed: ba.sameSeed, attach: ba.attach, gap: 2 });
}

async function compareBatch(styles){
    const d=D(),snap=snapshot(),options=[];
    if(styles){
        for(const [type,items] of [['group',d.groups],['artist',d.artists]]){
            for(const id of Object.keys(items)){
                const active={type,id};
                options.push({label:M.ticketName(d,active),override:{active,artistText:M.ticketString(d,active),artistNeg:M.ticketNeg(d,active)}});
            }
        }
    }else{
        if(!snap.cast.length)return toast('先在生图页选择一个角色');
        const actors=snap.cast.map(k=>A().projectCast?.[k]||d.characters[k]).filter(Boolean);
        const k=actors.length===1?actors[0].key:await pick('给谁试穿',actors.map(c=>({v:c.key,t:c.name})));
        if(!k)return;
        const c=actors.find(x=>x.key===k);
        for(const o of new Map([...(c.outfits||[]),...Object.values(d.outfits||{})].map(x=>[x.id,x])).values()){
            if(isAccessory(o)||!o.tags?.length)continue;
            options.push({label:o.name,override:{looks:{...snap.looks,[k]:{...snap.looks[k],outfitId:o.id,outfitMode:'fixed'}}}});
        }
    }
    if(!options.length)return toast(styles?'画师库为空':'衣柜里没有带标签的服装');
    const title=styles?'画师对比':'批量试穿';
    $('#panelTitle').textContent=title+' 同一种子';
    const fields=$('#panelFields'),done=$('#panelDone');
    fields.innerHTML='<input id="cmpFind" class="line" placeholder="搜索">'+options.map((o,i)=>'<label class="checkC"><input type="checkbox" value="'+i+'">'+esc(o.label)+'</label>').join('');
    const selected=()=>Array.from(fields.querySelectorAll('input:checked'),el=>options[+el.value]);
    const update=()=>done.textContent='生成 '+selected().length+' 张';
    fields.onchange=update;update();
    $('#cmpFind').oninput=e=>fields.querySelectorAll('label').forEach(el=>el.hidden=!el.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase()));
    done.onclick=async()=>{
        const jobs=selected();
        if(!jobs.length||jobs.length>100)return toast('请选择 1 到 100 项');
        const posText=expandWild(snap.pos);
        for(const j of jobs)j.posText=posText;
        closeSheet();
        if(!snap.free&&!await ask({title:'生成 '+jobs.length+' 张？',desc:'可能消耗 Anlas',ok:'生成'}))return;
        startQueue('gen',title,jobs,{seedMode:'same',gap:2},snap);
    };
    openSheet('panel');fields.scrollTop=0;
    $('#sh-panel').addEventListener('closed',()=>{fields.onchange=null;done.textContent='保存';},{once:true});
}
export async function initQueue() {
    $('#tryStyles').onclick=()=>compareBatch(true);
    $('#tryClothes').onclick=()=>compareBatch(false);
    try { Q = await db.kvGet('queue'); } catch { Q = null; }
    if (Q?.jobs) { initRounds(); for (const j of Q.jobs) if (j.st === 'run') j.st = 'wait'; } else Q = null;
    draw();
    $('#qStrip').onclick = () => push('batchRun');
    onPage['batchRun:back']=draw;
    onPage.batchRun=()=>{
        if(Q)return draw();
        for(const id of ['brState','brTabs','brViews','brPause','brStop'])$('#'+id).hidden=true;
        $('#brMain').parentElement.hidden=true;
        $('#brGrid').replaceChildren();$('#brTitle').textContent='批量';
        $('#brEmpty').hidden=false;$('#brEmpty').textContent='暂无批量任务';
    };
    $('#brRound').onchange=e=>{roundFilter=+e.target.value;picked.clear();brShown=brMode='';draw();};
    $('#brRoundPause').onclick=()=>{
        const r=Q.rounds[roundFilter];r.paused=!r.paused;
        persist();draw();if(!r.paused&&!Q.paused)runQueue();
    };
    $('#brRoundStop').onclick=async()=>{
        const i=roundFilter,r=Q.rounds[i];
        if(!await ask({title:'停止第 '+(i+1)+' 批？',ok:'停止',danger:true}))return;
        r.stopped=true;r.paused=false;
        for(const j of Q.jobs)if(j.round===i){
            if(j.st==='wait')j.st='skip';
            else if(j.st==='run')ctl?.abort();
        }
        persist();draw();if(!running&&!queueBusy())finish();
    };
    $('#brAgain').onclick=async()=>{
        const i=roundFilter<0?Q.rounds.length-1:roundFilter;
        const jobs=Q.jobs.filter(j=>j.round===i).map(j=>j.p).filter(p=>!p.ref||!skipIn(p.ref,'batch')||Q.rounds[i].opts.includeBlocked);
        if(!jobs.length)return toast('这些画师均已拉黑，可在批量设置中允许本次生成');
        if(!await ask({title:'换种子再出 '+jobs.length+' 张？',desc:'沿用第 '+(i+1)+' 批的画师、角色和提示词，可能消耗点数。',ok:'追加生成'}))return;
        startQueue('art',Q.title,jobs,{...Q.rounds[i].opts,repeatRound:true});
    };
    $('#brTabs').onclick=e=>{if(e.target.dataset.mode){brMode=e.target.dataset.mode;draw();}};
    $('#brViews').onclick=e=>{if(e.target.dataset.view){view=e.target.dataset.view;brShown='';draw();}};
    $('#brClear').onclick=()=>{picked.clear();draw();};
    $('#brFilter').onclick=()=>{onlyPicked=!onlyPicked;brShown='';draw();};
    $('#brPause').onclick = () => { if (!Q) return; if (Q.paused || (!running&&!Q.rounds.some(r=>r.paused))) { Q.paused = false; persist(); draw(); runQueue(); } else { Q.paused = true; persist(); draw(); toast('出完这张就停'); } };
    $('#brStop').onclick = async () => { if (!Q) return; if (!(await ask({ title: '停止这一批？', desc: '已经出好的图都留着', ok: '停止', danger: true }))) return; Q.stopped = true; Q.paused = true; for (const j of Q.jobs) if (j.st === 'wait') j.st = 'skip'; ctl?.abort(); N.stopQueue(); if (!running) finish(); persist(); draw(); };
    $('#brRetry').onclick = () => { if (!Q) return; for (const j of Q.jobs) if (j.st === 'err'&&(roundFilter<0||j.round===roundFilter)) { j.st = 'wait'; Q.rounds[j.round].paused=Q.rounds[j.round].stopped=false;delete j.err; } Q.finished = false; Q.seen = false; Q.stopped = false; persist(); draw(); runQueue(); };
    $('#brGrid').onclick=e=>{
        const edit=e.target.closest('[data-edit]');
        if(edit)return push('artEdit',Q.jobs[+edit.dataset.edit].p.ref);
        const b=e.target.closest('[data-j]');if(!b||!Q)return;
        const j=Q.jobs[+b.dataset.j];
        if(j.st==='ok'){
            if(Q.kind!=='art'||e.target.closest('.brZoom'))return push('viewer',{path:j.path,batch:Q.kind==='art'?()=>Q.jobs.filter(x=>x.st==='ok'&&(roundFilter<0||x.round===roundFilter)&&(!onlyPicked||picked.has(x.id))).map(x=>({path:x.path,ref:exampleRef(x),label:x.p.rowName||x.label})):null});
            picked.has(j.id)?picked.delete(j.id):picked.add(j.id);draw();
        }else if(j.st==='err'){
            j.st='wait';delete j.err;Q.rounds[j.round].paused=Q.rounds[j.round].stopped=false;Q.finished=Q.seen=Q.stopped=false;persist();draw();runQueue();
        }
    };
    $('#brMain').onclick = async () => {
        if (!Q) return; const ok = Q.jobs.filter(j => j.st === 'ok'&&(roundFilter<0||roundFilter===j.round));
        if (Q.kind === 'art') { savePicked(); return; }
        if(savingAlbum || !ok.length)return;
        const targets=albumErrors()?ok.filter(j=>j.albumError):ok;
        savingAlbum=true;draw();
        let n=0;
        try {
            for(const j of targets) if(await storeBatchPhoto(j,j.path)) n++;
            persist();
            toast(n===targets.length ? '已保存 '+n+' 张' : '成功 '+n+' 张，失败 '+(targets.length-n)+' 张，可重存');
        } finally { savingAlbum=false;draw(); }
    };
    // 批量出图面板
    $('#bgMode').onclick = e => { const b = e.target.closest('button'); if (b) { bg.mode = b.dataset.v; if (bg.mode === 'mix' && bg.n < 2) bg.n = 8; plan = []; drawBg(); } };
    $('#bgMinus').onclick = () => { bg.n = Math.max(1, bg.n - 1); drawBg(); };
    $('#bgPlus').onclick = () => { bg.n = Math.min(100, bg.n + 1); drawBg(); };
    $('#bgQuick').onclick = e => { const b = e.target.closest('button'); if (b) { bg.n = +b.textContent; drawBg(); } };
    $('#bgSrc').onclick = e => { const b = e.target.closest('button'); if (b) { bg.src = b.dataset.v; plan = []; drawBg(); } };
    $('#bgHow').onclick = e => { const b = e.target.closest('button'); if (b) { bg.how = b.dataset.v; plan = []; drawBg(); } };
    $('#bgReroll').onclick = () => { plan = makePlan(); drawBg(); };
    $('#bgCats').onclick = e => {
        if (e.target.closest('[data-o=goCombo]')) { import('./gen2.js').then(m => m.openFixed('combo')); return; }
        if (e.target.closest('[data-o=goScene]')) { import('./gen2.js').then(m => m.openFixed('scene')); return; }
        const o = e.target.closest('[data-o=perChar]'); if (o) { bg.perChar = !bg.perChar; plan = []; drawBg(); return; }
        const r = e.target.closest('[data-cat]'); if (!r) return; const k = r.dataset.cat;
        if (k.startsWith('w:')) { closeSheet(); push('wildEdit', k.slice(2)); return; }
        closeSheet(); window.__poolBack = 'batch'; push('poolPick', k);
    };
    onPage.poolPick = k => { ppKey = k; ppTab = ''; drawPool(); };
    onPage['poolPick:back'] = drawPool;
    $('#ppTabs').onclick = e => { const b = e.target.closest('[data-g]'); if (b) { ppTab = b.dataset.g; drawPool(); } };
    $('#ppList').onclick = e => { const b = e.target.closest('[data-en]'); if (!b) return; const c = pcfg(ppKey), en = b.dataset.en; c.off = c.off.includes(en) ? c.off.filter(x => x !== en) : [...c.off, en]; save(); drawPool(); };
    longPress($('#ppList'), '[data-en]', async (e, b) => { if (ppTab !== '我加的') return; if (!(await ask({ title: `删掉「${b.querySelector('b').textContent}」？`, ok: '删除', danger: true }))) return; const c = pcfg(ppKey); c.mine.splice(+b.dataset.i, 1); save(); drawPool(); });
    $('#ppAll').onclick = () => { const p = poolByKey(ppKey), c = pcfg(ppKey); const list = ppTab === '我加的' ? c.mine : p.g[ppTab]; const ens = list.map(x => x[1]); const allOn = ens.every(en => !c.off.includes(en)); c.off = allOn ? [...new Set([...c.off, ...ens])] : c.off.filter(x => !ens.includes(x)); save(); drawPool(); };
    $('#ppAdd').onclick = async () => { const zh = await ask({ title: '加一个' + poolByKey(ppKey).n, ok: '下一步', input: '', placeholder: '中文名，比如 坐在秋千上' }); if (!zh) return; const en = await ask({ title: '「' + zh + '」的英文标签', ok: '加上', input: '', placeholder: 'sitting on swing' }); if (!en) return; pcfg(ppKey).mine.push([zh, en]); ppTab = '我加的'; save(); drawPool(); toast('已加上'); };
    $('#ppDone').onclick = () => { back(); if (window.__poolBack === 'fixed') { window.__poolBack = null; import('./gen2.js').then(m => m.openFixed('combo')); } else openBatchGen(); };
    $('#bgOpts').onclick = async e => {
        const b = e.target.closest('[data-o]'); if (!b) return; const k = b.dataset.o;
        if(k==='rerollWild')bg.rerollWild=!bg.rerollWild;
        if (k === 'album') bg.album = !bg.album;
        if (k === 'seed') { const v = await pick('种子', [{ v: 'rand', t: '每张随机', ic: 'dice' }, { v: 'inc', t: '固定后每张加 1', ic: 'seed' }], bg.seedMode); if (v) bg.seedMode = v; openSheet('batchGen'); }
        if (k === 'gap') { const v = await pick('每张间隔', [0, 1, 3, 5, 10].map(s => ({ v: s, t: s + ' 秒', ic: 'clock' })), bg.gap); if (v != null) bg.gap = v; openSheet('batchGen'); }
        drawBg();
    };
    $('#bgGo').onclick = startBg;
    onSheet.batchGen = drawBg;
    initArtistImport();
    // 批量出例图
    onPage.batchArt = () => { ba ||= baDefaults(); drawBa(); };
    $('#baMode').onclick = e => { const b = e.target.closest('button'); if (!b) return; ba.mode = b.dataset.v; if (ba.mode === 'sel') {ba.imported=false;ba.refs = ba.refs.filter(r => r.type === 'group');} drawBa(); };
    $('#baBody').onclick = async e => {
        const d = D();
        const rm = e.target.closest('[data-rm]'); if (rm) { if(ba.mode==='one')ba.imported=true;ba.refs.splice(+rm.dataset.rm, 1); drawBa(); return; }
        if (e.target.closest('#baPick')) { const items = Object.values(d.groups).sort((a, b) => (b.usedAt || b.createdAt || 0) - (a.usedAt || a.createdAt || 0)).map(g => ({ v: 'group:' + g.id, t: g.name, cover: M.ticketCover(d, { type: 'group', id: g.id })?.path })); const sel = new Set(ba.refs.map(r => r.type + ':' + r.id)); await multiPick('挑画师串', items, sel); ba.refs = [...sel].map(k => { const [type, id] = k.split(':'); return { type, id }; }); drawBa(); return; }
        const tc = e.target.closest('[data-tagc]'); if (tc) { const id = tc.dataset.tagc; if (!id) ba.tags = []; else ba.tags = ba.tags.includes(id) ? ba.tags.filter(x => x !== id) : [...ba.tags, id]; drawBa(); return; }
        const rg = e.target.closest('[data-rg]'); if (rg) { ba.range = rg.dataset.rg; drawBa(); return; }
        const st = e.target.closest('[data-st]'); if (st) { ba.rndN = Math.max(1, Math.min(50, ba.rndN + +st.dataset.st)); drawBa(); return; }
        const per = e.target.closest('[data-per]'); if (per) { ba.per = Math.max(1, Math.min(4, ba.per + +per.dataset.per)); drawBa(); return; }
        const w = e.target.closest('[data-w]'); if (w) { ba.weight = +w.dataset.w; drawBa(); return; }
        const tg = e.target.closest('[data-tg]'); if (tg) { ba[tg.dataset.tg] = !ba[tg.dataset.tg]; drawBa(); return; }
        const b = e.target.closest('[data-ba]'); if (!b) return;
        if (b.dataset.ba === 'tpl') { const items = [...Object.entries(d.templates).filter(([k,t])=>!Object.hasOwn(A().templateLinks||{},JSON.stringify([k,String(t.positive||'').trim(),String(t.negative||'').trim()]))).map(([k, t]) => ({ v: 'tpl:' + k, t: t.name || ({ head: '头像', bust: '胸像', full: '立绘' }[k]) || k, ic: 'book' })), ...A().fixed.map(f => ({ v: 'fixed:' + f.id, t: '固定提示词 ' + f.n, ic: 'book' }))]; const sf = (await import('./gen2.js')).sceneFilter(0); const cur = A().scene;
            items.unshift({ v: 'srand:', t: `按固定提示词的标签随机换（${[sf.tab, ...sf.tags].join(' ')}，${sf.list.length} 条）`, ic: 'dice' });
            if (cur?.t) items.unshift({ v: 'scur:', t: '用现在这段固定提示词' + (cur.n ? '「' + cur.n + '」' : ''), ic: 'book' });
            items.unshift({v:'none:',t:'不加固定正面',ic:'x'});items.push({ v: 'own:', t: '自己写一段', ic: 'edit' }); const v = await pick('固定正面', items, ba.tpl.type + ':' + (ba.tpl.key || ba.tpl.id || ''));
            if(v==='none:')ba.tpl={type:'none'};else if (v === 'scur:') ba.tpl = { type: 'scene', n: cur.n || '', text: cur.t, neg: cur.neg || '' };
            else if (v === 'srand:') { if (!sf.list.length) { toast('固定提示词库里选的标签下没有内容'); } else ba.tpl = { type: 'srand', label: [sf.tab, ...sf.tags].join(' '), list: sf.list.map(p => ({ n: p.n, t: p.t, tags:p.tags,castHints:p.castHints, neg: p.neg || '' })) }; }
            else if (v === 'own:') { const t = await ask({ title: '固定正面', ok: '用这段', input: ba.tpl.type === 'own' ? ba.tpl.text : '', placeholder: '1boy, upper body, simple background' }); if (t) ba.tpl = { type: 'own', text: t }; } else if (v) { const [type, k] = v.split(/:(.*)/); ba.tpl = type === 'tpl' ? { type, key: k } : { type, id: k }; } }
        if(b.dataset.ba==='char'||b.dataset.ba==='extra'){
            const chars=b.dataset.ba==='char',key=chars?'chars':'extra';
            const opts=chars?Object.values(d.characters||{}).map(c=>({v:c.key,t:c.name})):A().fixed.filter(x=>x.id!==ba.tpl.id).map(x=>({v:x.id,t:x.n||x.t.slice(0,24)}));
            if(!opts.length)return toast('还没有可选角色');
            const sel=new Set(ba[key]);await multiPick(chars?'每个角色单独一列':'追加对照模板',opts,sel);
            ba[key]=[...sel];drawBa();return;
        }
        if (b.dataset.ba === 'size') { const v = await pick('尺寸 都不花 Anlas', SIZE_LIST.map(x => ({ v: x.k, t: sizeName(x.k) + '　' + x.w + '×' + x.h, ic: 'shape' })), ({ '竖': '832x1216', '横': '1216x832', '方': '1024x1024' })[ba.size] || ba.size); if (v) ba.size = v; }
        drawBa();
    };
    $('#baGo').onclick = startBa;
    longPress($('#baBody'),'[data-ba=tpl]',()=>{
        const prev=ba.tpl;ba.tpl={type:'none'};drawBa();
        toast('已移除本批正面',{action:'撤销',onAction:()=>{ba.tpl=prev;drawBa();}});
    });
    $('#baBody').addEventListener('input',e=>{
        const el=e.target;
        if(el.id==='baNeg')ba.negExtra=el.value.trim();
        else if(el.matches('#baWeight,#baNumber')){
            if(el.value&&el.validity.valid)ba[el.id==='baWeight'?'weight':'per']=+el.value;
            const n=baList().length*ba.per*columnCount();
            $('#baGo').disabled=!n||[...$('#baBody').querySelectorAll('.batchNum')].some(x=>!x.value||!x.validity.valid);
            $('#baGo').innerHTML=ico('play',20)+'开始出 '+n+' 张'+(G().free?'':' 会花 Anlas');
        }else return;
        storeBatchPrefs();
    });
    $('#baBody').addEventListener('change',e=>{
        if(e.target.matches('.batchNum')&&(!e.target.validity.valid||!e.target.value)){
            toast(e.target.id==='baNumber'?'请填 1 到 100 的整数':'权重范围 0.01 到 100');drawBa();
        }
    });
    // 通知点开回到进行中
    const actionHandler=a=>{
        if (a?.actionId === 'pause' && Q) { Q.paused = true; persist(); draw(); toast('出完这张就停'); return; }
        if (a?.actionId === 'stop' && Q) { Q.stopped = true; Q.paused = true; for (const j of Q.jobs) if (j.st === 'wait') j.st = 'skip'; ctl?.abort(); N.stopQueue(); if (!running) finish(); persist(); draw(); return; }
        if (a?.notification?.extra?.go === 'batchRun') push('batchRun');
    };
    background.controls(action=>{
        if(!Q||!running)return;
        actionHandler({actionId:action==='timeout'?'pause':action});
    });
    LN()?.addListener?.('localNotificationActionPerformed',actionHandler);
    if (queueBusy() && !Q.paused) setTimeout(()=>{if(queueBusy()&&!Q.paused)runQueue();}, 1500);
}
