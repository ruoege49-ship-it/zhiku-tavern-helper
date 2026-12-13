import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
// 0.9.30：旧缓存 / 有新版提醒；报错带版本号
const src=fs.readFileSync(process.env.RT||new URL('../runtime.js',import.meta.url),'utf8');
const i=src.indexOf('function pcNewer('),j=src.indexOf('async function start() {');assert(i>0&&j>i);
const run=async({local,remote,store={}})=>{const toasts=[];const ls={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;}};
  const G={globalThis:{__PC_VERSION:'0.9.29'},toastr:{warning:(m,t)=>toasts.push(['warn',t,m]),info:(m,t)=>toasts.push(['info',t,m])},localStorage:ls,URL,Date,JSON,
    fetch:async u=>{const url=String(u);if(url.includes('raw.githubusercontent'))return remote?{ok:true,json:async()=>({version:remote})}:Promise.reject(new TypeError('blocked'));return local?{ok:true,json:async()=>({version:local})}:{ok:false};}};
  G.globalThis=Object.assign(G,{__PC_VERSION:'0.9.29'});
  const X=vm.runInNewContext(src.slice(i,j)+';({pcNewer,pcUpdateCheck})',G);
  // 假装调用栈里有 runtime.js 的地址
  G.Error=class extends Error{constructor(...a){super(...a);this.stack='at x (https://h/scripts/extensions/third-party/zhiku/runtime.js?v=0.9.29:1:1)';}};
  await X.pcUpdateCheck();return {X,toasts,store};};
let r=await run({local:'0.9.29',remote:'0.9.29'});
assert.ok(r.X.pcNewer('0.9.10','0.9.9'));assert.ok(!r.X.pcNewer('0.9.9','0.9.10'));assert.ok(!r.X.pcNewer('0.9.29','0.9.29'));
assert.equal(r.toasts.length,0,'一样新不提醒');
r=await run({local:'0.9.30',remote:'0.9.30'});assert.equal(r.toasts[0][1],'智库 · 还在用旧版');assert.equal(r.toasts.length,1,'旧缓存只提醒这一条');
r=await run({local:'0.9.29',remote:'0.9.31'});assert.equal(r.toasts[0][1],'智库 · 有新版');assert.match(r.toasts[0][2],/0\.9\.31/);
const again=await run({local:'0.9.29',remote:'0.9.31',store:r.store});assert.equal(again.toasts.length,0,'一天内同一个新版不重复提醒');
r=await run({local:'0.9.29',remote:null});assert.equal(r.toasts.length,0,'连不上 GitHub 不提醒');
assert.ok(src.includes("title = `${title} · v${globalThis.__PC_VERSION || ''}`"));
assert.ok(src.includes('setTimeout(() => { void pcUpdateCheck(); }, 4000);'));
console.log('update-check ok');
