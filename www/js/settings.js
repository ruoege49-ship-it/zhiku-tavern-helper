import {editWatermark} from './watermark.js';
// 设置：NovelAI、AI 预设（预设 / 快捷修正 / 每个功能用哪个 / 接口）、数据（导入酒馆版、画师串包、导出、备份）、外观
import { $, $$, esc, S, D, A, save, toast, errText, onPage, push, back, ask, pick, menu, saveFile, dayLabel, fmtSize, M, db } from './ui.js';
import * as N from './lib/nai.js';
import * as AI from './lib/ai.js';
import { renderGen, showHero, applyTheme, VERSION } from './app.js';
import { renderLib } from './lib.js';
import { ico, row, boxEl } from './kit.js';
import { errCount, addLog } from './log.js';
import { checkClipboardCode } from './extra.js';

/** NovelAI 设置（字段名和酒馆版 piaoce_nai 一样），生图时参数面板的步数等会临时盖上去 */
export function naiCfg() { const a = A(); a.nai ||= {}; const o = { ...N.DEFAULTS, ...a.nai, ...(S.naiOver || {}) }; for (const [k, v] of Object.entries(N.DEFAULTS)) if (o[k] == null) o[k] = v; return o; }
const NA = () => (A().nai ||= {});

export function initSettings() {
    onPage.settings = renderSettings; onPage['settings:back'] = renderSettings;
    onPage.nai = renderNai; onPage.preset = renderPreset; onPage['preset:back'] = renderPreset;
    onPage.pedit = id => renderPedit(id); onPage.apiEdit = id => renderApiEdit(id); onPage.data = renderData; onPage['data:back'] = renderData;
    const go = async e => {
        const b = e.target.closest('[data-go]'); if (!b) return;
        if(b.dataset.go==='apkUpdate')return window.chrome?.webview?downloadLatest():quickUpdate();
        if(b.dataset.go==='watermark')return editWatermark(renderSettings);
        if (b.dataset.go === 'theme') { const v = await pick('外观', [{ v: '', t: '跟着系统', ic: 'palette' }, { v: 'light', t: '浅色', ic: 'palette' }, { v: 'dark', t: '夜间', ic: 'palette' }], A().theme || ''); if (v === undefined) return; A().theme = v; save(); applyTheme(); renderSettings(); return; }
        push(b.dataset.go);
    };
    $('#setList').onclick = go; $('#setList2').onclick = go;
    initPreset(); initImport();
}
const latestDownload='https://github.com/ruoege49-ship-it/zhiku-tavern-helper/releases/latest/download/';
async function downloadLatest(){
    if(window.chrome?.webview){
        window.open(latestDownload+'Zhiku-PC-x64.zip','_blank');
        return;
    }
    try{await window.Capacitor.Plugins.ZhikuUpdate.openDownload();}
    catch{toast('无法打开浏览器，请从 GitHub 发布页下载');}
}
let updating=false,updateLabel='';
async function quickUpdate(){
    if(updating)return;
    const plugin=window.Capacitor?.Plugins?.ZhikuUpdate;
    if(!plugin)return toast('请使用安卓版智库');
    updating=true;
    const status=t=>{updateLabel=t;const el=$('[data-go="apkUpdate"] .v');if(el)el.textContent=t;};
    let listener;
    try{
        status('正在检查');
        const {version,size}=await plugin.check();
        if(!version){status('已是最新版');return;}
        const shown=version.replace(/\.0$/, '');
        status('可更新至 '+shown);
        if(!await ask({title:'更新智库到 '+shown+'？',desc:'下载 '+(size/1048576).toFixed(1)+' MB，安装时应用会重启。',ok:'下载更新'}))return;
        listener=await plugin.addListener('progress',e=>status(e.percent===100?'校验安装包':'下载中 '+e.percent+'%'));
        status('正在下载');
        const res=await plugin.install({version});
        status('继续安装 '+shown);
        if(res.permission)toast('允许安装后，返回点「快速更新」继续，无需重新下载');
    }catch(e){status('点击重试');toast(e.message||'更新失败',{action:'浏览器下载',onAction:downloadLatest});}
    finally{updating=false;await listener?.remove();}
}
function renderSettings() {
    const s = NA(), api = AI.currentApi(), d = D();
    const ec = errCount(), bl = Object.keys(d.blacklist || {}).length + Object.keys(A().blockGroups || {}).filter(id => d.groups[id]).length + (d.blockedTags || []).length, tr = (A().trash || []).length;
    $('#setList').innerHTML = [
        row({ ic: 'pen', t: 'NovelAI', v: esc((s.naiMode === 'site' ? '第三方站点' : String(s.naiKey || '').trim() ? '已填 key' : '还没填 key') + '　' + modelShort(s.novelaimode || N.DEFAULTS.novelaimode)), attrs: ' data-go="nai"' }),
        row({ ic: 'sliders', t: 'AI 预设', v: esc(api ? `${api.name || '接口'}　${api.model || ''}` : '还没加接口'), attrs: ' data-go="preset"' }),
        row({ ic: 'db', t: '数据', attrs: ' data-go="data"' }),
        row({ ic: 'log', t: '日志', v: ec ? ec + ' 条出错' : '', attrs: ' data-go="log"' }),
        row({ ic: 'ban', t: '黑名单', v: bl || '', attrs: ' data-go="blacklist"' }),
        row({ ic: 'trash', t: '回收站', v: tr ? tr + ' 项' : '', attrs: ' data-go="trash"' }),
        row({ic:'pen',t:'导出水印',v:A().watermark?.on?'已开':'关闭',attrs:' data-go="watermark"'}),
        row({ ic: 'palette', t: '外观', v: { light: '浅色', dark: '夜间' }[A().theme] || '跟着系统', attrs: ' data-go="theme"' }),
    ].join('');
    $('#setList2').innerHTML = [
        row({ ic: 'braces', t: '随机词库', v: Object.keys(A().wild || {}).length || '', attrs: ' data-go="wild"' }),
        row({ ic: 'layers', t: '批量进行中', attrs: ' data-go="batchRun"' }),
        window.chrome?.webview||window.Capacitor?.getPlatform?.()==='android'?row({ic:'download',t:'快速更新',v:window.chrome?.webview?'下载 Windows 最新版':updateLabel||'检查新版本',attrs:' data-go="apkUpdate"'}):'',
        row({ ic:'info', t:'关于智库', v:VERSION, attrs:' data-go="about"' }),
        row({ ic: 'info', t: '开始用的引导', attrs: ' data-go="welcome"' }),
    ].join('');
    const direct=$('#aboutDownload');
    direct.hidden=!(window.chrome?.webview||window.Capacitor?.getPlatform?.()==='android');
    direct.textContent=window.chrome?.webview?'下载 Windows 最新版':'浏览器下载最新 APK';
    direct.onclick=downloadLatest;
    $('#aboutVersion').textContent = 'v' + VERSION + '　if love';
}
const modelShort = m => (N.MODELS.find(x => x[0] === m)?.[1] || m).replace('NAI Diffusion ', 'NAI ');

