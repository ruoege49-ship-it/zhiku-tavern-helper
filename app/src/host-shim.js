import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { App } from '@capacitor/app';

globalThis.__ZK_APP__ = true;
const FILE_ROOT = 'user/files/';
const IMAGE_ROOT = 'user/images/';
const settingsKey = 'zk_app_settings';
const settings = (() => { try { return JSON.parse(localStorage.getItem(settingsKey) || '{}'); } catch { return {}; } })();
let settingsTimer;
const saveSettingsDebounced = () => { clearTimeout(settingsTimer); settingsTimer = setTimeout(() => localStorage.setItem(settingsKey, JSON.stringify(settings)), 250); };
const handlers = new Map();
const eventSource = {
  on(type, callback) { if (!handlers.has(type)) handlers.set(type, new Set()); handlers.get(type).add(callback); return this; },
  removeListener(type, callback) { handlers.get(type)?.delete(callback); return this; },
  emit(type, ...args) { for (const callback of handlers.get(type) || []) callback(...args); },
};
const eventTypes = Object.fromEntries(['APP_READY','CHAT_CHANGED','MESSAGE_UPDATED','MESSAGE_SWIPED','CHARACTER_MESSAGE_RENDERED','USER_MESSAGE_RENDERED','GENERATION_STARTED','MORE_MESSAGES_LOADED'].map(x => [x,x]));
const noop = () => { console.warn('[智库 App] 此功能需要酒馆聊天宿主'); };
const context = { extensionSettings: settings, saveSettingsDebounced, getRequestHeaders: () => ({ 'Content-Type': 'application/json' }), eventSource, eventTypes, chat: [], characters: [], name1: 'User', chatMetadata: {}, getCurrentChatId: () => null, updateMessageBlock: noop, saveChat: noop, saveChatConditional: noop, setExtensionPrompt: noop, substituteParams: text => text, chatCompletionSettings: {}, mainApi: '', getChatCompletionModel: () => '' };
globalThis.SillyTavern = { getContext: () => context };
globalThis.__zkAppContext = context;

function safePath(path) {
  const clean = decodeURIComponent(String(path || '')).replace(/^\/+/, '').split('?')[0];
  if (!/^(user\/files|user\/images)\/[A-Za-z0-9_./-]+$/.test(clean) || clean.split('/').includes('..')) throw new Error('非法文件路径');
  return clean;
}
function json(value, status = 200) { return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } }); }
function mime(path) { return /\.png$/i.test(path) ? 'image/png' : /\.webp$/i.test(path) ? 'image/webp' : /\.jpe?g$/i.test(path) ? 'image/jpeg' : 'application/octet-stream'; }
async function localRequest(url, init = {}) {
  const route = new URL(String(url), location.href).pathname;
  const method = String(init.method || 'GET').toUpperCase();
  try {
    if (method === 'POST' && (route === '/api/files/upload' || route === '/api/images/upload')) {
      const body = JSON.parse(init.body || '{}');
      const image = route.includes('/images/');
      const name = image ? `${body.ch_name || 'zhiku'}/${body.filename || crypto.randomUUID()}.${body.format || 'png'}` : body.name;
      const path = safePath((image ? IMAGE_ROOT : FILE_ROOT) + name);
      await Filesystem.writeFile({ path, data: image ? body.image : body.data, directory: Directory.Data, recursive: true });
      return json({ path });
    }
    if (method === 'POST' && (route === '/api/files/delete' || route === '/api/images/delete')) {
      const { path } = JSON.parse(init.body || '{}');
      await Filesystem.deleteFile({ path: safePath(path), directory: Directory.Data });
      return json({ ok: true });
    }
    if (method === 'GET' && /^\/user\/(files|images)\//.test(route)) {
      const path = safePath(route);
      const result = await Filesystem.readFile({ path, directory: Directory.Data });
      if (path.startsWith(FILE_ROOT)) return new Response(Uint8Array.from(atob(result.data), c => c.charCodeAt(0)), { status: 200, headers: { 'Content-Type': 'application/json' } });
      const bytes = Uint8Array.from(atob(result.data), c => c.charCodeAt(0));
      return new Response(bytes, { status: 200, headers: { 'Content-Type': mime(path) } });
    }
  } catch (error) {
    const missing = /does not exist|not found/i.test(String(error));
    if (!missing) console.warn('[智库 App] 本地文件请求失败', route, error);
    return json({ error: error.message || String(error) }, missing ? 404 : 400);
  }
  return json({ error: 'App 版没有酒馆' }, 404);
}
const nativeFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = (input, init) => {
  const raw = typeof input === 'string' ? input : input.url;
  const url = new URL(/^\/{2,}user\/(files|images)\//.test(raw) ? raw.replace(/^\/+/, '/') : raw, location.href);
  if (url.origin === location.origin && (/^\/api\//.test(url.pathname) || /^\/user\/(files|images)\//.test(url.pathname))) return localRequest(url.href, init);
  if (url.hostname === 'image.novelai.net' && String(init?.method || input?.method || 'GET').toUpperCase() === 'POST' && typeof globalThis.CapacitorWebFetch === 'function') return globalThis.CapacitorWebFetch(input, init);
  return nativeFetch(input, init);
};
globalThis.__zkAppFileUrl = async path => {
  const uri = await Filesystem.getUri({ path: safePath(path), directory: Directory.Data });
  return Capacitor.convertFileSrc(uri.uri);
};
const imageCache = new Map();
const mapImages = () => {
  for (const img of document.querySelectorAll('img[src]')) {
    const raw = img.getAttribute('src') || '';
    if (!/^\/+user\/(files|images)\//.test(raw)) continue;
    const path = raw.replace(/^\/+/, '');
    if (!/^user\/(files|images)\//.test(path)) continue;
    if (!imageCache.has(path)) imageCache.set(path, globalThis.__zkAppFileUrl(path));
    imageCache.get(path).then(url => { if (img.isConnected && (img.getAttribute('src') || '').replace(/^\/+/, '') === path) img.src = url; }).catch(error => console.warn('[智库 App] 图片读取失败', path, error));
  }
};
new MutationObserver(mapImages).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
globalThis.__zkAppSave = async (blob, name, share = false) => {
  const data = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.onerror = reject; reader.readAsDataURL(blob); });
  const path = `exports/${Date.now()}-${String(name).replace(/[^\w.\u4e00-\u9fff-]/g, '_')}`;
  await Filesystem.writeFile({ path, data, directory: Directory.Cache, recursive: true });
  const { uri } = await Filesystem.getUri({ path, directory: Directory.Cache });
  await Share.share({ title: name, files: [uri], dialogTitle: '保存或分享文件' });
};
App.addListener('backButton', () => {
  const top = document.querySelector('.pc-image-preview, .pc-modal-backdrop, .pc-sheet-backdrop, .pc-viewer');
  if (top) { top.querySelector('[data-act="close"], [data-x="close"], .pc-c-close, button')?.click(); return; }
  App.exitApp();
});
export { context, localRequest, eventSource, saveSettingsDebounced };
