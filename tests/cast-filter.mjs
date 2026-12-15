import assert from 'node:assert/strict';
import {fitsCast,statedCount,BUILTIN_SCENES} from '../www/js/scenes.js';
for (const t of ['solo','一个女孩','1girl','1boy, solo']) assert.equal(statedCount(t),1,t);
for (const t of ['2girls','双人互动','1boy, rain, 1girl','三个人','group','多人','multiple_girls','holding hands','1.3::2boys::','2girls, 1boy']) {
    assert.equal(fitsCast({t},1),false,t);
    assert.equal(fitsCast({t},0),true,t);
}
assert.equal(fitsCast({t:'rain',tags:['双人']},1),false);
assert.equal(fitsCast({t:'rain',castHints:['三人']},1),false);
assert.equal(fitsCast({t:'rain',neg:'2boys, multiple girls'},1),true);
assert.equal(fitsCast({t:'2girls, 1boy'},3),true);
assert.equal(fitsCast({t:'2girls, 1boy'},2),false);
assert.equal(fitsCast({t:'solo'},2),false);
for (const p of BUILTIN_SCENES.filter(p=>p.tags.some(x=>['双人','三人','多人'].includes(x)))) assert.equal(fitsCast({n:p.name,t:p.scene,tags:p.tags},1),false,p.name);
console.log('cast filter OK');
