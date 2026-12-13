// 设置：NovelAI、AI 预设（预设 / 快捷修正 / 每个功能用哪个 / 接口）、数据（导入酒馆版、画师串包、导出、备份）、外观
import { $, $$, esc, S, D, A, save, toast, errText, onPage, push, back, ask, pick, menu, saveFile, dayLabel, fmtSize, M, db } from './ui.js';
import * as N from './lib/nai.js';
import * as AI from './lib/ai.js';
import { renderGen, showHero, applyTheme, VERSION } from './app.js';
import { renderLib } from './lib.js';

/** NovelAI 设置（字段名和酒馆版 piaoce_nai 一样），生图时参数面板的步数等会临时盖上去 */
export function naiCfg() { const a = A(); a.nai ||= {}; const o = { ...N.DEFAULTS, ...a.nai, ...(S.naiOver || {}) }; for (const [k, v] of Object.entries(N.DEFAULTS)) if (o[k] == null) o[k] = v; return o; }
const NA = () => (A().nai ||= {});

export function initSettings() {
    document.addEventListener('zk-import-data', openDataImport);
    onPage.settings = renderSettings; onPage['settings:back'] = renderSettings;
    onPage.nai = renderNai; onPage.preset = renderPreset; onPage['preset:back'] = renderPreset;
    onPage.pedit = id => renderPedit(id); onPage.apiEdit = id => renderApiEdit(id); onPage.data = renderData;
    $('#setList').onclick = async e => {
        const b = e.target.closest('[data-go]'); if (!b) return;
        if (b.dataset.go === 'theme') { const v = await pick('外观', [{ v: '', t: '跟着系统' }, { v: 'light', t: '浅色' }, { v: 'dark', t: '夜间' }], A().theme || ''); if (v === undefined) return; A().theme = v; save(); applyTheme(); renderSettings(); return; }
        push(b.dataset.go);
    };
    initPreset();
}
function renderSettings() {
    const s = NA(), api = AI.currentApi();
    const icons = {
        nai: '<path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20zM14 7l3 3"/>',
        preset: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
        data: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
        theme: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="9" r="1"/><circle cx="14" cy="7" r="1"/><circle cx="17" cy="12" r="1"/><path d="M12 21c-1-2 0-4 2-4h1"/>'
    };
    const rows = [
        ['nai', 'NovelAI', (s.naiMode === 'site' ? '第三方站点' : String(s.naiKey || '').trim() ? '已填 key' : '还没填 key') + '　' + modelShort(s.novelaimode || N.DEFAULTS.novelaimode)],
        ['preset', 'AI 预设', api ? `${api.name || '接口'}　${api.model || '没选模型'}` : '还没加接口'],
        ['data', '数据', ''],
        ['theme', '外观', { light: '浅色', dark: '夜间' }[A().theme] || '跟着系统'],
    ];
    $('#setList').innerHTML = rows.map(([k, t, v]) => `<button class="srow" data-go="${k}"><svg class="settings-icon" viewBox="0 0 24 24" aria-hidden="true">${icons[k]}</svg><span class="settings-label">${t}</span><span class="v">${esc(v)}</span><svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>`).join('');
}
const modelShort = m => (N.MODELS.find(x => x[0] === m)?.[1] || m).replace('NAI Diffusion ', 'NAI ');

