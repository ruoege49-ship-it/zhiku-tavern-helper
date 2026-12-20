// Copyright if love. SPDX-License-Identifier: LicenseRef-NoClaude-Noncommercial-1.0
function importArtistsFromPresets() {
    const d = getData(), presets = zSettings()?.yushe || {};
    const stats = { added:0, restored:0, kept:0, empty:0 };
    const note = '从固定提示词预设导入';
    const groups = Object.values(d.groups);
    const trim = value => typeof value === 'string' ? value.trim() : '';
    for (const [name,p] of Object.entries(presets)) {
        const front = trim(typeof p === 'string' ? p : p?.fixedPrompt);
        const end = trim(p?.fixedPrompt_end);
        const text = [front,end].filter(Boolean).join(front.endsWith(',') || end.startsWith(',') ? ' ' : ', ');
        const neg = trim(p?.negativePrompt);
        if (!text) { stats.empty++; continue; }
        const matches = groups.filter(g => g.name === name || g.zhikuPresetName === name);
        const content = g => g.raw || M.ticketString(d,{type:'group',id:g.id});
        if (matches.some(g => content(g) === text && trim(g.neg) === neg)) { stats.kept++; continue; }
        // Only upgrade a legacy record if it still matches the old importer's exact output.
        const legacy = M.tokenize(front).filter(t=>t.isArtist).map(t=>Math.abs(t.weight-1)<0.001?t.text:
            t.weight+'::'+(/[\d.]$/.test(t.text)?t.text+' ':t.text)+'::').join(', ');
        const old = matches.find(g=>!g.zhikuPresetName && g.note===note && !g.neg && legacy && content(g)===legacy && M.ticketString(d,{type:'group',id:g.id})===legacy);
        if (old) {
            M.overwriteGroup(d,{type:'group',id:old.id},text,neg);
            old.zhikuPresetName=name;
            stats.restored++;
            continue;
        }
        let title=name, i=1;
        while(groups.some(g=>g.name===title)) { title=name+'（智绘姬'+(i===1?'':i)+'）'; i++; }
        const ref=M.createFromString(d,{name:title,text,neg,note,forceGroup:true});
        if (!ref) {stats.empty++; continue;}
        const g=d.groups[ref.id];
        g.zhikuPresetName=name;groups.push(g);stats.added++;
    }
    if(stats.added||stats.restored)commit({immediate:true});
    return stats;
}
