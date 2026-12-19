import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8').replace(/\r/g, '');
const runtime = read('runtime.js');
const css = read('tools/desk/desk.css');
assert(runtime.includes(JSON.stringify('\n' + css)));
assert(runtime.includes(read('tools/desk/night.js').trim()));
assert.match(css, /^html:not\(\.pc-night\).*--pc-mist:/);
assert.match(css, /html\.pc-night :is\(#pc-root,\.pc-sheet-backdrop,\.pc-modal-backdrop,\.editor11\)/);
assert.doesNotMatch(css.split('\n').slice(1).join('\n'), /(?:background|color):(?:#(?:fff|f5f5f5|181818|191919)|white)\b/);
assert.match(runtime,/openView: v => UI\.openWindow\(v\)/);
assert.match(runtime,/zhiku:before-open'\)\);\s*root.classList.add\('open'\)/);
assert.match(runtime,/d\.options\.nightMode \|\| 'auto'/);
const palettes = JSON.parse(read('tools/desk/palettes.json'));
const luminance = hex => hex.slice(1).match(/../g).reduce((sum,channel,i)=>{
    const c = parseInt(channel,16)/255;
    return sum + [0.2126,0.7152,0.0722][i]*(c<=0.04045 ? c/12.92 : ((c+0.055)/1.055)**2.4);
},0);
for (const key of ['mono','sea','nature','claude']) {
    const t=palettes[key];
    assert(runtime.includes(JSON.stringify([key,t.name,t.paper,t.strong])));
    for(const [light,dark] of [[t.ink,t.paper2],[t.soft,t.paper],[t.strong,t.onStrong]])
        assert((luminance(light)+.05)/(luminance(dark)+.05)>=4.5, key+' '+light+' / '+dark);
}
