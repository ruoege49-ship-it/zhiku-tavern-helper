function parseLibraryImport(source) {
    const raw = source.trim();
    if (!raw) return [];
    // Weighted prompts can start with square or curly brackets.
    if (/^(?:\[\s*(?:["\]]|\{\s*"|$)|\{\s*")/.test(raw)) {
        let pack;
        try { pack = JSON.parse(raw); } catch { throw Error('JSON 格式有误'); }
        const rows = Array.isArray(pack) ? pack : pack.items;
        if (!Array.isArray(rows)) throw Error('请选择画师串包或画师串数组');
        return rows.map((row,i) => {
            if (typeof row === 'string') row = {text:row};
            const text = row?.text ?? row?.positive;
            if (typeof text !== 'string' || !text.trim() || (row.images != null && (!Array.isArray(row.images) || row.images.some(im=>typeof im?.data !== 'string'))))
                throw Error('第 '+(i+1)+' 条画师串格式有误');
            return {...row,text:text.trim(),group:row.group !== false};
        });
    }
    const items=[];
    raw.split(/\r?\n/).forEach((line,i)=>{
        if (!line.trim()) return;
        const fields=line.split(/[|｜\t]/).map(x=>x.trim());
        const name=fields.length===3 ? fields.shift() : '';
        const [text,neg='']=fields;
        if(!text || fields.length>2) throw Error('请检查第 '+(i+1)+' 行的分隔符');
        items.push({name,text,neg,group:true});
    });
    return items;
}

function openLibraryImport(){
    const box=modal(`<h3 class="pc-h3">批量导入</h3>
        <label for="pc-import-text" class="pc-label">每行一串，可用 | 分隔正面词和负面词</label>
        <textarea class="pc-textarea" id="pc-import-text" rows="6" placeholder="artist:rain, watercolor, best quality&#10;artist:sky, artist:sun | lowres"></textarea>
        <div class="pc-import-file"><button type="button" class="pc-btn">选择文件</button><input type="file" multiple hidden accept=".txt,.json,text/plain,application/json"><span>TXT / JSON</span></div>
        <div role="status"></div>
        <div class="pc-actions"><button class="pc-btn" data-cancel>取消</button><button class="pc-btn dark" data-import>导入</button></div>`);
    const q=s=>box.querySelector(s), text=q('textarea'), file=q('input'), ok=q('[data-import]'), status=q('[role=status]');
    let rows=[],pending=false,problem='';
    function preview(){
        try{
            if(problem) throw Error(problem);
            const n=rows.length+parseLibraryImport(text.value).length;
            ok.disabled=pending||!n;
            ok.textContent=pending?'读取中…':n?'导入 '+n+' 串':'导入';
            status.textContent='';
        }catch(e){status.textContent=e.message;ok.disabled=true;ok.textContent='导入'}
    }
    q('[data-cancel]').onclick=()=>box.closeModal();
    q('.pc-import-file button').onclick=()=>{
        if(problem){problem='';q('.pc-import-file span').textContent='TXT / JSON';preview()}
        file.click();
    };
    text.oninput=preview;
    file.onchange=async()=>{
        const files=Array.from(file.files);
        rows=[];problem='';pending=true;file.disabled=true;preview();
        try {
            for(const f of files){
                const src=await f.text();
                if(/\.json$/i.test(f.name)) {
                    let obj;
                    try{obj=JSON.parse(src)}catch{throw Error('JSON 格式有误')}
                    if(!Array.isArray(obj)&&!Array.isArray(obj?.items))throw Error('请选择画师串包或画师串数组');
                }
                for(const item of parseLibraryImport(src))rows.push(item);
            }
        }catch(e){problem=e.message;rows=[]}
        file.disabled=false;pending=false;
        q('.pc-import-file span').textContent=files.length>1?files.length+' 个文件':files[0]?.name||'TXT / JSON';
        file.value='';
        preview();
    };
    ok.onclick=async()=>{
        if(ok.disabled)return;
        const items=[...parseLibraryImport(text.value),...rows];
        for(const el of box.querySelectorAll('button,textarea,input'))el.disabled=true;
        ok.textContent='正在导入…';
        try{
            await importPacks([{name:'画师串',text:async()=>JSON.stringify({app:'zhiku-pack',items})}]);
            ui.bookTab=items.every(it=>it.group===false)?'artists':'groups';
            ui.search='';ui.bookFilter='all';
            box.closeModal();render();
        }catch(e){
            for(const el of box.querySelectorAll('button,textarea,input'))el.disabled=false;
            preview();status.textContent='导入失败：'+e.message;
        }
    };
    preview();
}
