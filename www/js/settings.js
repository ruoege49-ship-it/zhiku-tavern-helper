// 设置：NovelAI、AI 预设（预设 / 快捷修正 / 每个功能用哪个 / 接口）、数据（导入酒馆版、画师串包、导出、备份）、外观
import { $, $$, esc, S, D, A, save, toast, errText, onPage, push, back, ask, pick, menu, saveFile, dayLabel, fmtSize, M, db } from './ui.js';
import * as N from './lib/nai.js';
import * as AI from './lib/ai.js';
import { renderGen, showHero, applyTheme, VERSION } from './app.js';
import { renderLib } from './lib.js';
import { addLog, listLogs, clearLogs } from './lib/log.js';
import { extras, restoreTrash, unblock, expireTrash } from './lib/extras.js';
import { setActive } from './lib.js';
import { importCode, openCodeScanner, shareItem } from './code-share.js';
import { openBlock } from './block-ui.js';

/** NovelAI 设置（字段名和酒馆版 piaoce_nai 一样），生图时参数面板的步数等会临时盖上去 */
export function naiCfg() { const a = A(); a.nai ||= {}; const o = { ...N.DEFAULTS, ...a.nai, ...(S.naiOver || {}) }; for (const [k, v] of Object.entries(N.DEFAULTS)) if (o[k] == null) o[k] = v; return o; }
const NA = () => (A().nai ||= {});

export function initSettings() {
    document.addEventListener('zk-import-data', openDataImport);
    onPage.settings = renderSettings; onPage['settings:back'] = renderSettings;
    onPage.nai = renderNai; onPage.preset = renderPreset; onPage['preset:back'] = renderPreset;
    onPage.pedit = id => renderPedit(id); onPage.apiEdit = id => renderApiEdit(id); onPage.data = renderData;
    onPage.dataImport = renderDataImport; onPage.log = renderLog;
    onPage.blacklist = renderBlacklist; onPage.trash = renderTrash;
    $('#setList').onclick = async e => {
        const b = e.target.closest('[data-go]'); if (!b) return;
        if (b.dataset.go === 'theme') { const v = await pick('外观', [{ v: '', t: '跟着系统' }, { v: 'light', t: '浅色' }, { v: 'dark', t: '夜间' }], A().theme || ''); if (v === undefined) return; A().theme = v; save(); applyTheme(); renderSettings(); return; }
        push(b.dataset.go);
    };
    initPreset(); initDataActions(); initLogActions(); initExtrasPages();
    cleanupExpired().catch(e => console.warn('[智库] 回收站清理失败', e));
    const backupIfDue = () => checkAutoBackup().catch(e => { console.warn('[智库] 自动备份失败', e); addLog('数据','自动备份失败',{},true); });
    backupIfDue();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) backupIfDue(); });
    setInterval(backupIfDue, 3600000);
}
function renderSettings() {
    const s = NA(), api = AI.currentApi();
    const icons = {
        nai: '<path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20zM14 7l3 3"/>',
        preset: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
        data: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
        theme: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="9" r="1"/><circle cx="14" cy="7" r="1"/><circle cx="17" cy="12" r="1"/><path d="M12 21c-1-2 0-4 2-4h1"/>',
        log: '<path d="M7 4h10l3 3v13H4V4h3zM8 11h8M8 15h6"/>',
        blacklist: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>',
        trash: '<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/>'
    };
    const rows = [
        ['nai', 'NovelAI', s.naiMode === 'site' ? '第三方站点' : String(s.naiKey || '').trim() ? '已填 key' : '还没填 key'],
        ['preset', 'AI 预设', api?.name || '还没加接口'],
        ['data', '数据', ''],
        ['log', '日志', ''],
        ['blacklist', '黑名单', ''],
        ['trash', '回收站', ''],
        ['theme', '外观', { light: '浅色', dark: '夜间' }[A().theme] || '跟着系统'],
    ];
    $('#setList').innerHTML = rows.map(([k, t, v]) => `<button class="srow" data-go="${k}"><svg class="settings-icon" viewBox="0 0 24 24" aria-hidden="true">${icons[k]}</svg><span class="settings-label">${t}</span><span class="v">${esc(v)}</span><svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>`).join('');
    listLogs().then(rows => { const el = $('#setList [data-go="log"] .v'); const n = rows.filter(x => x.error).length; if (el) el.textContent = n ? `${n} 条出错` : ''; });
}