// ═════ NovelAI ═════
const UCPS = [['Heavy', '重'], ['Light', '轻'], ['Human Focus', '人物'], ['Furry Focus', '兽人'], ['', '不加'], ['custom', '自己写']];
function renderNai() {
    const s = { ...N.DEFAULTS, ...NA() }, site = s.naiMode === 'site';
    const row = (k, t, v) => `<button class="srow" data-k="${k}"><span style="flex:1">${t}</span><span class="v">${esc(v)}</span><svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>`;
    const sw = (k, t, on) => `<button class="qf${on ? ' on' : ''}" data-sw="${k}"><span class="box"></span>${t}</button>`;
    $('#naiBody').innerHTML = `
      <div class="form">
        <div class="seg" id="naiMode"><button data-v="key" class="${site ? '' : 'on'}">自己的 key</button><button data-v="site" class="${site ? 'on' : ''}">第三方站点</button></div>
        ${site ? `<div class="fld"><label for="nSite">站点地址</label><input id="nSite" class="line" value="${esc(s.naiSite || '')}" placeholder="https://"></div><div class="fld"><label for="nSiteKey">站点 key</label><input id="nSiteKey" class="line" type="password" value="${esc(s.naiSiteKey || '')}"></div>`
            : `<div class="fld"><label for="nKey">NovelAI key</label><input id="nKey" class="line" type="password" autocomplete="off" value="${esc(s.naiKey || '')}" placeholder="pst-"></div>`}
        <div class="rowb"><span class="dim" id="nTestOut"></span><button class="sbtn" id="nTest">测试</button></div>
      </div>
      <div class="sec"><h2>出图</h2></div>
      <div class="card list">
        ${row('model', '模型', modelShort(s.novelaimode))}
        ${row('sampler', '采样', (N.SAMPLERS.find(x => x[0] === s.novelai_sampler)?.[1] || s.novelai_sampler).replace('（默认）', ''))}
        ${String(s.novelaimode).includes('diffusion-5') ? '' : row('schedule', '调度', s.Schedule)}
        ${row('ucp', '负面预设', UCPS.find(x => x[0] === String(s.UCP_novelai))?.[1] || s.UCP_novelai)}
      </div>
      <div class="form">
        ${String(s.UCP_novelai) === 'custom' ? `<div class="fld"><label for="nUcp">自己写的负面</label><textarea id="nUcp" class="line" rows="2">${esc(s.UCP_custom || '')}</textarea></div>` : ''}
        <div class="rowb gap12"><div class="fld" style="flex:1"><label for="nCfg">CFG</label><input id="nCfg" class="line" inputmode="decimal" value="${esc(s.nai3Scale)}"></div><div class="fld" style="flex:1"><label for="nRes">CFG 修正</label><input id="nRes" class="line" inputmode="decimal" value="${esc(s.cfg_rescale)}"></div><div class="fld" style="flex:1"><label for="nSeed">种子</label><input id="nSeed" class="line" inputmode="numeric" value="${esc(s.novelai_seed)}" placeholder="0 = 随机"></div></div>
      </div>
      <div class="list" style="margin-top:12px">${sw('aqt', '自动加质量词', String(s.AQT_novelai) !== '')}${sw('variety', '多样性加强', String(s.nai3Variety) === 'true')}${String(s.novelaimode).includes('4-5') ? sw('braces', '4.5 权重块太多时换成括号写法', String(s.v45Braces) !== 'false') : ''}</div>`;
    const set = (k, v) => { NA()[k] = v; save(); };
    const bind = (id, k) => $('#' + id)?.addEventListener('change', () => set(k, $('#' + id).value.trim()));
    bind('nKey', 'naiKey'); bind('nSite', 'naiSite'); bind('nSiteKey', 'naiSiteKey'); bind('nCfg', 'nai3Scale'); bind('nRes', 'cfg_rescale'); bind('nSeed', 'novelai_seed'); bind('nUcp', 'UCP_custom');
    $('#naiMode').onclick = e => { const b = e.target.closest('button'); if (!b) return; set('naiMode', b.dataset.v); renderNai(); };
    $('#nTest').onclick = async () => { $$('#naiBody input').forEach(i => i.dispatchEvent(new Event('change'))); const o = $('#nTestOut'); o.textContent = '在测…'; const r = await N.testConnection(); o.textContent = r.text; o.classList.toggle('ok', r.ok); };
    $('#naiBody').onclick = async e => {
        const w = e.target.closest('[data-sw]');
        if (w) { const k = w.dataset.sw, cur = w.classList.contains('on'); if (k === 'aqt') set('AQT_novelai', cur ? '' : 'on'); if (k === 'variety') set('nai3Variety', String(!cur)); if (k === 'braces') set('v45Braces', String(!cur)); w.classList.toggle('on', !cur); return; }
        const r = e.target.closest('[data-k]'); if (!r) return;
        const k = r.dataset.k; let v;
        if (k === 'model') { v = await pick('模型', N.MODELS.map(([v, t]) => ({ v, t })), s.novelaimode); if (v !== undefined) set('novelaimode', v); }
        if (k === 'sampler') { v = await pick('采样', N.SAMPLERS.map(([v, t]) => ({ v, t })), s.novelai_sampler); if (v !== undefined) set('novelai_sampler', v); }
        if (k === 'schedule') { v = await pick('调度', N.SCHEDULES.map(([v, t]) => ({ v, t })), s.Schedule); if (v !== undefined) set('Schedule', v); }
        if (k === 'ucp') { v = await pick('负面预设', UCPS.map(([v, t]) => ({ v, t })), String(s.UCP_novelai)); if (v !== undefined) set('UCP_novelai', v); }
        if (v !== undefined) { renderNai(); renderGen(); }
    };
}

