import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const rt=fs.readFileSync(new URL('../runtime.js',import.meta.url),'utf8');
const code=rt.slice(rt.indexOf('const COMIC_BLOCK'),rt.indexOf('// The entire editable instruction'));
const {createComicController,comicBlocks,rewriteRequest,comicCastPage}=vm.runInNewContext(code+'\n({createComicController,comicBlocks,rewriteRequest,comicCastPage})',{console,setTimeout,clearTimeout,structuredClone});
const page='@page\ncomic\n@panel P1\nrainy street\n@character 小满\nplum_braid_fixture\n@negative\nold_negative\n@center 0.2,0.3\n@character 阿青\nblue_hat\n@non_character\nlantern';
const wrap=p=>'<image>'+p+'</image>';
const prev={mes:'前文',extra:{zhikuComicSrc:{0:wrap(page)}}};
const ctx={chatId:'a',chat:[prev,{mes:'雨停了，街上又热闹起来。\n商店里亮起了灯，行人纷纷收伞。\n灯光落在水洼里。'}],saveChat:async()=>{},extensionSettings:{},setExtensionPrompt(){}};
const doc={defaultView:{setTimeout,clearTimeout},head:{appendChild(){}},createElement:()=>({remove(){}}),querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){}};
let off=true;
const rows=()=>[{disabled:off,name:'小满',aliases:'满满',tags:'plum_braid_fixture, purple ribbon, amber eyes'}, {disabled:false,name:'阿青',tags:'blue_hat, amber eyes'}];
const prompts=[],images=[],options={comicOn:true,comicSrc:'inline',comicPages:12,comicAuto:false};
const ctrl=createComicController({document:doc,getContext:()=>ctx,getData:()=>({options}),castRows:rows,
    castText:()=>off?'阿青：blue_hat':'小满：plum_braid_fixture\n阿青：blue_hat',notify(){},esc:String,
    askLLM:async(_,user)=>{prompts.push(user);off=true;return wrap(page);},
    generatePage:async req=>{images.push(req);return {image:'data:image/png;base64,AA'};},storeImage:async()=>({url:'saved.png'})});
const noOld=value=>assert.doesNotMatch(JSON.stringify(value),/plum_braid_fixture|小满|old_negative|满满/);
const inline=ctrl.syncPrompt('normal');
await ctrl.generateOne(0,comicBlocks(wrap(page))[0]);
await ctrl.adapt(1);
console.log('old character present in [inline, redraw, batch 1, batch 2]',[inline,images[0],...prompts].map(v=>JSON.stringify(v).includes('plum_braid_fixture')));
noOld(inline);assert.match(inline,/blue_hat/);assert.match(inline,/lantern/);
assert.equal(prompts.length,2);noOld(prompts);assert.match(prompts[0],/rainy street/);
assert.ok(images.length);noOld(images);assert.equal(images[0].chars[0].prompt,'blue_hat');
assert.equal(prev.extra.zhikuComicSrc[0],wrap(page));
off=false;assert.match(ctrl.syncPrompt('normal'),/old_negative/);
await ctrl.generateOne(0,comicBlocks(wrap(page))[0]);assert.match(JSON.stringify(images.at(-1)),/plum_braid_fixture/);
off=true;
const filter=inner=>comicCastPage(inner,rows());
const alias=page.replace('小满','满满');
noOld(filter(alias));
noOld(rewriteRequest('<thinking>小满</thinking><comic_plan>小满</comic_plan>'+wrap(alias),1,'',filter));
const json={format:'nai5-comic',page:{base:'comic'},panels:[{id:'P1',description:'bridge',characters:[
    {character_id:'满满',positive:'plum_braid_fixture'},
    {id:'C1',positive:'girl, plum_braid_fixture, purple ribbon, amber eyes, smile'},
    {id:'C2',positive:'girl, amber eyes, smile'}]}]};
const cleaned=JSON.parse(filter(JSON.stringify(json)));
assert.deepEqual(cleaned.panels[0].characters,[json.panels[0].characters[2]]);
const many='@page\ncomic\n@panel P1\nbridge'+Array.from({length:6},(_,i)=>'\n@character C'+(i+1)+'\nguest_'+i).join('')+'\n@character 满满\nplum_braid_fixture';
ctx.chat[0]={mes:wrap(many)};
await ctrl.generateOne(0,comicBlocks(wrap(many))[0]);
assert.equal(images.at(-1).chars.length,6);noOld(images.at(-1));
ctx.chat[0]={mes:wrap(page)};
off=false;ctx.chat[1]={mes:'傍晚，雨忽然停了。\n商店重新开门。\n街上的行人纷纷收伞。'};
prompts.length=0;
await ctrl.adapt(1);
assert.equal(prompts.length,2);assert.match(prompts[0],/plum_braid_fixture/);noOld(prompts[1]);
ctrl.stop();
console.log('PASS comic cast: continuation, batch toggle, redraw, alias, JSON, overflow, rewrite and restore');
