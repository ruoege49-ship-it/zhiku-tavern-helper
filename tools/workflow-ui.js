// Mounted after both layouts have arranged the existing, shared controls.
function imageModeStatus(options) {
    const auto = options.markerAuto === true;
    const mode = options.illustMode;
    if (mode === 'after' || mode === 'inline') return (mode === 'after' ? '回复后' : '随文') + (auto ? '自动出图' : '只写标记');
    return auto ? '标记自动出图' : '手动选段';
}
function openConnection() {
    ui.setOpen.nai = true;
    ui.view = 'settings';
    render();
    revealSetting(root.querySelector('[data-sfold="nai"]'));
}
function revealSetting(row, field) {
    if (!row) return;
    const section = row.dataset.sfold;
    const tabs = root.querySelectorAll('.categories button');
    const index = desk.settingsTab(section);
    if (index >= 0) tabs[index]?.click();
    row.open = true;
    ui.setOpen[section] = true;
    const target = field || row.querySelector('summary');
    for (let el=target.parentElement; el && el!==row; el=el.parentElement) if (el.tagName==='DETAILS') el.open=true;
    requestAnimationFrame(()=>{
        if (!target.isConnected) return;
        target.scrollIntoView({block:'center'});
        if (!target.hasAttribute('tabindex') && !target.matches('button,input,select,summary,textarea')) target.tabIndex=-1;
        target.focus({preventScroll:true});
    });
}
function decorateSearch(input) {
    const box=DOC.createElement('div');
    input.dataset.workflowSearch='';
    box.style.position='relative';
    input.before(box);box.append(input);
    box.insertAdjacentHTML('beforeend',desk.svg('search58'));
    box.lastElementChild.style.cssText='position:absolute;left:12px;top:50%;transform:translateY(-50%);pointer-events:none';
    input.style.setProperty('padding-left','40px','important');
}
function studioIcons(mount) {
    const actions={take:'take58',append:'plus',replace:'copy',go:'wand',resume:'play58',book:'book',
        pause:'pause58',cancel:'stop58',clear:'trash44',restore:'undo',redo:'refresh'};
    for(const [key,icon] of Object.entries(actions)){
        for(const btn of mount.querySelectorAll('[data-s-'+key+']')){
            const title=btn.textContent.trim();
            const compact=['book','clear','restore','redo'].includes(key)&&title!=='确认清空';
            desk.tool(btn,icon,title,compact?'':title);
            btn.style.cssText='display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:44px;min-height:44px';
            if(compact)btn.style.flex='0 0 44px';
        }
    }
}
function settingsTools(page,d) {
    const rows = [...page.querySelectorAll('[data-sfold]')];
    const chat = page.querySelector('[data-sfold=chat]');
    function sync() {
        const summary = chat?.querySelector('summary i');
        if (summary) summary.textContent=imageModeStatus(d.options);
    }
    sync();
    page.addEventListener('zk-local-settings',sync);
    const bar=DOC.createElement('div');
    bar.style.margin='8px 0 12px';
    bar.innerHTML='<input type="search" class="pc-input" aria-label="搜索设置" placeholder="搜索设置" style="width:100%;min-height:44px"><div role="status"></div>';
    const heading=page.querySelector('.categories') || page.querySelector('.pc-pagetitle');
    if (!heading) return;
    heading.after(bar);
    const input=bar.firstElementChild, results=bar.lastElementChild;
    decorateSearch(input);
    // External forms only open on demand. Do not put host data or credentials in the URL.
    const links=DOC.createElement('nav');
    links.className='pc-contact';
    links.setAttribute('aria-label','反馈与问卷');
    for (const [key,label] of [['feedback','问题反馈'],['survey','调查问卷']]) {
        const link=DOC.createElement('a');
        link.href='https://soundbox.192-255-236-219.sslip.io:8443/zhiku/forms/'+key;
        link.target='_blank';
        link.rel='noopener noreferrer';
        link.referrerPolicy='no-referrer';
        link.setAttribute('aria-label',label+'（新窗口打开，仅管理员可见）');
        link.innerHTML=desk.svg(key);
        link.append(label);
        links.append(link);
    }
    bar.after(links);
    // Index labels only. Do not copy credentials, prompts or user-entered values into results.
    const aliases={nai:'接口 模型 密钥 key novelai nai',ai:'工具调用 api 翻译',chat:'标记 自动生图 插图',look:'经典布局 旧版 外观 日间配色 Claude 暖纸 护眼 夜间配色',about:'日志 更新 版本'};
    input.oninput=()=>{
        results.replaceChildren();
        const key=input.value.trim().toLowerCase();
        if (!key) return;
        const contactMatch=['问题反馈','调查问卷','意见反馈','问卷调查'].some(label=>label.includes(key));
        for (const row of rows) {
            const title=row.querySelector('summary b')?.textContent || row.dataset.sfold;
            const field=[...row.querySelectorAll('label,.pc-label,summary b,button')].find(e=>e.textContent.toLowerCase().includes(key));
            if (!field && !(title+' '+(aliases[row.dataset.sfold]||'')).toLowerCase().includes(key)) continue;
            const btn=DOC.createElement('button');
            btn.type='button';btn.className='pc-pill dashed';
            btn.style.cssText='display:block;width:100%;min-height:44px;margin-top:4px;text-align:left;white-space:normal';
            const hint=field?.textContent.trim().slice(0,20);
            btn.textContent=hint && hint!==title ? title+' · '+hint : title;
            btn.onclick=()=>{input.value='';results.replaceChildren();revealSetting(row,field);};
            results.append(btn);
        }
        if(!results.children.length && !contactMatch) results.textContent='没有匹配的设置';
    };
    input.onkeydown=e=>{
        if(e.key!=='Enter'||e.isComposing)return;
        e.preventDefault();
        const match=results.querySelector('button');
        if(match)match.click();
        else if(/问卷|调查/.test(input.value))links.lastElementChild.focus();
        else if(/问题|反馈/.test(input.value))links.firstElementChild.focus();
    };
}
function chatCastTools(page) {
    const inputs=[...page.querySelectorAll('[data-cast]')];
    if(!inputs.length) return;
    const section=inputs[0].closest('section'), heading=section.querySelector('h2');
    const id=C.chatId(), rows=C.currentCast();
    const count=DOC.createElement('span');
    count.className='pc-dim small';
    count.textContent=`已开启 ${rows.filter(r=>r.on).length} / ${rows.length}`;
    heading.style.cssText='display:flex;justify-content:space-between;align-items:center;margin:0';
    heading.append(count);
    const actions=DOC.createElement('div');
    heading.after(actions);
    const query=DOC.createElement('input');
    query.type='search';query.placeholder='搜索姓名或别名';query.className='pc-input';query.setAttribute('aria-label',query.placeholder);
    query.style.cssText='width:100%;min-height:44px;margin:12px 0 4px';
    if(rows.length>3){actions.append(query);decorateSearch(query);}
    const group=DOC.createElement('div');group.className='pc-chips wrap';
    group.style.cssText='display:flex;flex-wrap:wrap;gap:4px;margin:8px 0';
    const status=DOC.createElement('small');status.className='pc-dim';
    actions.append(group,status);
    for(const [mode,label] of [['all','全部开启'],['main','仅主角'],['none','全部关闭']]){
        const btn=DOC.createElement('button');
        btn.type='button';btn.className='pc-pill dashed';btn.textContent=label;
        btn.style.cssText='flex:1;min-height:44px;padding:4px;white-space:nowrap';
        btn.dataset.batchCast=mode;
        desk.tool(btn,{main:'cast',all:'eye',none:'off58'}[mode],label,{main:'仅主角',all:'全开',none:'全关'}[mode]);
        btn.style.cssText+=';display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:44px';
        if(mode==='main'&&!rows.some(r=>r.char.kind==='char'))btn.disabled=true;
        btn.onclick=()=>{
            if(C.chatId()!==id){render();return;}
            const flags=getData().chatCast[id] ||= {};
            for(const r of C.currentCast())flags[r.key]=mode==='all'||(mode==='main'&&r.char.kind==='char');
            commit();render();
        };
        group.append(btn);
    }
    const entries=inputs.map(input=>{
        const item=rows.find(r=>r.key===input.dataset.cast);
        const name=item?.char.name||'';
        input.setAttribute('aria-label',name+'参与生图');
        return {el:input.closest('.pc-who'),text:(name+' '+(item?.char.aliases||'')).toLowerCase()};
    });
    function filter() {
        const value=query.value.trim().toLowerCase();
        ui.castHere={id,value:query.value};
        let hits=0;
        for(const entry of entries){
            entry.el.hidden=!entry.text.includes(value);
            if(entry.el.hidden)entry.el.style.setProperty('display','none','important');
            else entry.el.style.removeProperty('display');
            if(!entry.el.hidden)hits++;
        }
        for (const label of section.querySelectorAll('.pc-grouplbl')) {
            let el=label.nextElementSibling;
            while(el?.matches('.pc-who')&&el.hidden)el=el.nextElementSibling;
            label.hidden=!el?.matches('.pc-who');
        }
        group.hidden=!!value;
        group.style.setProperty('display',value?'none':'flex','important');
        status.textContent=!hits?'没有匹配的角色':'';
    }
    query.value=ui.castHere?.id===id?ui.castHere.value:'';
    query.oninput=filter;
    filter();
}
const studioSettingKeys=['novelai_width','novelai_height','novelai_seed','novelaimode','nai3Scale','novelai_steps','novelai_sampler','Schedule','cfg_rescale','UCP_novelai'];
function rememberStudioInputs(st) {
    const settings=N.settings();
    return {
        fields:structuredClone(Object.fromEntries(['pos','neg','sourceRef','scene','sceneNeg','sceneOn','sceneSrc','sceneEn','sceneFrom','sceneExpand','lastExtra','lastNeg'].map(k=>[k,st[k]]))),
        settings:Object.fromEntries(studioSettingKeys.map(k=>[k,settings[k]])),
        chat:C.chatId(),cast:structuredClone(studioCast())
    };
}
function useStudioInputs(st,shot) {
    Object.assign(st,structuredClone(shot.fields));
    Object.assign(N.settings(),shot.settings);
    if(shot.chat===C.chatId())setStudioCast(structuredClone(shot.cast));
    N.save();saveStudio();render();
}
function studioTools(page) {
    const run=page.querySelector('[data-act=generate]'),st=ui.studio;
    if(!run)return;
    const sizes=[...page.querySelectorAll('[data-act=studiosize]')];
    for(const btn of sizes){
        const text=btn.dataset.size.replace('x',' × ');
        const shape=btn.textContent.trim()+'图';
        const icon={'832x1216':'portrait58','1216x832':'landscape58','1024x1024':'square58'}[btn.dataset.size];
        if(icon)desk.tool(btn,icon,shape+' '+text);
        btn.style.cssText='display:inline-flex;justify-content:center;align-items:center;min-height:44px';
        btn.setAttribute('aria-pressed',String(btn.classList.contains('on')));
    }
    if(sizes.length){
        const line=DOC.createElement('div'), ns=N.settings();
        line.className='pc-dim small';line.style.marginTop='8px';
        line.textContent=`画幅　${Number(ns.novelai_width)||832} × ${Number(ns.novelai_height)||1216}`;
        const foot=run.closest('.foot44') || sizes[0].closest('.pc-row-between');
        foot?.before(line);
    }
    if (st.retry && !st.busy) {
        desk.tool(run,'refresh','重试生成','重试生成');
        const hint=DOC.createElement('div');hint.className='pc-dim small';hint.setAttribute('role','status');
        hint.dataset.retryNotice='';
        hint.textContent='生成失败。已保留输入，可调整后重试。';
        (run.closest('.foot44')||run).before(hint);
    }
    const result=page.querySelector('.pc-result');
    if(st.reuse && result && st.reuse.image===st.result){
        const btn=DOC.createElement('button');
        btn.type='button';btn.className='pc-pill dashed';btn.textContent='沿用这张的参数';btn.style.minHeight='44px';
        desk.tool(btn,'undo','沿用这张的参数','沿用参数');
        btn.dataset.reuseStudio='';btn.style.setProperty('width','auto','important');
        btn.onclick=()=>useStudioInputs(st,st.reuse);
        result.append(btn);
    }
}
function mountWorkflows(page,d) {
    if(ui.view==='settings')settingsTools(page,d);
    if(ui.view==='comic'){
        const mount=page.querySelector('#pc-comic-studio');
        if(mount)mount.paintActions=studioIcons;
    }
    if(ui.view==='cast')chatCastTools(page);
    if(ui.view==='studio')studioTools(page);
}
