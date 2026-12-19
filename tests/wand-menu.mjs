import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../runtime.js',import.meta.url),'utf8');
assert.equal(src.match(/getElementById\('extensionsMenu'\)/g)?.length,1);
const code=src.match(/function addMenuButton\(\) \{[\s\S]*?\n\}/)[0];
const entries=new Map(),cleanups=[];
let opened=0,books=0;
const menu={appendChild(el){entries.set(el.id,el)}};
const DOC={
 getElementById(id){return id==='extensionsMenu'?menu:entries.get(id)},
 createElement(){return {addEventListener(type,fn){this[type]=fn},remove(){if(entries.get(this.id)===this)entries.delete(this.id)}}}
};
for(const id of ['other','pc-menu-btn','pc-menu-look','pc-menu-floor','pc-comic-menu']){
 menu.appendChild(Object.assign(DOC.createElement(),{id}));
}
const mount=vm.runInNewContext(code+';addMenuButton',{DOC,cleanups,__zhikuComic:{openBook(){books++}},UI:{openWindow(){opened++}}});
for(let pass=0;pass<2;pass++){
 mount();
 assert.deepEqual([...entries.keys()],['other','pc-menu-btn','pc-comic-menu']);
}
entries.get('pc-menu-btn').click();
entries.get('pc-comic-menu').click();
assert.equal(books,1);
assert.equal(opened,1);
cleanups.forEach(fn=>fn());
assert.deepEqual([...entries.keys()],['other']);
assert.match(src,/case 'comicbook': globalThis\.__zhikuComic\?\.openBook\(\)/);
