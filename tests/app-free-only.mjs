import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src = fs.readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
const start = src.indexOf('const __mod_nai ='), end = src.indexOf('const __mod_engine =', start);
assert(start >= 0 && end > start);
const code = src.slice(start, end) + '\n({N:__mod_nai})';
const make = (app, extra = {}) => vm.runInNewContext(code, {
  __ZK_APP__: app,
  __shim: { extension_settings: { piaoce_nai: { novelaimode: 'nai-diffusion-4-5-full', naiMode: 'key', naiKey: 'x', novelai_steps: '40', ...extra } }, getRequestHeaders: () => ({}), saveSettingsDebounced() {} },
  setTimeout, clearTimeout, TextDecoder, TextEncoder, Uint8Array, toastr: { info() {} }, __zkLog() {},
}).N;
let p = make(true).buildParameters({ positive: '1girl', negative: '', width: 1216, height: 1824 });
assert.equal(p.steps, 28);
assert(p.width * p.height <= 1024 * 1024);
assert.equal(p.n_samples, 1);
p = make(false).buildParameters({ positive: '1girl', negative: '', width: 1216, height: 1824 });
assert.equal(p.steps, 40);
assert.equal(p.width, 1216);
p = make(true, { naiFreeOnly: 'false' }).buildParameters({ positive: '1girl', negative: '', width: 1216, height: 1824 });
assert.equal(p.steps, 40);
assert.equal(p.width, 1216);
assert(src.includes('globalThis.__ZK_APP__ ? `<label class="pc-switch"><input type="checkbox" data-st-check="naiFreeOnly"'));
console.log('App Anlas guard and Tavern compatibility OK');
