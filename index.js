// 智库 UI extension. Runtime is bundled locally; Tavern Helper is not required.
let runtime = null;
let pending = null;
let enabled = true;
let bootTimer = null;
const ctx = globalThis.SillyTavern?.getContext?.();

function checkHost() {
    const c = globalThis.SillyTavern?.getContext?.();
    const missing = [];
    if (!c) missing.push('SillyTavern.getContext');
    for (const key of ['getRequestHeaders', 'saveSettingsDebounced']) if (typeof c?.[key] !== 'function') missing.push(key);
    if (!c?.extensionSettings) missing.push('extensionSettings');
    if (!c?.eventSource?.on || !c?.eventSource?.removeListener || !c?.eventTypes?.APP_READY) missing.push('eventSource / APP_READY');
    if (missing.length) throw new Error('酒馆缺少接口：' + missing.join(', '));
    return c;
}

// Use the loaded module's exact extension ID, including renamed installations.
async function updateZhiku() {
    const url = new URL(import.meta.url);
    const match = url.pathname.match(/\/scripts\/extensions\/third-party\/([^/]+)\/index\.js$/);
    const extensionName = match && decodeURIComponent(match[1]);
    if (!extensionName || /[/\\]/.test(extensionName) || url.origin !== location.origin) throw new Error('未识别安装目录，请在酒馆管理扩展中更新。');
    const { extensionTypes } = await import('../../../extensions.js');
    const type = extensionTypes?.['third-party/' + extensionName];
    if (!['local','global'].includes(type)) throw new Error('未识别安装范围，请在酒馆管理扩展中更新。');
    const response = await fetch('/api/extensions/update', {
        method: 'POST', headers: checkHost().getRequestHeaders(), signal: AbortSignal.timeout(60000),
        body: JSON.stringify({ extensionName, global: type === 'global' }),
    });
    if (!response.ok) {
        if (response.status === 403) throw new Error('没有更新权限，请联系酒馆管理员。');
        if (response.status === 404) throw new Error('未找到扩展目录，请检查酒馆安装。');
        throw new Error('更新失败，请检查网络和 Git 安装。手动解压安装的版本需手动更新。');
    }
    const data = await response.json();
    if (typeof data.isUpToDate !== 'boolean') throw new Error('酒馆没有返回更新结果。');
    if (!data.isUpToDate) return true;
    // The server may have auto-updated while the tab was still running old code.
    const manifest = await fetch(new URL('manifest.json', url), { cache: 'no-store', signal: AbortSignal.timeout(60000) });
    if (!manifest.ok) throw new Error('无法确认已安装的版本，请稍后重试。');
    const {version} = await manifest.json();
    if (!version) throw new Error('无法确认已安装的版本。');
    return version !== globalThis.__PC_VERSION;
}

async function startExtension() {
    if (!enabled || runtime) return;
    if (pending) return pending;
    pending = (async () => {
        checkHost();
        const { createRuntime } = await import('./runtime.js?v=0.9.40-rc.2');
        if (!enabled) return;
        const candidate = createRuntime();
        try {
            await candidate.start(updateZhiku);
            if (!enabled) await candidate.stop();
            else runtime = candidate;
        } catch (error) { await candidate.stop(); throw error; }
    })();
    try { await pending; }
    catch (error) { console.error('[智库扩展]', error); globalThis.toastr?.error(error.message, '智库启动失败'); }
    finally { pending = null; }
}

function scheduleStart() {
    clearTimeout(bootTimer);
    bootTimer = setTimeout(() => { bootTimer = null; void startExtension(); }, 0);
}

// 智库写进酒馆「全局正则」的两条（生图标记不发送 / 生图标记折叠）。停用、删除智库时删掉，聊天显示就回到原样
const OWN_REGEX_IDS = ['72c57f73-46af-46ac-a28e-bf31b131332a', '6ba93a8e-cabb-494c-a7e8-6c9dfcf5fb80'];
function removeOwnRegex() {
    const c = globalThis.SillyTavern?.getContext?.();
    const rules = c?.extensionSettings?.regex;
    if (!Array.isArray(rules)) return;
    const left = rules.filter(r => !OWN_REGEX_IDS.includes(r?.id));
    if (left.length === rules.length) return;
    rules.splice(0, rules.length, ...left);
    c.saveSettingsDebounced?.();
    for (const el of document.querySelectorAll('.mes[mesid]')) {
        const id = Number(el.getAttribute('mesid')), msg = c.chat?.[id];
        if (msg) try { c.updateMessageBlock(id, msg); } catch { /* 这一楼重画失败不要紧 */ }
    }
}

export function onEnable() { enabled = true; scheduleStart(); }
async function shutdown() {
    enabled = false;
    clearTimeout(bootTimer);
    ctx?.eventSource?.removeListener(ctx.eventTypes.APP_READY, scheduleStart);
    await pending?.catch(() => {});
    const active = runtime;
    runtime = null;
    if (active) await active.stop();
}
export async function onDisable() { await shutdown(); removeOwnRegex(); }
export async function onDelete() { await onDisable(); }

if (ctx?.eventSource && ctx?.eventTypes?.APP_READY) {
    ctx.eventSource.on(ctx.eventTypes.APP_READY, scheduleStart);
} else {
    globalThis.toastr?.error('当前酒馆缺少扩展启动接口，请升级 SillyTavern。', '智库');
}
// 关页面 / 刷新只收走自己挂上去的东西，正则留着
window.addEventListener('pagehide', () => { void shutdown(); }, { once: true });
