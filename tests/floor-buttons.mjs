import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const runtime = fs.readFileSync(new URL('../runtime.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
const part = (start,end) => {
    const a=runtime.indexOf(start), b=runtime.indexOf(end,a);
    assert(a>=0 && b>a);
    return runtime.slice(a,b);
};
assert.match(runtime,/showFloorButtons: true/);
assert.match(runtime,/sw\('showFloorButtons', '小铅笔旁的智库按钮'/);
const state={options:{}}, cleanups=[];
const row = (id,extra) => {
    const buttons=[{className:'mes_edit'},{className:'third-party'}];
    const box={
        prepend(el){buttons.unshift(el);el.remove=()=>buttons.splice(buttons.indexOf(el),1)},
        querySelector(selector){return buttons.find(b=>b.className.includes(selector.slice(1)))}
    };
    return {buttons,querySelector:s=>s===(extra?'.extraMesButtons':'.mes_buttons')?box:null,getAttribute:()=>id};
};
const rows=[row(0,true),row(1,false)];
let change,decorations=0,retries=0;
const env={
    getData:()=>state, cleanups, onChange:fn=>{change=fn;return ()=>{change=null}},
    __mod_marker:{decorateAll:()=>decorations++}, pcRetryChips:()=>retries++,
    DOC:{
        createElement:()=>({}),
        querySelectorAll:s=>s==='#chat .mes'?rows:rows.flatMap(r=>r.buttons.filter(b=>b.className.split(' ').some(k=>s.includes('.'+k))))
    }
};
vm.runInNewContext(part('function addMesButtons()','const genning = new Set()')+part('    let floorButtonsVisible','    const onRendered = id =>'),env);
function expectButtons(on) {
    for(const r of rows) {
        assert.deepEqual(r.buttons.slice(-2).map(b=>b.className),['mes_edit','third-party']);
        assert.equal(r.buttons.length,on?5:2);
        for(const k of ['gen','comic','outfit'])assert.equal(r.buttons.filter(b=>b.className.includes('pc-mes-'+k)).length,Number(on));
    }
}
env.addMesButtons();expectButtons(true);
state.options.showFloorButtons=false;change();expectButtons(false);
rows.push(row(2,true));env.addMesButtons();expectButtons(false);
assert.equal(decorations,2);assert.equal(retries,2);
state.options.showFloorButtons=true;change();change();env.addMesButtons();expectButtons(true);
cleanups.pop()();assert.equal(change,null);
console.log('PASS message toolbar toggle, old/new messages, fallback toolbar, marker and retry independence');