// ═════ NovelAI ═════
export const UCPS = [['Heavy', '重'], ['Light', '轻'], ['Human Focus', '人物'], ['Furry Focus', '兽人'], ['', '不加'], ['custom', '自己写']];
function renderNai() {
    const s = { ...N.DEFAULTS, ...NA() }, site = s.naiMode === 'site';
    const sw = (k, t, on, ic) => row({ ic, t, go: false, tail: boxEl(on), attrs: ` data-sw="${k}"` });
    const retry = Number.isFinite(Number(s.naiRetry)) && s.naiRetry !== '' ? Number(s.naiRetry) : 2;
    $('#naiBody').innerHTML = `
      <div class="seg2 mx16 mt12" id="naiMode"><button data-v="key" class="${site ? '' : 'on'}">官方 key</button><button data-v="site" class="${site ? 'on' : ''}">第三方站点</button></div>
      <div class="form">
        ${site ? `<div class="fld"><label for="nSite">站点地址</label><input id="nSite" class="line" value="${esc(s.naiSite || '')}" placeholder="https://" inputmode="url"></div><div class="fld"><label for="nSiteKey">站点 key</label><input id="nSiteKey" class="line" type="password" value="${esc(s.naiSiteKey || '')}"></div>`
            : `<div class="fld"><label for="nKey">NovelAI key</label><input id="nKey" class="line" type="password" autocomplete="off" value="${esc(s.naiKey || '')}" placeholder="pst-"></div>`}
        <div class="status" id="nTestOut"></div>
        <div class="rowc" style="justify-content:center"><button class="sbtn" id="nTest">${ico('check', 18)}测试</button></div>
      </div>
      <div class="sec"><h2>出图默认</h2></div>
      <div class="list">
        ${row({ ic: 'model', t: '模型', v: modelShort(s.novelaimode), attrs: ' data-k="model"' })}
        ${row({ ic: 'sliders', t: '采样', v: (N.SAMPLERS.find(x => x[0] === s.novelai_sampler)?.[1] || s.novelai_sampler).replace('（默认）', ''), attrs: ' data-k="sampler"' })}
        ${String(s.novelaimode).includes('diffusion-5') ? '' : row({ ic: 'gauge', t: '调度', v: s.Schedule, attrs: ' data-k="schedule"' })}
        ${row({ ic: 'neg', t: '负面预设', v: UCPS.find(x => x[0] === String(s.UCP_novelai))?.[1] || s.UCP_novelai, attrs: ' data-k="ucp"' })}
        ${row({ ic: 'refresh', t: '限流时自动重试', v: retry ? retry + ' 次' : '不重试', attrs: ' data-k="retry"' })}
      </div>
      <div class="form">
        ${String(s.UCP_novelai) === 'custom' ? `<div class="fld"><label for="nUcp">自己写的负面</label><textarea id="nUcp" class="line" rows="2">${esc(s.UCP_custom || '')}</textarea></div>` : ''}
        <div class="rowb gap8"><div class="fld flex1"><label for="nCfg">CFG</label><input id="nCfg" class="line" inputmode="decimal" value="${esc(s.nai3Scale)}"></div><div class="fld flex1"><label for="nRes">CFG 修正</label><input id="nRes" class="line" inputmode="decimal" value="${esc(s.cfg_rescale)}"></div><div class="fld flex1"><label for="nSeed">种子</label><input id="nSeed" class="line" inputmode="numeric" value="${esc(s.novelai_seed)}" placeholder="0 随机"></div></div>
      </div>
      <div class="list mt16">${sw('aqt', '自动加质量词', String(s.AQT_novelai) !== '', 'star')}${sw('variety', '多样性加强', String(s.nai3Variety) === 'true', 'dice')}${String(s.novelaimode).includes('4-5') ? sw('braces', '权重块太多时换成括号写法', String(s.v45Braces) !== 'false', 'braces') : ''}</div>`;
    const set = (k, v) => { NA()[k] = v; save(); };
    const bind = (id, k) => $('#' + id)?.addEventListener('change', () => { set(k, $('#' + id).value.trim()); renderGen(); });
    bind('nKey', 'naiKey'); bind('nSite', 'naiSite'); bind('nSiteKey', 'naiSiteKey'); bind('nCfg', 'nai3Scale'); bind('nRes', 'cfg_rescale'); bind('nSeed', 'novelai_seed'); bind('nUcp', 'UCP_custom');
    $('#naiMode').onclick = e => { const b = e.target.closest('button'); if (!b) return; set('naiMode', b.dataset.v); renderNai(); };
    $('#nTest').onclick = async () => { $$('#naiBody input').forEach(i => i.dispatchEvent(new Event('change'))); const o = $('#nTestOut'); o.className = 'status'; o.innerHTML = '<i></i>在测…'; const r = await N.testConnection(); o.className = 'status ' + (r.ok ? 'ok' : 'bad'); o.innerHTML = '<i></i>' + esc(r.text); };
    $('#naiBody').onclick = async e => {
        const w = e.target.closest('[data-sw]');
        if (w) { const k = w.dataset.sw, cur = w.querySelector('.box').classList.contains('on'); if (k === 'aqt') set('AQT_novelai', cur ? '' : 'on'); if (k === 'variety') set('nai3Variety', String(!cur)); if (k === 'braces') set('v45Braces', String(!cur)); w.querySelector('.box').classList.toggle('on', !cur); return; }
        const r = e.target.closest('[data-k]'); if (!r) return;
        const k = r.dataset.k; let v;
        if (k === 'model') { v = await pick('模型', N.MODELS.map(([v, t]) => ({ v, t, ic: 'model' })), s.novelaimode); if (v !== undefined) set('novelaimode', v); }
        if (k === 'sampler') { v = await pick('采样', N.SAMPLERS.map(([v, t]) => ({ v, t, ic: 'sliders' })), s.novelai_sampler); if (v !== undefined) set('novelai_sampler', v); }
        if (k === 'schedule') { v = await pick('调度', N.SCHEDULES.map(([v, t]) => ({ v, t, ic: 'gauge' })), s.Schedule); if (v !== undefined) set('Schedule', v); }
        if (k === 'ucp') { v = await pick('负面预设', UCPS.map(([v, t]) => ({ v, t, ic: 'neg' })), String(s.UCP_novelai)); if (v !== undefined) set('UCP_novelai', v); }
        if (k === 'retry') { v = await pick('限流时自动重试', [0, 1, 2, 3].map(n => ({ v: String(n), t: n ? n + ' 次' : '不重试', ic: 'refresh' })), String(retry)); if (v !== undefined) set('naiRetry', v); }
        if (v !== undefined) { renderNai(); renderGen(); }
    };
}

