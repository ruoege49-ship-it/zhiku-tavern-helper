import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

let source = fs.readFileSync(new URL('../app/src/host-shim.js', import.meta.url), 'utf8');
source = source.replace(/^import .*;\r?\n/gm, '').replace(/^export \{[^}]+\};?\s*$/m, '');
const files = new Map(), settings = new Map();
let imageObserver;
const imageElement = { source: '//user/images/piaoce/sample.png', isConnected: true, getAttribute(name) { return name === 'src' ? this.source : null; }, set src(value) { this.source = value; } };
const Filesystem = {
  async writeFile({ path, data }) { files.set(path, data); },
  async readFile({ path }) { if (!files.has(path)) throw new Error('File does not exist'); return { data: files.get(path) }; },
  async deleteFile({ path }) { files.delete(path); },
  async getUri({ path }) { return { uri: 'file://' + path }; },
};
const box = {
  Filesystem, Directory: { Data: 'DATA', Cache: 'CACHE' }, Encoding: {},
  Capacitor: { convertFileSrc: x => x }, Share: { share: async () => {} }, App: { addListener: () => {} },
  localStorage: { getItem: k => settings.get(k), setItem: (k, v) => settings.set(k, v) },
  MutationObserver: class { constructor(callback) { imageObserver = callback; } observe() {} },
  document: { documentElement: {}, querySelectorAll: () => [imageElement], getElementById: () => null },
  location: { href: 'https://localhost/index.html', origin: 'https://localhost' },
  fetch: async () => new Response('', { status: 200 }), Response, URL, Uint8Array, crypto: { randomUUID: () => 'test' },
  CapacitorWebFetch: async () => new Response(new Uint8Array([0x50, 0x4b, 0xff]), { status: 200 }),
  atob, btoa, console, setTimeout, clearTimeout, FileReader: class {},
};
box.globalThis = box;
vm.runInNewContext(source, box, { filename: 'host-shim.js' });
const ctx = box.SillyTavern.getContext();
assert.equal(ctx.getCurrentChatId(), null);
assert.equal(ctx.chat.length, 0);
let count = 0;
const on = () => count++;
ctx.eventSource.on(ctx.eventTypes.CHAT_CHANGED, on);
ctx.eventSource.emit(ctx.eventTypes.CHAT_CHANGED);
ctx.eventSource.removeListener(ctx.eventTypes.CHAT_CHANGED, on);
ctx.eventSource.emit(ctx.eventTypes.CHAT_CHANGED);
assert.equal(count, 1);
ctx.extensionSettings.demo = { value: '中文' };
ctx.saveSettingsDebounced();
await new Promise(resolve => setTimeout(resolve, 300));
assert.equal(JSON.parse(settings.get('zk_app_settings')).demo.value, '中文');
const payload = JSON.stringify({ artist: '画师' });
const upload = await box.fetch('/api/files/upload', { method: 'POST', body: JSON.stringify({ name: 'piaoce_data.json', data: Buffer.from(payload).toString('base64') }) });
assert.equal((await upload.json()).path, 'user/files/piaoce_data.json');
const read = await box.fetch('/user/files/piaoce_data.json');
assert.equal(await read.text(), payload);
const image = await box.fetch('/api/images/upload', { method: 'POST', body: JSON.stringify({ image: 'AQID', format: 'png', ch_name: 'piaoce', filename: 'sample' }) });
const path = (await image.json()).path;
assert.equal(path, 'user/images/piaoce/sample.png');
assert.deepEqual([...new Uint8Array(await (await box.fetch('/' + path)).arrayBuffer())], [1, 2, 3]);
assert.deepEqual([...new Uint8Array(await (await box.fetch('//' + path)).arrayBuffer())], [1, 2, 3]);
imageObserver();
await new Promise(resolve => setTimeout(resolve, 0));
assert.equal(imageElement.source, 'file://user/images/piaoce/sample.png');
assert.equal((await box.fetch('/api/settings/get')).status, 404);
const zip = await box.fetch('https://image.novelai.net/ai/generate-image', { method: 'POST' });
assert.deepEqual([...new Uint8Array(await zip.arrayBuffer())], [0x50, 0x4b, 0xff]);
await box.fetch('/api/images/delete', { method: 'POST', body: JSON.stringify({ path }) });
assert.equal((await box.fetch('/' + path)).status, 404);
await box.fetch('/api/files/delete', { method: 'POST', body: JSON.stringify({ path: 'user/files/piaoce_data.json' }) });
assert.equal((await box.fetch('/user/files/piaoce_data.json')).status, 404);
console.log('App shim upload/read/delete, settings and events OK');