// ═════ AI 预设 ═════
function presetIds() { return ['plain', ...Object.keys(AI.aiCfg().list)]; }
const pName = id => id === 'plain' ? '智库默认' : AI.aiCfg().list[id]?.name || id;
function renderPreset() {
    const c = AI.aiCfg();
    const usedBy = id => AI.AI_FNS.filter(([k]) => AI.presetFor(k) === id).length;
    $('#ptiles').innerHTML = presetIds().map(id => { const n = id === 'plain' ? 0 : (c.list[id].ents || []).filter(e => !e.ctx).length; const u = usedBy(id); return `<button class="card ptile" data-p="${esc(id)}"><b>${esc(pName(id))}</b><small class="sub" style="margin-top:4px">${id === 'plain' ? '只有智库的指令' : n + ' 条' + (c.list[id].from === 'tavern' ? '　酒馆' : '')}</small><small style="margin-top:auto;padding-top:8px">${u ? '在用 ' + u + ' 处' : '没在用'}</small></button>`; }).join('');
    $('#qfs').innerHTML = AI.QUICK_FIXES.map(([k, t]) => `<button class="qf${c.quick[k] ? ' on' : ''}" data-q="${k}"><span class="box"></span>${t}</button>`).join('');
    $('#fnList').innerHTML = AI.AI_FNS.map(([k, t]) => `<button class="srow" data-f="${k}"><span style="flex:1">${t}</span><span class="v">${esc(pName(AI.presetFor(k)))}</span><svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>`).join('');
    const apis = AI.apiProfiles(), cur = AI.currentApi();
    $('#apiList').innerHTML = apis.length ? apis.map(p => `<button class="srow" data-api="${esc(p.id)}"><span class="box${cur?.id === p.id ? ' on' : ''}" data-use="${esc(p.id)}"></span><span style="flex:1">${esc(p.name || '接口')}</span><span class="v">${esc(p.model || '没选模型')}</span><svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>`).join('') : '<p class="sub" style="padding:16px 0;margin:0">还没有接口，写成标签、认同人都要用</p>';
}
function initPreset() {
    $('#impPreset').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const id = AI.importPreset(JSON.parse(await f.text()), f.name); renderPreset(); toast('已导入 ' + pName(id)); } catch (er) { toast(errText(er)); } };
    $('#ptiles').onclick = e => { const b = e.target.closest('[data-p]'); if (b) push('pedit', b.dataset.p); };
    $('#qfs').onclick = e => { const b = e.target.closest('[data-q]'); if (!b) return; const q = AI.aiCfg().quick; q[b.dataset.q] = !q[b.dataset.q]; b.classList.toggle('on', q[b.dataset.q]); save(); };
    $('#fnList').onclick = async e => { const b = e.target.closest('[data-f]'); if (!b) return; const k = b.dataset.f; const v = await pick(AI.AI_FNS.find(x => x[0] === k)[1] + ' 用', presetIds().map(id => ({ v: id, t: pName(id) })), AI.presetFor(k)); if (v === undefined) return; const c = AI.aiCfg(); (c.fn[k] ||= {}).preset = v; save(); renderPreset(); };
    $('#apiList').onclick = e => { const u = e.target.closest('[data-use]'); if (u) { e.stopPropagation(); D().options.apiActive = u.dataset.use; save(); renderPreset(); toast('已换接口'); return; } const b = e.target.closest('[data-api]'); if (b) push('apiEdit', b.dataset.api); };
    $('#apiAdd').onclick = () => { const id = 'api_' + Date.now().toString(36); AI.apiProfiles().push({ id, name: '新接口', url: '', key: '', model: '' }); if (!AI.currentApi() || AI.apiProfiles().length === 1) D().options.apiActive = id; save(); push('apiEdit', id); };
    // 预设条目：开关、改内容、按住拖动排序
    $('#pEnts').addEventListener('click', async e => {
        const id = $('#pedit').dataset.id, p = AI.aiCfg().list[id];
        const ctx = e.target.closest('[data-ctx]');
        if (ctx) { const row = ctx.closest('.ctx-row') || ctx.closest('.ctx-group'); row.classList.toggle('open'); return; }
        const reset = e.target.closest('[data-reset]');
        if (reset) { AI.saveContext(id, reset.dataset.reset, null); renderPedit(id); toast('已恢复默认'); return; }
        const saveCtx = e.target.closest('[data-save-ctx]');
        if (saveCtx) { const row = saveCtx.closest('.ctx-row'); AI.saveContext(id, saveCtx.dataset.saveCtx, row.querySelector('textarea').value.trim()); renderPedit(id); toast('已保存'); return; }
        if (!p) return;
        const t = e.target.closest('[data-tog]'); if (t) { const en = p.ents[+t.dataset.tog]; en.on = !en.on; t.classList.toggle('on', en.on); save(); return; }
        const r = e.target.closest('[data-ed]'); if (r) { const en = p.ents[+r.dataset.ed]; if (en.ctx || en.mark) { toast(en.ctx ? '智库的指令和内容放在这一格' : '酒馆的占位条目，APP 里用不到'); return; } const v = await ask({ title: en.n, ok: '保存', input: en.t || '' }); if (v == null) return; en.t = v; save(); renderPedit(id); toast('已保存'); }
    });
    let fd = null; const L = $('#pEnts');
    L.addEventListener('pointerdown', e => { const h = e.target.closest('.hdl'); if (!h) return; fd = h.closest('.frow'); fd.classList.add('drag'); h.setPointerCapture(e.pointerId); });
    L.addEventListener('pointermove', e => { if (!fd) return; const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.frow'); if (el && el !== fd && el.parentElement === L) { const a = [...L.children]; L.insertBefore(fd, a.indexOf(fd) < a.indexOf(el) ? el.nextSibling : el); } });
    const end = () => { if (!fd) return; fd.classList.remove('drag'); const id = $('#pedit').dataset.id, p = AI.aiCfg().list[id]; const order = [...L.querySelectorAll(':scope > .frow')].map(r => +r.dataset.i); p.ents = [...p.ents.filter(e => e.ctx), ...order.map(i => p.ents[i])]; save(); fd = null; renderPedit(id); };
    L.addEventListener('pointerup', end); L.addEventListener('pointercancel', end);
    $('#pRename').onclick = async () => { const id = $('#pedit').dataset.id, p = AI.aiCfg().list[id]; if (!p) return; const v = await ask({ title: '改名', ok: '保存', input: p.name }); if (!v) return; p.name = v; save(); renderPedit(id); };
    $('#pDel').onclick = async () => { const id = $('#pedit').dataset.id, c = AI.aiCfg(); if (!(await ask({ title: `删除「${c.list[id].name}」？`, desc: '用着它的功能会改回智库默认', ok: '删除', danger: true }))) return; delete c.list[id]; for (const f of Object.values(c.fn)) if (f.preset === id) f.preset = 'plain'; save(); back(); toast('已删除'); };
}
function renderPedit(id) {
    const p = AI.aiCfg().list[id]; $('#pedit').dataset.id = id; $('#pTitle').textContent = p?.name || '智库默认';
    $('#pRename').hidden = $('#pDel').hidden = !p;
    const contexts = `<div class="ctx-group"><button class="srow" data-ctx="group"><span style="flex:1;text-align:left">上下文</span><span class="v">智库的指令</span></button><div class="ctx-items">${AI.AI_FNS.map(([fn, title]) => { const c = AI.contextFor(id, fn); return `<div class="ctx-row"><button class="srow" data-ctx="${fn}"><span style="flex:1;text-align:left">${esc(title)}</span><span class="v">${c.edited ? '改过' : '默认'}</span></button><div class="ctx-editor"><textarea class="line" rows="6" aria-label="${esc(title)}指令">${esc(c.main)}</textarea><p class="sub sm">输出格式 APP 要靠它读结果，不能改</p><div class="ctx-locked">${esc(c.format || '输出格式由 APP 固定')}</div><div class="rowe gap12"><button class="tb" data-reset="${fn}">恢复默认</button><button class="pbtn sm" data-save-ctx="${fn}">保存</button></div></div></div>`; }).join('')}</div></div>`;
    $('#pEnts').innerHTML = contexts + (p?.ents || []).filter(e => !e.ctx).map((e, i) => `<div class="frow" data-i="${p.ents.indexOf(e)}"><button class="tog${e.on ? ' on' : ''}" data-tog="${p.ents.indexOf(e)}" aria-label="${esc(e.n)}"><span class="box"></span></button><button style="flex:1;text-align:left" data-ed="${p.ents.indexOf(e)}"><div>${esc(e.n)}</div>${e.t ? `<div class="tg">${esc(String(e.t).slice(0, 120))}</div>` : ''}</button><span class="hdl" aria-label="按住拖动排序"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg></span></div>`).join('');
}
function renderApiEdit(id) {
    const p = AI.apiProfiles().find(x => x.id === id); if (!p) return;
    $('#apiForm').innerHTML = `
      <div class="fld"><label for="aName">名字</label><input id="aName" class="line" value="${esc(p.name || '')}"></div>
      <div class="fld"><label for="aUrl">地址</label><input id="aUrl" class="line" value="${esc(p.url || '')}" placeholder="https://api.deepseek.com/v1" inputmode="url"></div>
      <div class="fld"><label for="aKey">key</label><input id="aKey" class="line" type="password" autocomplete="off" value="${esc(p.key || '')}"></div>
      <div class="fld"><div class="rowb"><label for="aModel" class="sub sm">模型</label><button class="tb" id="aPull">拉取模型</button></div><input id="aModel" class="line" value="${esc(p.model || '')}"></div>
      <div class="rowb"><span class="dim" id="aOut"></span><button class="sbtn" id="aTest">测试</button></div>`;
    const sync = () => { p.name = $('#aName').value.trim() || '接口'; p.url = $('#aUrl').value.trim(); p.key = $('#aKey').value.trim(); p.model = $('#aModel').value.trim(); save(); };
    $$('#apiForm input').forEach(i => i.addEventListener('change', sync));
    $('#aPull').onclick = async () => { sync(); try { const list = await AI.listModels(p); const v = await pick('模型', list.map(m => ({ v: m, t: m })), p.model); if (v) { $('#aModel').value = v; sync(); } } catch (e) { toast(errText(e)); } };
    $('#aTest').onclick = async () => { sync(); const o = $('#aOut'); o.textContent = '在测…'; try { const r = await AI.testApi(AI.apiProfiles().find(x => x.id === id) && { url: p.url.replace(/\/+$/, ''), key: p.key, model: p.model }); o.textContent = '能用'; } catch (e) { o.textContent = errText(e); } };
    $('#apiDel').onclick = async () => { if (!(await ask({ title: `删除「${p.name}」？`, ok: '删除', danger: true }))) return; const o = D().options; o.apis = o.apis.filter(x => x.id !== id); if (o.apiActive === id) o.apiActive = o.apis[0]?.id || ''; save(); back(); toast('已删除'); };
}

// ═════ 数据 ═════
export function openDataImport() {
    const input=document.createElement('input');input.type='file';input.accept='.json,.zip,application/json,application/zip';input.multiple=true;input.style.display='none';document.body.append(input);
    input.onchange=async()=>{const files=[...input.files];input.remove();for(const file of files)await importFile(file);};
    input.click();
}
async function renderData() {
    const d = D(), bs = await db.listBackups(), use = await db.usage();
    $('#dataBody').innerHTML = `
      <div class="card list mt20">
        <label class="srow"><span style="flex:1">导入</span><span class="v">酒馆版导出的数据、画师串包、APP 的备份</span><input type="file" id="dImp" accept=".json,.zip,application/json,application/zip" multiple hidden></label>
        <button class="srow" id="dExp"><span style="flex:1">导出全部数据</span><span class="v">含图的 .zip</span></button>
        <button class="srow" id="dExpJ"><span style="flex:1">导出给酒馆版</span><span class="v">.json，不含图</span></button>
      </div>
      <div class="sec"><h2>酒馆地址</h2></div>
      <div class="form" style="padding-top:0"><div class="fld"><input id="dTav" class="line" value="${esc(A().tavernUrl || '')}" placeholder="酒馆版导进来的例图从这里拿，比如 http://192.168.1.5:8000" inputmode="url"></div></div>
      <div class="sec"><h2>自动备份</h2><span class="sub sm">占用 ${fmtSize(use)}</span></div>
      <div class="card list">${bs.length ? bs.map(b => `<button class="srow" data-b="${b.id}"><span style="flex:1">${dayLabel(b.at)} ${new Date(b.at).toTimeString().slice(0, 5)}</span><span class="v">${esc(b.reason)}　${fmtSize(b.size)}</span></button>`).join('') : '<p class="sub" style="padding:16px 0;margin:0">导入、恢复之前会自动备份一份</p>'}</div>
      <p class="sub sm" style="padding:16px 20px">画师串 ${Object.keys(d.groups).length}　单个画师 ${Object.keys(d.artists).length}　角色 ${Object.keys(d.characters || {}).length}　历史 ${d.history.length} 张</p>`;
    $('#dImp').onchange = async e => { const fs = [...e.target.files]; e.target.value = ''; for (const f of fs) await importFile(f); renderData(); };
    $('#dExp').onclick = () => exportZip().catch(e => toast(errText(e)));
    $('#dExpJ').onclick = () => saveFile(`画师库_${new Date().toISOString().slice(0, 10)}.json`, new Blob([JSON.stringify({ app: 'piaoce', exportedAt: new Date().toISOString(), data: tavernCopy() }, null, 2)], { type: 'application/json' })).catch(e => toast(errText(e)));
    $('#dTav').onchange = () => { A().tavernUrl = $('#dTav').value.trim(); db.setTavernBase(A().tavernUrl); save(); renderLib(); toast('已保存'); };
    $('#dataBody').onclick = async e => {
        const b = e.target.closest('[data-b]'); if (!b) return;
        if (!(await ask({ title: '恢复到这一份？', desc: '现在的数据会先备份一份', ok: '恢复' }))) return;
        const old = await db.readBackup(b.dataset.b); if (!old) { toast('这份备份读不出来'); return; }
        await db.backup(D(), '恢复前'); S.data = old; await db.saveData(S.data, { flush: true }); afterDataChange(); toast('已恢复'); renderData();
    };
}
function afterDataChange() { applyTheme(); db.setTavernBase(A().tavernUrl); renderGen(); renderLib(); showHero(); }
/** 给酒馆版的那份：去掉 APP 自己的设置 */
function tavernCopy() { const { app, ...rest } = D(); return rest; }

const LIB = ['artists', 'groups', 'collections', 'characters', 'outfits', 'vibeGroups', 'charRefGroups', 'blacklist', 'bindings'];
function fillMissing(to, from) {
    if (!to || !from || typeof to !== 'object' || typeof from !== 'object') return;
    for (const [key, value] of Object.entries(from)) {
        if (value == null || ['__proto__', 'prototype', 'constructor'].includes(key)) continue;
        const old = to[key];
        if (old == null || old === '' || (Array.isArray(old) && !old.length)) to[key] = structuredClone(value);
        else if (!Array.isArray(old) && !Array.isArray(value) && typeof old === 'object' && typeof value === 'object') fillMissing(old, value);
    }
}
/** 合并导入：保留本机改过的内容，补齐旧包里有而本机缺的字段和图片。 */
function mergeData(d, inc) {
    const n = { add: 0, imgs: 0 };
    for (const k of LIB) {
        const to = d[k] ||= {};
        for (const [id, it] of Object.entries(inc[k] || {})) {
            if (['__proto__', 'prototype', 'constructor'].includes(id)) continue;
            if (!to[id]) { to[id] = structuredClone(it); n.add++; continue; }
            if (Array.isArray(it?.images) && Array.isArray(to[id].images)) for (const im of it.images) if (!to[id].images.some(x => x.id === im.id || x.path === im.path)) { to[id].images.push(im); n.imgs++; }
            fillMissing(to[id], it);
        }
    }
    // 同一位画师两份（id 不同、写法一样）：交给 normalizeData 合并
    const seenH = new Set(d.history.map(h => h.id));
    for (const h of inc.history || []) if (!seenH.has(h.id)) { d.history.push(h); n.imgs++; }
    d.history.sort((a, b) => (b.at || 0) - (a.at || 0));
    for (const [k, v] of Object.entries(inc.templates || {})) d.templates[k] ||= v;
    const ai = AI.aiCfg(); for (const field of ['list', 'fn', 'markOn']) for (const [k, v] of Object.entries(inc.aiPresets?.[field] || {})) ai[field][k] ||= v;
    const o = d.options ||= {}; for (const [k, v] of Object.entries(inc.options || {})) if (!(k in o)) o[k] = v;
    if (Array.isArray(inc.options?.apis)) { o.apis ||= []; for (const a of inc.options.apis) if (!o.apis.some(x => x.id === a.id)) o.apis.push(a); }
    for (const [k, v] of Object.entries(inc)) if (!(k in d)) d[k] = v; // 不认识的字段原样留着
    if (!d.active && inc.active) d.active = inc.active;
    return n;
}
async function importFile(f) {
    try {
        if (/\.zip$/i.test(f.name) || (await f.slice(0, 2).text()) === 'PK') return await importZip(f);
        const j = JSON.parse(await f.text());
        if (j?.app === 'zhiku-pack') return await importPack(j, f.name);
        const inc = j?.data && (j.app === 'piaoce' || j.app === 'zhiku-app') ? j.data : j;
        if (!inc?.artists || !inc?.groups) throw new Error(`${f.name} 不是智库的数据`);
        await db.backup(D(), '导入前');
        const raw = structuredClone(inc);
        const r = mergeData(D(), M.normalizeData(structuredClone(raw)));
        for (const [k, v] of Object.entries(raw)) if (!(k in D())) D()[k] = v;
        S.data = { ...D(), ...M.normalizeData(structuredClone(D())), app: D().app };
        await db.saveData(S.data, { flush: true }); afterDataChange();
        toast(`已导入：新增 ${r.add} 项${r.imgs ? `、${r.imgs} 张图` : ''}`);
    } catch (e) { toast(errText(e)); }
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
        const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + el + cl;
        const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true), data = u8.subarray(start, start + csize);
        out[name] = method === 0 ? data : method === 8 ? new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : null;
    }
    return out;
}
/** 导出全部：data.json（结构和酒馆版一样）+ images/ 原图。图的路径写在 data.json 里，导回 APP 时一一对上 */
async function exportZip() {
    toast('在打包…');
    const d = D(), paths = new Set();
    // 角色、衣服、参考图等也在完整数据里；只收画师和历史会留下打不开的图片路径。
    walkAppImagePaths(d, p => paths.add(p));
    const files = [{ name: 'data.json', data: new TextEncoder().encode(JSON.stringify({ app: 'zhiku-app', version: VERSION, exportedAt: new Date().toISOString(), data: d })) }];
    for (const p of paths) { try { const u = await db.imageDataUrl(p); const b = atob(u.split(',')[1]); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); files.push({ name: 'images/' + p.slice(4) + '.bin', data: a }); } catch { /* 图丢了就跳过 */ } }
    await saveFile(`智库_${new Date().toISOString().slice(0, 10)}.zip`, zip(files));
}
function walkAppImagePaths(value, visit, seen = new WeakSet()) {
    if (!value || typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    for (const [key, child] of Object.entries(value)) {
        if (typeof child === 'string' && /^app:[A-Za-z0-9_-]+$/.test(child)) visit(child, value, key);
        else if (child && typeof child === 'object') walkAppImagePaths(child, visit, seen);
    }
}
async function importZip(f) {
    const all = await unzip(new Uint8Array(await f.arrayBuffer()));
    const dj = all['data.json']; if (!dj) throw new Error('压缩包里没有 data.json');
    const j = JSON.parse(new TextDecoder().decode(dj)); const inc = j.data || j;
    await db.backup(D(), '导入前');
    // 包里的图换成这台设备上的新路径
    const map = {};
    for (const [name, data] of Object.entries(all)) { const m = /^images\/([^/]+)\.(?:png|bin)$/.exec(name); if (!m || !data) continue; const mime = data[0] === 0x89 && data[1] === 0x50 ? 'image/png' : data[0] === 0xff && data[1] === 0xd8 ? 'image/jpeg' : data[0] === 0x52 && data[1] === 0x49 ? 'image/webp' : 'application/octet-stream'; map['app:' + m[1]] = (await db.putImage(new Blob([data], { type: mime }))).path; }
    const re = p => map[p] || p;
    walkAppImagePaths(inc, (p, parent, key) => { parent[key] = re(p); });
    const r = mergeData(D(), M.normalizeData(structuredClone(inc)));
    if (inc.app && !D().app?.nai?.naiKey) D().app = { ...inc.app, ...D().app, nai: { ...(inc.app.nai || {}), ...(D().app?.nai || {}) } };
    S.data = { ...D(), ...M.normalizeData(structuredClone(D())), app: D().app };
    await db.saveData(S.data, { flush: true }); afterDataChange();
    toast(`已导入：新增 ${r.add} 项、${Object.keys(map).length} 张图`);
}
