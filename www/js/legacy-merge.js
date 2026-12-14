// 将旧 app-android-0.2 的本机数据接到 0.2.6 的存储结构。
export function migrateLegacyData(d, M) {
    const a = d.app ||= {};
    if (a.merged026) return false;
    let changed = false;
    if (Array.isArray(a.snippets) && !a.snips?.length) {
        a.snips = a.snippets.map(s => ({ id: s.id, n: s.n || s.name, t: s.t || s.text || '' }));
        changed = true;
    }
    if (a.blocked && typeof a.blocked === 'object') {
        a.blockGroups ||= {}; a.blockMeta ||= {};
        for (const b of Object.values(a.blocked)) {
            if (!b?.type || !b.id) continue;
            const skip = { rnd: b.scopes?.random !== false, batch: b.scopes?.batch !== false, share: !!b.scopes?.share };
            if (b.type === 'group' && d.groups?.[b.id] && !a.blockGroups[b.id]) a.blockGroups[b.id] = { note: b.note || '', reasons: b.reasons || [], skip, at: b.at };
            if (b.type === 'artist' && d.artists?.[b.id]) {
                const tag = d.artists[b.id].tag;
                M.setBan(d, tag, b.note || '');
                a.blockMeta[M.artistKey(M.normalizeArtistTag(tag))] = { reasons: b.reasons || [], skip };
            }
            changed = true;
        }
    }
    if (Array.isArray(a.trash)) {
        a.trash = a.trash.map(r => {
            if (r.kind || !r.type) return r;
            const common = { id: r.id, name: r.name, at: r.at };
            changed = true;
            if (r.type === 'group') return { ...common, kind: 'group', payload: { g: r.value } };
            if (r.type === 'artist') return { ...common, kind: 'artist', payload: { a: r.value, members: [] } };
            if (r.type === 'character') return { ...common, kind: 'char', payload: { c: r.value } };
            if (r.type === 'outfit') return { ...common, kind: 'outfit', payload: { o: r.value } };
            if (r.type === 'fixed') return { ...common, kind: 'fixed', payload: { f: r.value, i: 0 } };
            if (r.type === 'image') return { ...common, kind: 'img', payload: Array.isArray(r.value) ? { items: r.value } : r.value?.image ? { owner: r.value.owner, image: r.value.image } : { items: [] } };
            return r;
        });
    }
    if (a.versions && typeof a.versions === 'object') {
        for (const [id, rows] of Object.entries(a.versions)) {
            if (!Array.isArray(rows) || !rows.some(v => v.value)) continue;
            a.versions[id] = rows.map(v => {
                if (!v.value) return v;
                let text = '';
                try { text = M.ticketString({ ...d, groups: { ...d.groups, [id]: { ...v.value, id } } }, { type: 'group', id }); } catch { /* 保留其他字段 */ }
                return { at: v.at, text, neg: v.value.neg || '', sum: v.summary || '以前的样子' };
            }).reverse();
            changed = true;
        }
    }
    a.merged026 = true;
    return changed;
}