// ═════ AI 预设 ═════
function presetIds() { return ['plain', ...Object.keys(AI.aiCfg().list)]; }
const pName = id => id === 'plain' ? '智库默认' : AI.aiCfg().list[id]?.name || id;
function renderPreset() {
    const c = AI.aiCfg();
    const usedBy = id => AI.AI_FNS.filter(([k]) => AI.presetFor(k) === id).length;
    $('#ptiles').innerHTML = presetIds().map(id => `<button class="card ptile" data-p="${esc(id)}">${esc(pName(id))}</button>`).join('');
    $('#qfs').innerHTML = AI.QUICK_FIXES.map(([k, t]) => `<button class="qf${c.quick[k] ? ' on' : ''}" data-q="${k}"><span class="box"></span>${t}</button>`).join('');
    const FIC = { tr: 'gauge', fixed: 'book', img: 'img', canon: 'user', color: 'palette', comic: 'layers' };
    $('#fnList').innerHTML = AI.AI_FNS.map(([k, t]) => row({ ic: FIC[k] || 'wand', t, v: esc(pName(AI.presetFor(k))), attrs: ` data-f="${k}"` })).join('');
    const apis = AI.apiProfiles(), cur = AI.currentApi();
    const ini = n => esc(String(n || '?').replace(/[^A-Za-z一-鿿]/g, '').slice(0, 2).toUpperCase() || '?');
    $('#apiList').innerHTML = apis.length ? apis.map(p => `<button class="srow" data-api="${esc(p.id)}"><span class="apiic">${ini(p.name)}</span><span class="t">${esc(p.name || '接口')}</span><span class="v">${esc(p.model || '')}</span><span class="box${cur?.id === p.id ? ' on' : ''}" data-use="${esc(p.id)}" role="checkbox" aria-checked="${cur?.id === p.id}" aria-label="用这个接口"></span></button>`).join('') : '<div class="empty1">还没有接口，写成标签、认同人都要用</div>';
    void usedBy;
}
function initPreset() {
    $('#impPreset').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const id = AI.importPreset(JSON.parse(await f.text()), f.name); renderPreset(); toast('已导入 ' + pName(id)); } catch (er) { toast(errText(er)); } };
    $('#ptiles').onclick = e => { const b = e.target.closest('[data-p]'); if (!b || b.dataset.p === 'plain') { if (b) toast('智库默认只发智库自己的指令', { icon: 'info' }); return; } push('pedit', b.dataset.p); };
    $('#qfs').onclick = e => { const b = e.target.closest('[data-q]'); if (!b) return; const q = AI.aiCfg().quick; q[b.dataset.q] = !q[b.dataset.q]; b.classList.toggle('on', q[b.dataset.q]); save(); };
    $('#fnList').onclick = async e => { const b = e.target.closest('[data-f]'); if (!b) return; const k = b.dataset.f; const v = await pick(AI.AI_FNS.find(x => x[0] === k)[1] + ' 用', presetIds().map(id => ({ v: id, t: pName(id), ic: 'sliders' })), AI.presetFor(k)); if (v === undefined) return; const c = AI.aiCfg(); (c.fn[k] ||= {}).preset = v; save(); renderPreset(); };
    $('#apiList').onclick = e => { const u = e.target.closest('[data-use]'); if (u) { e.stopPropagation(); D().options.apiActive = u.dataset.use; save(); renderPreset(); toast('已换接口'); return; } const b = e.target.closest('[data-api]'); if (b) push('apiEdit', b.dataset.api); };
    $('#apiAdd').onclick = () => { const id = 'api_' + Date.now().toString(36); AI.apiProfiles().push({ id, name: '新接口', url: '', key: '', model: '' }); if (!AI.currentApi() || AI.apiProfiles().length === 1) D().options.apiActive = id; save(); push('apiEdit', id); };
    // 预设条目：开关、改内容、按住拖动排序
    $('#pEnts').addEventListener('click', async e => {
        const id = $('#pedit').dataset.id, p = AI.aiCfg().list[id]; if (!p) return;
        const t = e.target.closest('[data-tog]'); if (t) { const en = p.ents[+t.dataset.tog]; en.on = !en.on; t.classList.toggle('on', en.on); save(); return; }
        const r = e.target.closest('[data-ed]'); if (r) { const en = p.ents[+r.dataset.ed]; if (en.ctx || en.mark) { toast(en.ctx ? '智库的指令和内容放在这一格' : '酒馆的占位条目，APP 里用不到'); return; } const v = await ask({ title: en.n, ok: '保存', input: en.t || '' }); if (v == null) return; en.t = v; save(); renderPedit(id); toast('已保存'); }
    });
    let fd = null; const L = $('#pEnts');
    L.addEventListener('pointerdown', e => { const h = e.target.closest('.hdl'); if (!h) return; fd = h.closest('.frow'); fd.classList.add('drag'); h.setPointerCapture(e.pointerId); });
    L.addEventListener('pointermove', e => { if (!fd) return; const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.frow'); if (el && el !== fd && el.parentElement === L) { const a = [...L.children]; L.insertBefore(fd, a.indexOf(fd) < a.indexOf(el) ? el.nextSibling : el); } });
    const end = () => { if (!fd) return; fd.classList.remove('drag'); const id = $('#pedit').dataset.id, p = AI.aiCfg().list[id]; const order = [...L.children].map(r => +r.dataset.i); p.ents = order.map(i => p.ents[i]); save(); fd = null; renderPedit(id); };
    L.addEventListener('pointerup', end); L.addEventListener('pointercancel', end);
    $('#pRename').onclick = async () => { const id = $('#pedit').dataset.id, p = AI.aiCfg().list[id]; const v = await ask({ title: '改名', ok: '保存', input: p.name }); if (!v) return; p.name = v; save(); renderPedit(id); };
    $('#pDel').onclick = async () => { const id = $('#pedit').dataset.id, c = AI.aiCfg(); if (!(await ask({ title: `删除「${c.list[id].name}」？`, desc: '用着它的功能会改回智库默认', ok: '删除', danger: true }))) return; delete c.list[id]; for (const f of Object.values(c.fn)) if (f.preset === id) f.preset = 'plain'; save(); back(); toast('已删除'); };
}
function renderPedit(id) {
    const p = AI.aiCfg().list[id]; if (!p) return; $('#pedit').dataset.id = id; $('#pTitle').textContent = p.name;
    $('#pTitle').textContent = p.name;
    $('#pEnts').innerHTML = p.ents.map((e, i) => `<div class="frow" data-i="${i}"><button class="tog${e.on ? ' on' : ''}" data-tog="${i}" aria-label="${esc(e.n)}"${e.ctx ? ' disabled' : ''}><span class="box${e.ctx ? ' on' : ''}"></span></button><button style="flex:1;text-align:left" data-ed="${i}"><div>${esc(e.n)}</div>${e.t ? `<div class="tg">${esc(String(e.t).slice(0, 120))}${String(e.t).length > 120 ? '…' : ''}</div>` : ''}</button><span class="hdl" aria-label="按住拖动排序"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg></span></div>`).join('');
}
const PROVS = [['DeepSeek', 'https://api.deepseek.com/v1', 'deepseek-chat'], ['Gemini', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-2.5-flash'], ['OpenRouter', 'https://openrouter.ai/api/v1', ''], ['硅基流动', 'https://api.siliconflow.cn/v1', ''], ['Kimi', 'https://api.moonshot.cn/v1', 'moonshot-v1-8k']];
function renderApiEdit(id) {
    const p = AI.apiProfiles().find(x => x.id === id); if (!p) return;
    $('#apiForm').innerHTML = `
      <div class="snps" style="margin:0;grid-template-columns:repeat(3,minmax(0,1fr))" id="aProv">${PROVS.map(([n], i) => `<button class="snp" data-pv="${i}">${n}</button>`).join('')}</div>
      <div class="fld"><label for="aName">名字</label><input id="aName" class="line" value="${esc(p.name || '')}"></div>
      <div class="fld"><label for="aUrl">地址</label><input id="aUrl" class="line" value="${esc(p.url || '')}" placeholder="https://api.deepseek.com/v1" inputmode="url"></div>
      <div class="fld"><label for="aKey">key</label><input id="aKey" class="line" type="password" autocomplete="off" value="${esc(p.key || '')}"></div>
      <div class="fld"><label for="aModel">模型</label><div class="rowc gap8"><input id="aModel" class="line flex1" value="${esc(p.model || '')}"><button class="act" id="aPull" style="height:40px">${ico('download', 16)}拉取</button></div></div>
      <div class="status" id="aOut"></div>
      <div class="rowc" style="justify-content:center"><button class="sbtn" id="aTest">${ico('check', 18)}测试</button></div>`;
    const sync = () => { p.name = $('#aName').value.trim() || '接口'; p.url = $('#aUrl').value.trim(); p.key = $('#aKey').value.trim(); p.model = $('#aModel').value.trim(); save(); };
    $$('#apiForm input').forEach(i => i.addEventListener('change', sync));
    $('#aProv').onclick = e => { const b = e.target.closest('[data-pv]'); if (!b) return; const [n, u, m] = PROVS[+b.dataset.pv]; $('#aName').value = n; $('#aUrl').value = u; if (m) $('#aModel').value = m; sync(); };
    $('#aPull').onclick = async () => { sync(); try { const list = await AI.listModels(p); const v = await pick('选模型', list.map(m => ({ v: m, t: m, ic: 'model' })), p.model); if (v) { $('#aModel').value = v; sync(); } } catch (e) { toast(errText(e)); } };
    $('#aTest').onclick = async () => { sync(); const o = $('#aOut'); o.className = 'status'; o.innerHTML = '<i></i>在测…'; const t0 = Date.now(); try { await AI.testApi({ url: p.url.replace(/\/+$/, ''), key: p.key, model: p.model }); o.className = 'status ok'; o.innerHTML = `<i></i>能用　回复用了 ${((Date.now() - t0) / 1000).toFixed(1)} 秒`; } catch (e) { o.className = 'status bad'; o.innerHTML = '<i></i>' + esc(errText(e)); } };
    $('#apiDel').onclick = async () => { if (!(await ask({ title: `删除「${p.name}」？`, ok: '删除', danger: true }))) return; const o = D().options; o.apis = o.apis.filter(x => x.id !== id); if (o.apiActive === id) o.apiActive = o.apis[0]?.id || ''; save(); back(); toast('已删除'); };
}

// ═════ 数据 ═════
async function renderData() {
    const d = D(), bs = await db.listBackups().catch(() => []), use = await db.usage();
    const his = d.history.length, cap = +(A().hisCap || 0);
    $('#dataBody').innerHTML = `
      <div class="sec"><h2>导入</h2></div>
      <div class="list">
        <label class="srow">${ico('download', 22)}<span class="t">从文件导入</span><span class="v">zip 或 json</span><input type="file" id="dImp" accept=".json,.zip,application/json,application/zip" hidden></label>
        <label class="srow">${ico('upload', 22)}<span class="t">从酒馆智库导入</span><span class="v">打包的 zip 或 json</span><input type="file" id="dImp2" accept=".zip,.json,application/zip,application/json" hidden></label>
        ${row({ ic: 'paste', t: '粘贴口令', v: '画师串 词卡', attrs: ' id="dCode"' })}
      </div>
      <div class="sec"><h2>导出</h2></div>
      <div class="list">
        ${row({ ic: 'zip', t: '全部导出', v: '含图片', attrs: ' id="dExp"' })}
        ${row({ ic: 'log', t: '只导出设置和文字', v: '给酒馆版用', attrs: ' id="dExpJ"' })}
      </div>
      <div class="sec"><h2>备份</h2></div>
      <div class="list">
        ${row({ ic: 'refresh', t: '从备份恢复', v: bs.length ? bs.length + ' 份' : '还没有', attrs: ' id="dRestore"' })}
        ${row({ ic: 'clock', t: '历史提醒张数', v: cap ? cap.toLocaleString('zh-CN') + ' 张' : '不限', attrs: ' id="dCap"' })}
        ${row({ ic: 'trash', t: '回收站', v: '仅手动清理', go:false, cls:'static' })}
      </div>
      <div class="sec"><h2>酒馆地址</h2></div>
      <div class="form" style="padding-top:0"><input id="dTav" class="line" value="${esc(A().tavernUrl || '')}" placeholder="酒馆版的例图从这里拿" inputmode="url"></div>
      <div class="sec"><h2>占用</h2></div>
      <div class="list">
        ${row({ ic: 'img', t: '出过的图', v: his.toLocaleString('zh-CN') + ' 张', go: false, cls: 'static' })}
        ${row({ ic: 'list', t: '画师串 画师 角色 衣柜 漫画', v: `${Object.keys(d.groups).length}　${Object.keys(d.artists).length}　${Object.keys(d.characters || {}).length}　${Object.keys(d.outfits || {}).length}　${d.comicStudio?.books?.length || 0}`, go: false, cls: 'static' })}
        ${row({ ic: 'db', t: '一共占了', v: fmtSize(use), go: false, cls: 'static' })}
        ${row({ ic: 'trash', t: '清空缩略图缓存', cls: 'danger', go: false, attrs: ' id="dThumb"' })}
      </div>`;
    const onFile = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) await importFile(f); };
    $('#dImp').onchange = onFile; $('#dImp2').onchange = onFile;
    $('#dCode').onclick = () => checkClipboardCode(true);
    $('#dExp').onclick = () => exportZip().catch(e => toast(errText(e)));
    $('#dExpJ').onclick = () => saveFile(`画师库_${new Date().toISOString().slice(0, 10)}.json`, new Blob([JSON.stringify({ app: 'piaoce', exportedAt: new Date().toISOString(), data: tavernCopy() }, null, 2)], { type: 'application/json' })).catch(e => toast(errText(e)));
    $('#dTav').onchange = () => { A().tavernUrl = $('#dTav').value.trim(); db.setTavernBase(A().tavernUrl); save(); renderLib(); toast('已保存'); };
    $('#dCap').onclick = async () => { const v = await pick('历史提醒张数', [0, 500, 2000, 5000].map(n => ({ v: n, t: n ? n.toLocaleString('zh-CN') + ' 张' : '不限', ic: 'clock' })), cap); if (v === undefined) return; A().hisCap = v; save(); renderData(); if (v) toast('达到张数只提醒，不自动删除', { icon: 'info' }); };
    $('#dRestore').onclick = async () => {
        if (!bs.length) { toast('导入、恢复之前会自动备份一份', { icon: 'info' }); return; }
        const id = await pick('恢复到哪一份', bs.map(b => ({ v: b.id, t: `${dayLabel(b.at)} ${new Date(b.at).toTimeString().slice(0, 5)}　${b.reason}`, sub: fmtSize(b.size), ic: 'refresh' })));
        if (!id || !(await ask({ title: '恢复到这一份？', desc: '现在的数据会先备份一份', ok: '恢复' }))) return;
        const old = await db.readBackup(id); if (!old) { toast('这份备份读不出来'); return; }
        await db.backup(D(), '恢复前'); S.data = old; await db.saveData(S.data, { flush: true }); afterDataChange(); toast('已恢复'); renderData();
    };
    $('#dThumb').onclick = async () => { if (!(await ask({ title: '清空缩略图缓存？', desc: '要用时会重新生成', ok: '清空', danger: true }))) return; try { await db.clearThumbs(); toast('已清空'); renderData(); } catch (e) { toast(errText(e)); } };
}
function afterDataChange() { applyTheme(); db.setTavernBase(A().tavernUrl); renderGen(); renderLib(); showHero(); }
/** 给酒馆版的那份：去掉 APP 自己的设置 */
function tavernCopy() { const { app, ...rest } = structuredClone(D()); for(const a of rest.options?.apis||[])a.key=''; return rest; }

// ── 导入：先认出文件里有什么，到确认页挑，再按合并方式导进来 ──
const CATS = [
    ['lib', '画师串和画师', 'list', ['artists', 'groups', 'collections', 'blacklist', 'bindings']],
    ['chars', '角色和衣柜', 'user', ['genders','characters', 'outfits', 'charRefGroups']],
    ['comics', '漫画', 'layers', ['comicStudio']],
    ['vibe', '氛围', 'palette', ['vibeGroups']],
    ['history', '出过的图', 'img', ['history']],
    ['ai', 'AI 预设和接口', 'sliders', []],
    ['app', '固定提示词 词卡 片段', 'book', []],
];
let pend = null, diMode = 'skip', diSel = new Set();
function catCount(k, inc) {
    const d = D();
    if (k === 'lib') { const g = Object.keys(inc.groups || {}), a = Object.keys(inc.artists || {}); return { n: g.length + a.length+Object.keys(inc.templates||{}).length, add: g.filter(x => !d.groups[x]).length + a.filter(x => !d.artists[x]).length, v: `${g.length} 串　${a.length} 位　${Object.keys(inc.templates||{}).length} 模板` }; }
    if (k === 'chars') { const c = Object.keys(inc.characters || {}); return { n: c.length + Object.keys(inc.outfits || {}).length, add: c.filter(x => !d.characters?.[x]).length, v: `${c.length} 个` }; }
    if (k === 'comics') { const b = inc.comicStudio?.books || [], have = new Set((d.comicStudio?.books || []).map(x => x.id)); return { n: b.length, add: b.filter(x => !have.has(x.id)).length, v: `${b.length} 本` }; }
    if (k === 'vibe') { const v = Object.keys(inc.vibeGroups || {}); return { n: v.length, add: v.filter(x => !d.vibeGroups?.[x]).length, v: `${v.length} 组` }; }
    if (k === 'history') { const h = inc.history || [], have = new Set(d.history.map(x => x.id)); return { n: h.length, add: h.filter(x => !have.has(x.id)).length, v: `${h.length} 张` }; }
    if (k === 'ai') { const n = Object.keys(inc.aiPresets?.list || {}).length + (inc.options?.apis?.length || 0); return { n, add: n, v: `${n} 个　key 不导入` }; }
    if (k === 'app') { const a = inc.app || {}; const n = (a.fixed?.length || 0) + Object.keys(a.wild || {}).length + (a.snips?.length || 0)+(a.projects?.length||0)+(a.brush?.palettes?.length||0); return { n, add: n, v: `${n} 条` }; }
}
function drawImport() {
    if (!pend) return; const inc = pend.inc;
    $('#diTitle').textContent = '导入 ' + pend.name;
    $$('#diMode button').forEach(b => b.classList.toggle('on', b.dataset.v === diMode));
    const rows = CATS.map(([k, t, ic]) => { const c = catCount(k, inc); if (!c.n) return ''; return row({ ic, t, v: diMode === 'skip' && c.add !== c.n && k !== 'ai' && k !== 'app' ? `${c.v}　新 ${c.add}` : c.v, go: false, tail: boxEl(diSel.has(k)), attrs: ` data-c="${k}"` }); }).join('');
    $('#diList').innerHTML = rows || '<div class="empty1">文件里没有能导入的东西</div>';
    $('#diGo').innerHTML = ico('download', 20) + (diSel.size ? `导入 ${diSel.size} 项` : '先勾要导入的');
    $('#diGo').disabled = !diSel.size;
}
function initImport() {
    onPage.dataImport = () => { diMode = 'skip'; diSel = new Set(CATS.map(c => c[0]).filter(k => pend && catCount(k, pend.inc).n)); drawImport(); };
    $('#diMode').onclick = e => { const b = e.target.closest('button'); if (b) { diMode = b.dataset.v; drawImport(); } };
    $('#diList').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; const k = b.dataset.c; diSel.has(k) ? diSel.delete(k) : diSel.add(k); drawImport(); };
    $('#diGo').onclick = async () => {
        if (!pend || !diSel.size) return;
        if (diMode === 'replace' && !(await ask({ title: '全部替换？', desc: '勾上的几项会用文件里的换掉，现在的先自动备份', ok: '替换', danger: true }))) return;
        const b = $('#diGo'); b.disabled = true;
        try { let r = await applyImport(pend, diMode, diSel);
            // 酒馆的生图设置（模型、采样、key…）：APP 里还没填 key 才带过来，不盖掉已经调好的
            if (pend.nai && !String(NA().naiKey || '').trim()) { Object.assign(NA(), pend.nai); save(); r += '，NovelAI 设置也带过来了'; }
            pend = null; back();
            const missing = AI.apiProfiles().filter(a=>!String(a?.key||'').trim()).length;
            if(missing) toast(`${r}，${missing} 个 AI 接口要重新填 key`,{action:'去填',actionIcon:'key',onAction:()=>push('preset')});
            else toast(r); addLog({ kind: 'data', title: '导入 ' + $('#diTitle').textContent.replace(/^导入 /, ''), ok: true, detail: r }); renderData(); }
        catch (e) { toast(errText(e)); } finally { b.disabled = false; }
    };
}
async function importFile(f) {
    try {
        if (/\.zip$/i.test(f.name) || (await f.slice(0, 2).text()) === 'PK') {
            const all = await unzip(new Uint8Array(await f.arrayBuffer()));
            const dj = all['data.json']; if (!dj) throw new Error('压缩包里没有 data.json');
            const j = JSON.parse(new TextDecoder().decode(dj)); const inc = j.data || j;
            if (!inc?.artists && !inc?.groups) throw new Error(`${f.name} 不是智库的数据`);
            // 酒馆智库 0.9.31 起的「全部打包 / 简单打包」：图在 images/ 和 local/ 里，按原来的地址对上；生图历史单独放在 history
            const plug = /^backup/.test(j.kind || '') ? { images: j.images || [], local: j.local || [] } : null;
            if (plug && Array.isArray(j.history) && !inc.history?.length) inc.history = j.history;
            pend = { name: f.name, inc, files: all, plug, nai: plug && j.nai && typeof j.nai === 'object' ? j.nai : null };
        } else {
            const j = JSON.parse(await f.text());
            if (j?.app === 'zhiku-pack') return await importPack(j, f.name);
            const inc = j?.data && (j.app === 'piaoce' || j.app === 'zhiku-app') ? j.data : j;
            if (!inc?.artists || !inc?.groups) throw new Error(`${f.name} 不是智库的数据`);
            pend = { name: f.name, inc, files: null };
        }
        push('dataImport');
    } catch (e) { toast(errText(e)); }
}
async function applyImport(p, mode, sel) {
    await db.backup(D(), '导入前');
    const inc = structuredClone(p.inc);
    // 包里的图换成这台设备上的新路径（只放要导入的那几项用到的图）
    let nImg = 0, failed=0, absent=0;
    if (p.files) {
        const want = new Set();
        if (sel.has('lib')) for (const k of ['groups', 'artists']) for (const it of Object.values(inc[k] || {})) for (const i of it.images || []) want.add(i.path);
        if (sel.has('history')) for (const h of inc.history || []) {want.add(h.url);if(h.thumb)want.add(h.thumb);if(h.recipe?.ref?.path)want.add(h.recipe.ref.path);}
        if (sel.has('chars')) for (const c of Object.values(inc.characters || {})) { if (c.avatar) want.add(c.avatar); if (c.image) want.add(c.image); }
        if (sel.has('chars')) { for (const o of Object.values(inc.outfits || {})) if (o.image) want.add(o.image); for (const c of Object.values(inc.characters || {})) for (const o of c.outfits || []) if (o.image) want.add(o.image); for (const g of Object.values(inc.charRefGroups || {})) for (const r of g.refs || []) if (r.path) want.add(r.path); }
        if (sel.has('comics')) for (const b of inc.comicStudio?.books || []) for (const pg of b.pages || []) for(const frame of [pg,...(pg.versions||[])])if(frame.image) want.add(frame.image);
        if (sel.has('vibe')) for (const g of Object.values(inc.vibeGroups || {})) for (const v of Array.isArray(g?.vibes)?g.vibes:[]) { if(!v)continue; if (v.path) want.add(v.path); if (v.thumb) want.add(v.thumb); }
        if(sel.has('app'))for(const a of inc.app?.brush?.palettes||[])if(a.path)want.add(a.path);
        if(sel.has('app'))for(const project of inc.app?.projects||[])projectPaths(project,x=>{want.add(x);return x;});
        if (sel.has('app') && inc.app?.ref?.path) want.add(inc.app.ref.path);
        const canonical=x=>{
            if(typeof x!=='string')return '';
            const path=x.replace(/^\/+/,'');
            if(!/^user\/(?:files|images)\//i.test(path))return path;
            const clean=path.split(/[?#]/)[0];
            try{return decodeURI(clean);}catch{return clean;}
        };
        const requested=new Set([...want].map(canonical).filter(Boolean)),files=new Map(),mapped=new Map();
        const link=(ref,file)=>{if(ref&&file)files.set(canonical(ref),file.replace(/\\/g,'/').replace(/^\.\//,''));};
        for(const name of Object.keys(p.files)){
            const m=/^images\/([^/]+)\.(?:png|jpe?g|webp)$/i.exec(name);
            if(m&&!p.plug)link('app:'+m[1],name);
        }
        for(const x of p.plug?.images||[])link(x.ref,x.file);
        for(const x of p.plug?.local||[]){
            link(x.id,x.file);
            if(typeof x.id==='string'&&!x.id.startsWith('idb:'))link('idb:'+x.id,x.file);
        }
        const stored=new Map();
        for(const ref of requested){
            const file=files.get(ref),data=file&&p.files[file];
            if(!data){if(/^(?:app:|idb:|user\/)/.test(ref))absent++;continue;}
            if(!stored.has(file)){
                const type=data[0]===255?'jpeg':data[0]===82?'webp':data[0]===71?'gif':'png';
                try{
                    const im=await db.putImage(new Blob([data],{type:'image/'+type}));
                    stored.set(file,im.path);nImg++;
                }catch(e){
                    if(!/图片打不开/.test(e.message))throw e;
                    failed++;stored.set(file,null);
                }
            }
            if(stored.get(file))mapped.set(ref,stored.get(file));
        }
        const re=x=>mapped.get(canonical(x))||x;
        for (const k of ['groups', 'artists']) for (const it of Object.values(inc[k] || {})) { for (const i of it.images || []) i.path = re(i.path); if (it.cover) it.cover = re(it.cover); }
        for (const h of inc.history || []) { h.url = re(h.url); h.thumb = re(h.thumb);if(h.recipe?.ref?.path)h.recipe.ref.path=re(h.recipe.ref.path); }
        for (const c of Object.values(inc.characters || {})) { if (c.avatar) c.avatar = re(c.avatar); if (c.image) c.image = re(c.image); }
        for (const o of Object.values(inc.outfits || {})) if (o.image) o.image = re(o.image);
        for (const c of Object.values(inc.characters || {})) for (const o of c.outfits || []) if (o.image) o.image = re(o.image);
        for (const g of Object.values(inc.charRefGroups || {})) for (const r of g.refs || []) if (r.path) r.path = re(r.path);
        for (const b of inc.comicStudio?.books || []) for (const pg of b.pages || []) for(const frame of [pg,...(pg.versions||[])])if(frame.image) frame.image = re(frame.image);
        for (const g of Object.values(inc.vibeGroups || {})) for (const v of Array.isArray(g?.vibes)?g.vibes:[]) { if(!v)continue; if (v.path) v.path = re(v.path); if (v.thumb) v.thumb = re(v.thumb); }
        for(const a of inc.app?.brush?.palettes||[])if(a.path)a.path=re(a.path);
        for(const project of inc.app?.projects||[])projectPaths(project,re);
        if (inc.app?.ref?.path) inc.app.ref.path = re(inc.app.ref.path);
    }
    const d = D(), norm = M.normalizeData(structuredClone(inc)); let add = 0;
    async function repair(old,fresh,keys){
        for(const k of keys){
            if(!fresh[k]?.startsWith?.('app:')||old[k]===fresh[k]||!await db.hasOriginal(fresh[k]))continue;
            if(old[k]?.startsWith?.('app:')&&await db.hasOriginal(old[k]))continue;
            if(!old[k]||!db.canResolve(old[k])||String(old[k]).startsWith('app:')||/^\/?user\//.test(old[k]))old[k]=fresh[k];
        }
    }
    for (const [k, , , keys] of CATS) {
        if (!sel.has(k) || !keys.length) continue;
        for (const key of keys) {
            if(key==='genders'){
                const list=d.genders ||= [];
                for(const g of Array.isArray(inc.genders)?inc.genders:[]){
                    if(!g?.id) continue;
                    const old=list.find(x=>x?.id===g.id);
                    if(!old) list.push(structuredClone(g));
                    else if(mode!=='skip') Object.assign(old,g);
                }
                continue;
            }
            if (key === 'comicStudio') {
                if (mode === 'replace') d.comicStudio = { books: [] };
                const books = (d.comicStudio ||= { books: [] }).books ||= [], have = new Map(books.map(b => [b.id, b]));
                for (const b of inc.comicStudio?.books || []) { if (!have.has(b.id)) { books.push(structuredClone(b)); add++; } else if (mode === 'over') Object.assign(have.get(b.id), structuredClone(b)); }
                continue;
            }
            if (key === 'history') {
                if (mode === 'replace') d.history = [];
                const have = new Map(d.history.map(h => [h.id, h]));
                for (const h of norm.history || []) { if (!have.has(h.id)) { d.history.push(h); add++; } else if (mode === 'over') Object.assign(have.get(h.id), h); else await repair(have.get(h.id),h,['url','thumb']); }
                d.history.sort((a, b) => (b.at || 0) - (a.at || 0)); continue;
            }
            const src = norm[key] || inc[key] || {};
            if(key==='characters') for(const c of Object.values(src)) if(c && !c.genderId && ['girl','boy','other'].includes(c.gender)) c.genderId=c.gender;

            if (mode === 'replace') d[key] = {};
            const to = d[key] ||= {};
            for (const [id, it] of Object.entries(src)) {
                if (['__proto__', 'prototype', 'constructor'].includes(id)) continue;
                if (!to[id]) { to[id] = structuredClone(it); add++; continue; }
                if (mode === 'over') { to[id] = structuredClone(it); continue; }
                if(key==='groups'||key==='artists')to[id].collections=[...new Set([...(to[id].collections||[]),...(it.collections||[])])];
                if(key==='vibeGroups' && Array.isArray(it?.vibes) && Array.isArray(to[id]?.vibes))
                    for(const v of it.vibes){
                        if(!v)continue;
                        const old=to[id].vibes.find(x=>v.id&&x?.id===v.id);
                        if(!old)to[id].vibes.push(v);
                        else await repair(old,v,['path','thumb']);
                    }
                if(key==='characters'||key==='outfits')await repair(to[id],it,['avatar','image']);
                if(key==='charRefGroups'||key==='characters'){
                    const prop=key==='characters'?'outfits':'refs';
                    for(const fresh of it[prop]||[]){
                        const old=to[id][prop]?.find(x=>fresh.id&&x.id===fresh.id);
                        if(old)await repair(old,fresh,['image','path']);
                    }
                }
                if(Array.isArray(it?.images)&&Array.isArray(to[id]?.images))for(const im of it.images){
                    const old=to[id].images.find(x=>(im.id&&x.id===im.id)||x.path===im.path);
                    if(!old){to[id].images.push(im);continue;}
                    const prev=old.path;
                    await repair(old,im,['path']);
                    if(prev&&to[id].cover===prev)to[id].cover=old.path;
                }
            }
        }
    }
    if (sel.has('lib')) { for (const [k, v] of Object.entries(inc.templates || {})) if (mode === 'over' || !d.templates[k]) d.templates[k] = v; if (!d.active && inc.active) { d.active = inc.active; delete A().gen.model; } }
    if (sel.has('ai')) {
        const ai = AI.aiCfg(); for (const [k, v] of Object.entries(inc.aiPresets?.list || {})) if (mode !== 'skip' || !ai.list[k]) ai.list[k] = v;
        const o = d.options ||= {}; o.apis ||= [];
        for (const a of inc.options?.apis || []) { const clean = { ...a, key: '' }; const i = o.apis.findIndex(x => x.id === a.id); if (i < 0) o.apis.push(clean); else if (mode !== 'skip') o.apis[i] = { ...clean, key: o.apis[i].key }; }
    }
    if (sel.has('app') && inc.app) {
        const a = A(), ia = inc.app;
        if (mode === 'replace') { a.templateLinks={};a.fixed = []; a.wild = {}; a.snips = []; }
        for (const f of ia.fixed || []) { const i = a.fixed.findIndex(x => x.id === f.id); if (i < 0) a.fixed.push(f); else if (mode === 'over') a.fixed[i] = f; }
        a.wild ||= {}; for (const [id, w] of Object.entries(ia.wild || {})) if (!a.wild[id] || mode === 'over') a.wild[id] = w;
        a.snips ||= []; for (const s of ia.snips || []) { const i = a.snips.findIndex(x => x.id === s.id); if (i < 0) a.snips.push(s); else if (mode === 'over') a.snips[i] = s; }
        for(const project of ia.projects||[]){
            if(!project?.id||!project.gen||!Array.isArray(project.cast))continue;
            const data=p.files?.['projects/'+project.id+'.json'];if(!data)continue;
            const layers=JSON.parse(new TextDecoder().decode(data));
            if(!Array.isArray(layers.layers)||!layers.layers.every(l=>l.url?.startsWith('data:image/')))continue;
            const list=a.projects||=[];
            if(list.some(t=>t.id===project.id)){
                if(mode==='skip')continue;
                project.id=M.uid('art');project.name+=' (导入)';
            }
            await db.kvSet('art:'+project.id,layers);list.push(project);add++;
        }
        if(ia.brush && Array.isArray(ia.brush.palettes)){
            const palettes=a.brush?.palettes;
            if(palettes)for(const item of ia.brush.palettes)if(!palettes.some(p=>p.name===item.name&&String(p.colors)===String(item.colors)))palettes.push(item);
        }
        if (ia.ref && (mode !== 'skip' || !a.ref)) a.ref = structuredClone(ia.ref);
        if (ia.scene && (mode !== 'skip' || !a.scene?.t)) a.scene = structuredClone(ia.scene);
        if (Array.isArray(ia.cast)) a.cast = ia.cast.filter(k => (d.characters || {})[k]);
        if (Array.isArray(ia.castPins)) a.castPins = ia.castPins.filter(k => (d.characters || {})[k]);
        if (Array.isArray(ia.castRecent)) a.castRecent = ia.castRecent.filter(k => (d.characters || {})[k]);
        if (Array.isArray(ia.shareBlocked)) a.shareBlocked = [...new Set([...(a.shareBlocked || []), ...ia.shareBlocked])];
        if (ia.versions) { a.versions ||= {}; for (const [k, v] of Object.entries(ia.versions)) a.versions[k] ||= v; }
    }
    for (const [k, v] of Object.entries(inc)) if (!(k in d) && !['app','genders'].includes(k)) d[k] = v; // 不认识的字段原样留着
    if(sel.has('lib'))M.syncFixed(d,inc.templates);
    S.data = { ...d, ...M.normalizeData(structuredClone(d)), app: d.app };
    if(sel.has('lib'))renderLib();
    if(await db.saveData(S.data,{flush:true})===false)throw Error('导入保存失败，请检查存储空间'); afterDataChange();
    return `已导入：新增 ${add} 项${nImg ? `、${nImg} 张图` : ''}${absent?'，包内缺 '+absent+' 张':''}${failed?'，损坏 '+failed+' 张':''}`;
}
async function importPack(pack, name) {
    await db.backup(D(), '导入画师串包前');
    const d = D(); let strings = 0, images = 0, skipped = 0;
    const findUnit = u => { if (!u.text) { const a = M.findArtistByTag(d, u.tag); return a ? { type: 'artist', id: a.id } : null; } const norm = x => M.tokenize(x).map(t => t.text.toLowerCase() + '@' + t.weight).sort().join('|'); const want = norm(u.text); const g = Object.values(d.groups).find(g => norm(M.ticketString(d, { type: 'group', id: g.id })) === want); return g ? { type: 'group', id: g.id } : null; };
    toast(`正在导入 ${pack.items.length} 串`);
    for (const it of pack.items) {
        const text = String(it.text || '').trim(); if (!text) continue;
        const p = M.parseArtistString(text);
        const single = p.members.length === 1 && !p.extra && Math.abs(p.members[0].weight - 1) < 0.001;
        let ref = findUnit(single ? { tag: p.members[0].tag } : { text });
        if (!ref) { ref = M.createFromString(d, { name: String(it.name || '').slice(0, 40), text, note: it.note || '' }); if (ref) strings++; }
        if (!ref) continue;
        const item = M.resolveTicket(d, ref).item;
        if (pack.model && ref.type === 'group' && !item.model && /^nai-diffusion/.test(pack.model)) item.model = pack.model;
        if (it.collection) { let col = Object.values(d.collections).find(c => c.name === it.collection); if (!col) { const id = M.uid('c_'); col = d.collections[id] = { id, name: String(it.collection).slice(0, 20), createdAt: Date.now() }; } item.collections ||= []; if (!item.collections.includes(col.id)) item.collections.push(col.id); }
        for (const im of it.images || []) {
            const key = `${it.key || ''}:${im.template}:${im.seed}`;
            if (item.images.some(x => x.packKey === key)) { skipped++; continue; }
            try { const s = await db.putImage(im.data); item.images.push({ id: M.uid('i'), path: s.path, nsfw: !!im.nsfw, template: im.template || '', createdAt: Date.now(), packKey: key }); images++; } catch { /* 坏图跳过 */ }
        }
    }
    save({ flush: true }); renderLib(); renderGen();
    toast(`新增 ${strings} 串、${images} 张例图${skipped ? `，${skipped} 张以前导过` : ''}`);
}

// ── zip（不压缩，图片本身已经是压缩格式） ──
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = crcT[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
export function zip(files) {
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    for (const f of files) {
        const name = enc.encode(f.name), data = f.data, crc = crc32(data);
        const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
        parts.push(new Uint8Array(h.buffer), name, data);
        const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
        cen.push(new Uint8Array(c.buffer), name); off += 30 + name.length + data.length;
    }
    const size = cen.reduce((a, b) => a + b.length, 0);
    const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...cen, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
async function unzip(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('压缩包坏了');
    const count = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true); const out = {};
    for (let n = 0; n < count; n++) {
        const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), local = dv.getUint32(p + 42, true);
        const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)).replace(/\\/g,'/').replace(/^\.\//,''); p += 46 + nl + el + cl;
        const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true), data = u8.subarray(start, start + csize);
        out[name] = method === 0 ? data : method === 8 ? new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : null;
    }
    return out;
}
/** 导出全部：data.json（结构和酒馆版一样，APP 自己的设置在 app 里，key 去掉）+ images/ 原图 */
function projectPaths(p,change){
    if(p.gen?.palette?.path)p.gen.palette.path=change(p.gen.palette.path);
    if(p.ref?.path)p.ref.path=change(p.ref.path);
    for(const c of p.cast||[]){
        if(c.avatar)c.avatar=change(c.avatar);
        if(c.image)c.image=change(c.image);
        for(const o of [...(c.outfits||[]),...(c.clothes||[])])if(o.image)o.image=change(o.image);
    }
}
async function exportZip() {
    toast('在打包…', { icon: 'zip' });
    const d = D(), paths = new Set();
    for (const it of [...Object.values(d.groups), ...Object.values(d.artists)]) for (const i of it.images || []) paths.add(i.path);
    for (const h of d.history){paths.add(h.url);if(h.thumb)paths.add(h.thumb);if(h.recipe?.ref?.path)paths.add(h.recipe.ref.path);}
    for (const c of Object.values(d.characters || {})) { if (c.avatar) paths.add(c.avatar); if (c.image) paths.add(c.image); }
    for (const o of Object.values(d.outfits || {})) if (o.image) paths.add(o.image);
    for (const c of Object.values(d.characters || {})) for (const o of c.outfits || []) if (o.image) paths.add(o.image);
    for (const g of Object.values(d.charRefGroups || {})) for (const r of g.refs || []) if (r.path) paths.add(r.path);
    for (const b of d.comicStudio?.books || []) for (const pg of b.pages || []) for(const frame of [pg,...(pg.versions||[])])if(frame.image) paths.add(frame.image);
    for (const g of Object.values(d.vibeGroups || {})) for (const v of Array.isArray(g?.vibes)?g.vibes:[]) { if(!v)continue; if (v.path) paths.add(v.path); if (v.thumb) paths.add(v.thumb); }
    if (A().ref?.path) paths.add(A().ref.path);
    const out = structuredClone(d); if (out.app?.nai) { delete out.app.nai.naiKey; delete out.app.nai.naiSiteKey; } for (const a of out.options?.apis || []) a.key = ''; delete out.app?.trash;
    const files = [{ name: 'data.json', data: new TextEncoder().encode(JSON.stringify({ app: 'zhiku-app', version: VERSION, exportedAt: new Date().toISOString(), data: out })) }];
    for(const a of A().brush?.palettes||[])if(a.path)paths.add(a.path);
    for(const project of A().projects||[]){
        projectPaths(project,x=>{paths.add(x);return x;});
        const data=await db.kvGet('art:'+project.id);
        if(data)files.push({name:'projects/'+project.id+'.json',data:new TextEncoder().encode(JSON.stringify(data))});
    }
    for (const p of paths) { if (!String(p).startsWith('app:')) continue; try { const u = await db.imageDataUrl(p); const b = atob(u.split(',')[1]); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); files.push({ name: 'images/' + p.slice(4) + '.png', data: a }); } catch { /* 图丢了就跳过 */ } }
    await saveFile(`智库_${new Date().toISOString().slice(0, 10)}.zip`, zip(files));
    addLog({ kind: 'data', title: '全部导出', ok: true, detail: `${files.length - 1} 张图` });
}
