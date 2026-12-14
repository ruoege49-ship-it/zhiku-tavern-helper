import assert from 'node:assert/strict';
import * as M from '../www/js/lib/model.js';
import { migrateLegacyData } from '../www/js/legacy-merge.js';

const d = M.emptyData();
const ref = M.createFromString(d, { name: '旧画师串', text: 'artist:foo, artist:bar', forceGroup: true });
const artist = Object.values(d.artists)[0];
const oldChar = { key: 'c_old', name: '旧角色', appearance: [] };
d.app = {
    snippets: [{ id: 's_old', name: '旧片段', text: 'blue sky' }],
    blocked: {
        ['group:' + ref.id]: { type: 'group', id: ref.id, reasons: ['不稳定'], scopes: { random: true, batch: false, share: false } },
        ['artist:' + artist.id]: { type: 'artist', id: artist.id, note: '不喜欢', scopes: { random: true } },
    },
    trash: [{ id: 't_old', type: 'character', sourceId: oldChar.key, name: oldChar.name, value: oldChar, at: Date.now() }],
    versions: { [ref.id]: [{ at: Date.now(), summary: '旧记录', value: structuredClone(d.groups[ref.id]) }] },
};
assert.equal(migrateLegacyData(d, M), true);
assert.equal(d.app.snips[0].t, 'blue sky');
assert.equal(d.app.blockGroups[ref.id].skip.batch, false);
assert.ok(M.banInfo(d, artist.tag));
assert.equal(d.app.trash[0].payload.c.key, oldChar.key);
assert.match(d.app.versions[ref.id][0].text, /artist:foo/);
assert.equal(migrateLegacyData(d, M), false);
console.log('app-merge ok');
