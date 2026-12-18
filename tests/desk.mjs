import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const runtime = read('runtime.js');
for (const part of ['editor', 'plans', 'library', 'layout', 'switcher']) {
    assert(runtime.includes(read('tools/desk/' + part + '.js').trim()), part);
}
const plans = read('tools/desk/plans.js');
const { activePlan, currentCalls, simplePlans, baseline } = vm.runInNewContext(
    plans + '\n({ activePlan, currentCalls, simplePlans, baseline })'
);
for (const [i, plan] of simplePlans.entries()) {
    const options = { ...baseline, ...plan[4] };
    assert.equal(activePlan(options), i);
    assert(currentCalls(options).length > 0);
}
assert.match(currentCalls({ ...baseline, storyLookAuto: true, storyLookEvery: 7 }), /每 7 楼/);
assert.match(currentCalls({ ...baseline, comicOn:true, comicAuto:true, comicPages:10 }), /最多 2 次/);
const nav = vm.runInNewContext(runtime.match(/const PC_NAV_ALL = (.*?);/)[1]);
assert.equal(nav[5][0], 'lobby');
assert.equal(nav[8][0], 'video');
assert.equal(new Set(nav.map(([key]) => key)).size, 9);
assert.doesNotMatch(runtime, /localStorage[.]demo07|window[.]afterDemoChat|document[.]styleSheets/);
console.log('PASS desk build, navigation, plan detection and call estimates');
