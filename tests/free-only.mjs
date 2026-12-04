import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
// 0.9.28：只出不花 Anlas 的图（默认开）
const src=fs.readFileSync(process.env.RT||new URL('../runtime.js',import.meta.url),'utf8');
const part=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i,a);return src.slice(i,j);};
const toasts=[];
const make=(extra={})=>vm.runInNewContext(part('const __mod_nai =','const __mod_engine =')+'\n({N:__mod_nai})',{__shim:{extension_settings:{piaoce_nai:{novelaimode:'nai-diffusion-4-5-full',naiMode:'key',naiKey:'x',novelai_steps:'40',...extra}},getRequestHeaders:()=>({}),saveSettingsDebounced(){}},setTimeout,clearTimeout,TextDecoder,TextEncoder,Uint8Array,toastr:{info(m){toasts.push(m);}},__zkLog(){}});
let X=make();
let p=X.N.buildParameters({positive:'1girl',negative:'',width:1216,height:1824});
assert.equal(p.steps,28,'步数压到 28');assert.ok(p.width*p.height<=1024*1024,`尺寸压回免费：${p.width}×${p.height}`);
assert.equal(p.width%64,0);assert.equal(p.height%64,0);assert.ok(Math.abs(p.width/p.height-1216/1824)<0.05,'比例差不多');
assert.equal(p.n_samples,1);assert.ok(toasts.at(-1).includes('步数 40→28'));
// 氛围超过 4 张只带 4 张
p=X.N.buildParameters({positive:'1girl',negative:'',width:832,height:1216,refs:{images:['a','b','c','d','e','f'],strengths:[1,1,1,1,1,1]}});
assert.equal(p.reference_image_multiple_cached.length,4);assert.equal(p.reference_strength_multiple.length,4);
// 角色参考是自己开的：照发
p=X.N.buildParameters({positive:'1girl',negative:'',width:832,height:1216,director:[{key:'k',data:'A',type:'character',strength:1}]});
assert.equal(p.director_reference_images_cached.length,1);assert.ok(toasts.some(t=>t.includes('多扣 5 点')));
// 关掉就照原样
X=make({naiFreeOnly:'false'});p=X.N.buildParameters({positive:'1girl',negative:'',width:1216,height:1824});
assert.equal(p.steps,40);assert.equal(p.width,1216);
// 公益站不管
X=make({naiMode:'site'});p=X.N.buildParameters({positive:'1girl',negative:'',width:1216,height:1824});assert.equal(p.steps,40);
// 报错翻成人话
assert.ok(src.includes("'这张图要扣 Anlas，你的 Anlas 用完了"));
assert.ok(src.includes('data-st-check="naiFreeOnly"'));
console.log('free-only ok');