let blackKind = 'group', trashKind = 'all';
function initExtrasPages() {
    $('#blackAdd').onclick = async () => { const v=await ask({title:'拉黑标签',input:'',placeholder:'输入标签',ok:'继续'});if(!v)return;openBlock('tag',v.trim(),v.trim(),renderBlacklist); };
    $('#blackTabs').onclick = e => { const b = e.target.closest('[data-kind]'); if (!b) return; blackKind = b.dataset.kind; renderBlacklist(); };
    $('#trashTabs').onclick = e => { const b = e.target.closest('[data-kind]'); if (!b) return; trashKind = b.dataset.kind; renderTrash(); };
    $('#blackBody').onclick = e => {
        const b = e.target.closest('[data-unblock],[data-use]'); if (!b) return;
        const [type, id] = b.dataset.unblock?.split(':') || b.dataset.use?.split(':') || [];
        if (b.dataset.use) { if (type === 'group' || type === 'artist') { setActive({ type, id }); back(); } return; }
        const row = structuredClone(extras(D()).blocked[`${type}:${id}`]);
        unblock(D(), type, id); save(); renderBlacklist(); renderLib();
        toast('已解除', () => { extras(D()).blocked[`${type}:${id}`] = row; save(); renderBlacklist(); renderLib(); });
    };
    $('#trashBody').onclick = async e => {
        const b = e.target.closest('[data-restore],[data-erase]'); if (!b) return;
        const id = b.dataset.restore || b.dataset.erase, row = extras(D()).trash.find(x => x.id === id);
        if (!row) return;
        if (b.dataset.erase) { if (!(await ask({ title: `彻底删除「${row.name}」？`, ok: '彻底删除', danger: true }))) return; restoreTrash(D(), id); await purgeTrashImage(row); }
        else { const removed = restoreTrash(D(), id); restoreDeleted(removed); }
        save(); renderTrash(); renderLib();
        toast(b.dataset.erase ? '已彻底删除' : '已恢复');
    };
    $('#trashClear').onclick = async () => { if (!(await ask({ title: '清空回收站？', desc: '清空后无法恢复', ok: '清空', danger: true }))) return; const old=[...A().trash]; A().trash = []; for(const row of old) await purgeTrashImage(row); save(); renderTrash(); toast('已清空'); };
}
function restoreDeleted(row) {
    if (row.type === 'image') {
        if (Array.isArray(row.value)) D().history.unshift(...row.value);
        else if (row.value?.owner) {
            const owner = row.value.owner.type === 'group' ? D().groups[row.value.owner.id] : D().artists[row.value.owner.id];
            if (owner) owner.images.push(row.value.image);
        }
    } else if (row.type === 'fixed' || row.type === 'random') (A()[row.type === 'fixed' ? 'fixed' : 'randomCards'] ||= []).push(row.value);
    else if (row.type === 'outfit') D().outfits[row.sourceId] = row.value;
    else if (row.type === 'character') D().characters[row.sourceId] = row.value;
    else if (row.type === 'artist') { D().artists[row.sourceId] = row.value.item || row.value; for (const m of row.value.memberships || []) if (D().groups[m.id]) D().groups[m.id].members = m.members; }
    else if (row.type === 'group') D().groups[row.sourceId] = row.value;
}
async function cleanupExpired() {
    const expired = expireTrash(D(), A().trashDays || 7);
    if (!expired.length) return;
    for (const row of expired) await purgeTrashImage(row);
    save();
}
async function purgeTrashImage(row) {
    const kept = new Set(), paths = new Set();
    walkAppImagePaths(D(), path => kept.add(path));
    walkAppImagePaths(row.value, path => paths.add(path));
    for (const path of paths) if (!kept.has(path)) await db.deleteImage(path);
}
function renderBlacklist() {
    const rows = Object.values(extras(D()).blocked);
    $$('#blackTabs [data-kind]').forEach(b => { const k = b.dataset.kind; b.classList.toggle('on', k === blackKind); b.textContent = `${{group:'画师串',artist:'画师',tag:'标签',author:'作者'}[k]} ${rows.filter(x => x.type === k).length}`; });
    const chosen = rows.filter(x => x.type === blackKind);
    $('#blackAdd').hidden = blackKind !== 'tag';
    $('#blackBody').innerHTML = chosen.length ? `<div class="card list mt20">${chosen.map(x => `<div class="extra-swipe"><div class="srow extra-row"><i class="extra-thumb" data-thumb="${esc(['group','artist'].includes(x.type) ? M.ticketCover(D(),{type:x.type,id:x.id})?.path || '' : '')}"></i><span class="settings-label">${esc(x.name)}</span><small class="sub">${esc([...x.reasons, x.note].filter(Boolean).join('、'))}</small>${x.type === 'group' || x.type === 'artist' ? `<button class="tb" data-use="${esc(x.type + ':' + x.id)}">生图</button>` : ''}</div><button class="swipe-action" data-unblock="${esc(x.type + ':' + x.id)}">解除</button></div>`).join('')}</div>` : '<p class="empty">这里还没有拉黑的内容</p>';
    paintExtraThumbs($('#blackBody')); setupSwipe($('#blackBody'));
}
function renderTrash() {
    const days = +A().trashDays || 7;
    $$('#trashTabs [data-kind]').forEach(b => b.classList.toggle('on', b.dataset.kind === trashKind));
    const rows = extras(D()).trash.filter(x => trashKind === 'all' || x.type === trashKind);
    const section = (title,list) => list.length ? `<div class="sec"><h2>${title}</h2></div><div class="card list">${list.map(x => {
        const path = x.type === 'image' ? (Array.isArray(x.value) ? x.value[0]?.url : x.value?.image?.path) : x.value?.images?.[0]?.path || x.value?.item?.images?.[0]?.path || x.value?.avatar || x.value?.image || '';
        return `<div class="extra-swipe"><div class="srow extra-row"><i class="extra-thumb" data-thumb="${esc(path)}"></i><span class="settings-label">${esc(x.name)}</span><small class="sub">${esc({group:'画师串',artist:'画师',character:'角色',outfit:'衣服',image:'图',fixed:'固定词',random:'词卡'}[x.type] || x.type)}　剩 ${Math.max(1, Math.ceil((x.at + days * 86400000 - Date.now()) / 86400000))} 天</small><button class="tb" data-restore="${esc(x.id)}">恢复</button></div><button class="swipe-action" data-erase="${esc(x.id)}">彻底删除</button></div>`;
    }).join('')}</div>` : '';
    const today = new Date().toDateString();
    $('#trashBody').innerHTML = `<button class="srow mt20" id="trashRetention"><span class="settings-label">保留时间</span><span class="v">${days} 天</span></button>` +
        (rows.length ? section('今天删的',rows.filter(x => new Date(x.at).toDateString() === today)) + section('更早',rows.filter(x => new Date(x.at).toDateString() !== today)) : '<p class="empty">回收站是空的</p>');
    paintExtraThumbs($('#trashBody')); setupSwipe($('#trashBody'));
    $('#trashRetention').onclick = async () => { const v = await pick('保留时间', [3, 7, 30].map(n => ({ v:n, t:`${n} 天` })), days); if (v == null) return; A().trashDays = v; await cleanupExpired(); save(); renderTrash(); };
}
function paintExtraThumbs(root) {
    for (const el of root.querySelectorAll('[data-thumb]')) if (el.dataset.thumb) db.thumbUrl(el.dataset.thumb).then(t=>{if(t.url)el.style.backgroundImage=`url("${t.url}")`;}).catch(()=>{});
}
function setupSwipe(root) {
    for(const el of root.querySelectorAll('.extra-swipe')) {
        let x=0;
        el.onpointerdown=e=>{x=e.clientX;};
        el.onpointerup=e=>{const dx=e.clientX-x;if(dx < -35)el.classList.add('swiped');if(dx > 35)el.classList.remove('swiped');};
    }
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
        ${row('retry', '失败自动重试', (+s.appRetryCount || 0) ? `${s.appRetryCount} 次` : '关')}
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
        if (e.target.closest('[data-k="retry"]')) { const v = await pick('失败自动重试', [0,1,2,3].map(n => ({v:n,t:n ? `${n} 次` : '关'})), +NA().appRetryCount || 0); if (v !== undefined) { set('appRetryCount', v); renderNai(); } return; }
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
    $('#ptiles').innerHTML = presetIds().map(id => `<button class="card ptile" data-p="${esc(id)}"><b>${esc(pName(id))}</b></button>`).join('');
    $('#qfs').innerHTML = AI.QUICK_FIXES.map(([k, t]) => `<button class="qf${c.quick[k] ? ' on' : ''}" data-q="${k}"><span class="box"></span>${t}</button>`).join('');
    $('#fnList').innerHTML = AI.AI_FNS.map(([k, t]) => `<button class="srow" data-f="${k}"><span style="flex:1">${t}</span><span class="v">${esc(pName(AI.presetFor(k)))}</span><svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>`).join('');
    const apis = AI.apiProfiles(), cur = AI.currentApi();
    $('#apiList').innerHTML = apis.length ? apis.map(p => `<button class="srow" data-api="${esc(p.id)}"><span class="box${cur?.id === p.id ? ' on' : ''}" data-use="${esc(p.id)}"></span><span style="flex:1">${esc(p.name || '接口')}</span><svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>`).join('') : '<p class="sub" style="padding:16px 0;margin:0">还没有接口</p>';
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
    $('#pShare').onclick = () => shareItem('preset', $('#pedit').dataset.id);
    $('#pDel').onclick = async () => { const id = $('#pedit').dataset.id, c = AI.aiCfg(); if (!(await ask({ title: `删除「${c.list[id].name}」？`, desc: '用着它的功能会改回智库默认', ok: '删除', danger: true }))) return; delete c.list[id]; for (const f of Object.values(c.fn)) if (f.preset === id) f.preset = 'plain'; save(); back(); toast('已删除'); };
}
function renderPedit(id) {
    const p = AI.aiCfg().list[id]; $('#pedit').dataset.id = id; $('#pTitle').textContent = p?.name || '智库默认';
    $('#pRename').hidden = $('#pDel').hidden = $('#pShare').hidden = !p;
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
    input.onchange=async()=>{const files=[...input.files];input.remove();for(const file of files)await prepareImport(file);};
    input.click();
}
const dataIcon = path => `<svg class="settings-icon" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
const DATA_ICONS = {
    import: '<path d="M12 4v12m-5-5 5 5 5-5M5 20h14"/>',
    clipboard: '<rect x="5" y="5" width="14" height="17" rx="2"/><path d="M9 5V3h6v2M9 11h6M9 15h6"/>',
    export: '<path d="M12 16V4m-5 5 5-5 5 5M5 20h14"/>',
    backup: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    count: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/>',
    clear: '<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/>'
};
const dataRow = (action, title, value = '', icon = 'count', extra = '') => `<button class="srow${icon === 'clear' ? ' danger' : ''}" data-action="${action}">${dataIcon(DATA_ICONS[icon])}<span class="settings-label">${title}</span><span class="v">${esc(value)}</span><svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>${extra}</button>`;
async function renderData() {
    const d = D(), bs = await db.listBackups(), use = await db.usage();
    const n = x => Object.keys(x || {}).length;
    $('#dataBody').innerHTML = `
      <div class="sec"><h2>导入</h2></div><div class="card list">
        ${dataRow('file', '从文件导入', '', 'import')}
        ${dataRow('tavern', '从酒馆智库导入', '', 'import')}
        ${dataRow('clip', '从剪贴板导入', '', 'clipboard')}
        ${dataRow('qr', '从二维码导入', '', 'import')}
      </div>
      <div class="sec"><h2>导出</h2></div><div class="card list">
        ${dataRow('all', '全部导出', fmtSize(use), 'export')}
        ${dataRow('text', '只导出设置和文字', '', 'export')}
      </div>
      <div class="sec"><h2>备份</h2></div><div class="card list">
        ${dataRow('auto', '自动备份', { daily:'每天', weekly:'每周', off:'关' }[A().backupInterval || 'daily'], 'backup')}
        ${dataRow('restore', '从备份恢复', `${bs.length} 份`, 'backup')}
      </div>
      <div class="sec"><h2>占用</h2></div><div class="card list">
        ${dataRow('stats', '出过的图', `${d.history.length} 张`, 'count')}
        ${dataRow('stats', '画师串', `${n(d.groups)} 个`, 'count')}
        ${dataRow('stats', '角色', `${n(d.characters)} 个`, 'count')}
        ${dataRow('stats', '词卡', `${(A().fixed || []).length + (A().randomCards || []).length} 张`, 'count')}
        ${dataRow('clearThumb', '清空缩略图缓存', '', 'clear')}
      </div>
      <div class="sec"><h2>酒馆图片</h2></div><div class="card list">${dataRow('tavernUrl', '酒馆地址', A().tavernUrl || '未填写', 'import')}</div>
      <input type="file" id="dImp" accept=".json,.zip,application/json,application/zip" hidden>`;
    $('#dImp').onchange = async e => { const files = [...e.target.files]; e.target.value = ''; for (const f of files) await prepareImport(f); };
}
let pendingImport = null;
const IMPORT_CATS = [
    ['groups', '画师串'], ['characters', '角色'], ['fixed', '固定词'], ['random', '随机词卡'], ['snippets', '常用片段'], ['history', '出过的图'], ['apis', '接口和预设']
];
const asCount = x => Array.isArray(x) ? x.length : Object.keys(x || {}).length;
function importCounts(inc, type) {
    if (type === 'pack') return { groups: inc.items?.length || 0, characters: 0, fixed: 0, random: 0, snippets: 0, history: 0, apis: 0 };
    if (type === 'clip') return { groups: inc.length, characters: 0, fixed: 0, random: 0, snippets: 0, history: 0, apis: 0 };
    return {
        groups: asCount(inc.groups) + asCount(inc.artists), characters: asCount(inc.characters) + asCount(inc.outfits),
        fixed: asCount(inc.app?.fixed), random: asCount(inc.app?.randomCards), snippets: asCount(inc.app?.snippets), history: asCount(inc.history),
        apis: asCount(inc.options?.apis) + asCount(inc.aiPresets?.list)
    };
}
async function prepareImport(file) {
    try {
        let data, type = 'data', images = null;
        if (/\.zip$/i.test(file.name) || (await file.slice(0, 2).text()) === 'PK') {
            images = await unzip(new Uint8Array(await file.arrayBuffer()));
            if (!images['data.json']) throw new Error('压缩包里没有 data.json');
            const j = JSON.parse(new TextDecoder().decode(images['data.json'])); data = j.data || j;
        } else {
            const j = JSON.parse(await file.text());
            if (j?.app === 'zhiku-pack') { data = j; type = 'pack'; }
            else data = j?.data && (j.app === 'piaoce' || j.app === 'zhiku-app') ? j.data : j;
        }
        if (type === 'data' && (!data || typeof data !== 'object' || !data.groups && !data.artists)) throw new Error('这不是智库数据');
        pendingImport = { name: file.name, data, type, images, mode: 'skip', selected: new Set(IMPORT_CATS.map(x => x[0])), counts: importCounts(data, type) };
        push('dataImport');
    } catch (e) { addLog('数据', '解析导入文件失败', { reason: errText(e) }, true); toast(errText(e)); }
}
function renderDataImport() {
    const p = pendingImport; if (!p) { back(); return; }
    const total = [...p.selected].reduce((n, k) => n + (p.counts[k] || 0), 0);
    $('#dataImportBody').innerHTML = `
      <div class="seg import-modes" id="importModes"><button data-mode="skip" class="${p.mode === 'skip' ? 'on' : ''}">合并／同名跳过</button><button data-mode="overwrite" class="${p.mode === 'overwrite' ? 'on' : ''}">合并／同名覆盖</button><button data-mode="replace" class="${p.mode === 'replace' ? 'on' : ''}">全部替换</button></div>
      <div class="sec"><h2>${esc(p.name)}</h2></div><div class="card list">
      ${IMPORT_CATS.map(([k,t]) => `<button class="srow import-cat" data-cat="${k}"><span class="box${p.selected.has(k) ? ' on' : ''}"></span><span class="settings-label">${t}</span><span class="v">${p.counts[k] || 0} 项</span></button>`).join('')}
      </div><div class="import-note">接口的 key 不会导入</div>`;
    $('#dataImportGo').textContent = `导入 ${total} 项`;
    $('#dataImportGo').disabled = total === 0;
}
function cleanImportedKeys(inc) {
    inc.options ||= {};
    inc.options.apis = (inc.options.apis || []).map(x => ({ ...x, key: '' }));
    if (inc.app?.nai) { inc.app.nai.naiKey = ''; inc.app.nai.naiSiteKey = ''; }
    return inc;
}
function mergeMap(to, from, mode, nameKey = 'name') {
    const ids = {};
    for (const [id, item] of Object.entries(from || {})) {
        if (['__proto__','constructor','prototype'].includes(id)) continue;
        const same = Object.entries(to).find(([k,v]) => k === id || item?.[nameKey] && v?.[nameKey] === item[nameKey]);
        if (same && mode === 'skip') { ids[id] = same[0]; continue; }
        const key = same?.[0] || id;
        to[key] = { ...structuredClone(item), id: key };
        ids[id] = key;
    }
    return ids;
}
async function applyPendingImport() {
    const p = pendingImport; if (!p) return;
    const chosen = p.selected; if (![...chosen].some(k => p.counts[k])) return;
    if (p.mode === 'replace' && !(await ask({ title: '全部替换选中的数据？', desc: '会先保存一份备份，原有同类内容将被替换', ok: '确认替换', danger: true }))) return;
    $('#dataImportGo').disabled = true;
    try {
        await db.backup(D(), '导入前');
        if (p.type === 'pack') {
            if (chosen.has('groups')) await importPack(p.data, p.name, false);
        } else if (p.type === 'clip') {
            if (chosen.has('groups')) for (const line of p.data) M.createFromString(D(), { name: line.slice(0, 20), text: line });
            await db.saveData(D(), { flush: true });
        } else {
            const inc = cleanImportedKeys(structuredClone(p.data));
            if (p.images) {
                const map = {};
                for (const [name, bytes] of Object.entries(p.images)) {
                    const m = /^images\/([^/]+)\.(?:png|bin)$/.exec(name); if (!m || !bytes) continue;
                    const mime = bytes[0] === 0x89 ? 'image/png' : bytes[0] === 0xff ? 'image/jpeg' : 'image/webp';
                    map['app:' + m[1]] = (await db.putImage(new Blob([bytes], { type: mime }))).path;
                }
                walkAppImagePaths(inc, (path, parent, key) => { parent[key] = map[path] || path; });
            }
            const out = structuredClone(D()), mode = p.mode;
            const maps = chosen.has('groups') ? [['artists','tag'],['groups','name'],['collections','name']] : [];
            if (chosen.has('characters')) maps.push(['characters','name'],['outfits','name'],['vibeGroups','name'],['charRefGroups','name']);
            let artistIds = {};
            for (const [key,nk] of maps) {
                out[key] ||= {};
                if (key === 'groups' && Object.keys(artistIds).length) {
                    for (const g of Object.values(inc.groups || {})) for (const m of g.members || []) if (artistIds[m.artistId]) m.artistId = artistIds[m.artistId];
                }
                if (mode === 'replace') out[key] = structuredClone(inc[key] || {});
                else { const ids = mergeMap(out[key], inc[key], mode, nk); if (key === 'artists') artistIds = ids; }
            }
            if (chosen.has('groups')) { if (mode === 'replace') out.templates = structuredClone(inc.templates || {}); else Object.assign(out.templates ||= {}, inc.templates || {}); }
            if (chosen.has('history')) { const rows = inc.history || []; out.history = mode === 'replace' ? structuredClone(rows) : [...(out.history || []), ...rows.filter(x => !(out.history || []).some(y => y.id === x.id))]; }
            out.app ||= {};
            for (const [cat,key] of [['fixed','fixed'],['random','randomCards'],['snippets','snippets']]) if (chosen.has(cat)) {
                const rows = inc.app?.[key] || [], old = out.app[key] || [];
                out.app[key] = mode === 'replace' ? structuredClone(rows) : [...old, ...rows.filter(x => !old.some(y => y.id === x.id || y.n && y.n === x.n))];
            }
            if (chosen.has('apis')) {
                out.options ||= {}; const old = out.options.apis || [], incoming = inc.options?.apis || [];
                out.options.apis = mode === 'replace' ? incoming : [...old, ...incoming.filter(x => !old.some(y => y.id === x.id || y.name === x.name))];
                out.aiPresets ||= { list:{}, fn:{}, markOn:{} };
                for (const key of ['list','fn','markOn']) { out.aiPresets[key] ||= {}; if (mode === 'replace') out.aiPresets[key] = structuredClone(inc.aiPresets?.[key] || {}); else Object.assign(out.aiPresets[key], inc.aiPresets?.[key] || {}); }
            }
            S.data = { ...out, ...M.normalizeData(structuredClone(out)), app: out.app };
            await db.saveData(S.data, { flush: true });
        }
        addLog('数据', '导入完成', { reason: p.name });
        pendingImport = null; back(); afterDataChange(); renderData(); toast('已导入');
    } catch (e) { addLog('数据', '导入失败', { reason: errText(e) }, true); toast(errText(e)); $('#dataImportGo').disabled = false; }
}
function initDataActions() {
    $('#dataBody').onclick = async e => {
        const b = e.target.closest('[data-action]'); if (!b) return;
        try {
            switch (b.dataset.action) {
                case 'file': case 'tavern': $('#dImp').click(); break;
                case 'qr': openCodeScanner(); break;
                case 'clip': {
                    let text; try { text = await navigator.clipboard.readText(); } catch { text = await ask({ title: '粘贴画师串或数据', input: '', ok: '继续' }); }
                    if (!text?.trim()) return;
                    if (text.includes('智库口令 #ZK2 ')) await importCode(text);
                    else if (text.trim().startsWith('{')) await prepareImport(new File([text], '剪贴板.json', { type: 'application/json' }));
                    else { const lines = text.split(/\r?\n/).map(x => x.trim()).filter(Boolean); pendingImport = { name:'剪贴板', type:'clip', data:lines, mode:'skip', selected:new Set(['groups']), counts:importCounts(lines,'clip') }; push('dataImport'); }
                    break;
                }
                case 'all': await exportZip(); addLog('数据', '导出全部'); break;
                case 'text': {
                    const copy = structuredClone(D()); copy.history = []; walkAppImagePaths(copy, (_p, parent, key) => { parent[key] = ''; }); cleanImportedKeys(copy);
                    await saveFile(`智库文字_${new Date().toISOString().slice(0,10)}.json`, new Blob([JSON.stringify({ app:'zhiku-app', data:copy })], { type:'application/json' })); addLog('数据','导出设置和文字'); break;
                }
                case 'auto': {
                    const v = await pick('自动备份', [{v:'daily',t:'每天'},{v:'weekly',t:'每周'},{v:'off',t:'关'}], A().backupInterval || 'daily');
                    if (v !== undefined) { A().backupInterval = v; save(); checkAutoBackup(); renderData(); } break;
                }
                case 'restore': {
                    const bs = await db.listBackups(); if (!bs.length) { toast('还没有备份'); break; }
                    const id = await pick('从备份恢复', bs.map(x => ({v:x.id,t:`${dayLabel(x.at)} ${new Date(x.at).toTimeString().slice(0,5)}　${x.reason}`})));
                    if (!id || !(await ask({title:'恢复这份备份？',desc:'当前数据会先备份',ok:'恢复'}))) break;
                    const old = await db.readBackup(id); if (!old) throw new Error('备份读不出来');
                    await db.backup(D(),'恢复前'); S.data=old; await db.saveData(S.data,{flush:true}); afterDataChange(); renderData(); addLog('数据','恢复备份'); toast('已恢复'); break;
                }
                case 'clearThumb': {
                    if (!(await ask({title:'清空缩略图缓存？',desc:'原图和数据不会删除',ok:'继续',danger:true}))) break;
                    if (!(await ask({title:'再次确认清空缩略图？',ok:'清空',danger:true}))) break;
                    await db.clearThumbCache(); renderLib(); renderData(); addLog('数据','清空缩略图缓存'); toast('已清空'); break;
                }
                case 'tavernUrl': {
                    const v = await ask({ title:'酒馆地址', input:A().tavernUrl || '', placeholder:'http://192.168.1.5:8000', ok:'保存' });
                    if (v != null) { A().tavernUrl=v; db.setTavernBase(v); save(); renderData(); } break;
                }
            }
        } catch (error) { addLog('数据', '数据操作失败', { reason:errText(error) }, true); toast(errText(error)); }
    };
    $('#dataImportBody').onclick = e => {
        const mode = e.target.closest('[data-mode]'); if (mode) { pendingImport.mode = mode.dataset.mode; renderDataImport(); return; }
        const cat = e.target.closest('[data-cat]'); if (cat) { const k = cat.dataset.cat; pendingImport.selected.has(k) ? pendingImport.selected.delete(k) : pendingImport.selected.add(k); renderDataImport(); }
    };
    $('#dataImportGo').onclick = applyPendingImport;
}
async function checkAutoBackup() {
    if (!S.data) return;
    const mode = A().backupInterval || 'daily'; if (mode === 'off') return;
    const now = Date.now(), last = Number(await db.kvGet('last-auto-backup') || 0);
    if (now - last < (mode === 'weekly' ? 7 : 1) * 86400000) return;
    await db.backup(D(), '自动备份'); await db.kvSet('last-auto-backup', now); addLog('数据','自动备份');
}
let logFilter = 'all';
async function renderLog() {
    const rows = (await listLogs()).reverse(), errors = rows.filter(x => x.error).length;
    $('#logErrorCount').textContent = errors;
    $$('#logTabs button').forEach(b => b.classList.toggle('on', b.dataset.kind === logFilter));
    const shown = rows.filter(x => logFilter === 'all' || (logFilter === 'error' ? x.error : x.kind === logFilter));
    let day = '';
    $('#logBody').innerHTML = shown.length ? shown.map(x => {
        const d = new Date(x.at).toLocaleDateString('zh-CN'); const head = d !== day ? `<div class="sec"><h2>${d}</h2></div>` : ''; day = d;
        const details = Object.entries(x.details || {}).filter(([,v]) => v).map(([k,v]) => `${k}: ${v}`).join('\n');
        return `${head}<div class="card log-row${x.error ? ' danger' : ''}"><button data-log="${esc(x.id)}"><span class="log-mark">${x.error ? '!' : x.kind === 'AI' ? '◇' : '○'}</span><span class="settings-label">${esc(x.title)}</span><time>${new Date(x.at).toTimeString().slice(0,5)}</time></button><pre hidden>${esc(details || '无详细信息')}</pre></div>`;
    }).join('') : '<div class="empty">没有记录</div>';
}
function initLogActions() {
    $('#logTabs').onclick = e => { const b=e.target.closest('[data-kind]'); if (b) { logFilter=b.dataset.kind; renderLog(); } };
    $('#logBody').onclick = e => { const b=e.target.closest('[data-log]'); if (b) { const pre=b.nextElementSibling; pre.hidden=!pre.hidden; } };
    $('#logCopy').onclick = async () => { const rows=(await listLogs()).filter(x => logFilter === 'all' || logFilter === 'error' && x.error || x.kind === logFilter); const text=rows.map(x => `${new Date(x.at).toLocaleString('zh-CN')} ${x.kind} ${x.title}\n${Object.entries(x.details||{}).map(([k,v])=>`${k}: ${v}`).join('\n')}`).join('\n\n'); await navigator.clipboard.writeText(text); toast('已复制日志'); };
    $('#logClear').onclick = async () => { if (!(await ask({title:'清空全部日志？',ok:'清空',danger:true}))) return; await clearLogs(); renderLog(); toast('已清空'); };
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
async function importPack(pack, name, doBackup = true) {
    if (doBackup) await db.backup(D(), '导入画师串包前');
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
