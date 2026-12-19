Object.assign(iconPaths,{
 undo:'M4 4v7h7M4 11a8 8 0 1 1 2 7',ban:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M6 6l12 12',
 eye:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 code:'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
 save:'M4 3h13l4 4v14H3V3zM8 3v6h8V3M7 21v-8h10v8',studio:iconPaths.image,comic:'M3 3h18v18H3ZM3 11h18M12 11l-3 10',
 comfy:'M3 3h6v6H3zM15 15h6v6h-6zM3 15h6v6H3zM6 9v6M9 6h6a3 3 0 0 1 3 3v6',
 video:'M3 5h12v14H3zM15 10l6-4v12l-6-4',excerpt:'M5 3h10l4 4v14H5zM9 11h6M9 15h5M14 3v5h5',
 palette:'M12 3a9 9 0 0 0 0 18c4 0-1-6 4-6 7 0 6-12-4-12ZM7 11h.4M10 7.5h.4M14.5 7.5h.4M17 11h.4',
 vibe:'M3 17l6-7 4 5 3-3 5 5M3 20h18M15 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
 cast:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
 lobby:'M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 11l8-5M8 13l8 5',
 dots:'M4 12h1M11.5 12h1M19 12h1',tune:'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',minus:'M5 12h14',remove:'M6 6l12 12M6 18 18 6',back:'M15 5l-7 7 7 7'
})
function toolbar11(root,d,M,E,save){
 const nav=root.querySelector('.pc-nav'),ticket=root.querySelector('.pc-head-ticket')
 if(!ticket||!nav)return
 const edit=document.createElement('button')
 tool9(edit,'tune','调整正文画师串')
 edit.classList.add('tune11');ticket.after(edit)
 edit.onclick=()=>editor11(d,M,E,save)
 if(nav.classList.contains('editing'))return
 const items=Array.from(nav.querySelectorAll('[data-navk]'))
 const menu=document.createElement('div'),more=document.createElement('button')
 menu.className='more11';menu.hidden=true
 tool9(more,'dots','更多功能')
 more.setAttribute('aria-expanded','false')
 const toggle=show=>{menu.hidden=!show;more.setAttribute('aria-expanded',String(show))}
 more.onclick=()=>toggle(menu.hidden)
 const editNav=nav.querySelector('[data-act=navedit]')
 const names=items.map(el=>el.textContent)
 const current=items.findIndex(b=>b.classList.contains('on'))
 if(current>=0)root.querySelector('.pc-title').textContent=names[current]==='ComfyUI'?'工作流':names[current]
 nav.classList.add('bar11');nav.after(menu)
 let last=0
 function arrange(){
  const count=Math.min(items.length,Math.max(3,Math.floor((nav.clientWidth-4)/48)-1))
  if(last===count)return
  last=count
  const visible=items.slice(0,count)
  more.classList.toggle('on',current>=count)
  items.forEach((b,i)=>{
   const direct=visible.includes(b),k=b.dataset.navk
   tool9(b,k==='book'?'palette':k,names[i],direct?'':names[i])
   if(direct)nav.append(b);else menu.append(b)
  })
  nav.append(more);tool9(editNav,'edit','编辑导航','编辑导航');menu.append(editNav)
 }
 arrange()
 root.cancelObserve11?.();const obs=new ResizeObserver(()=>{if(!nav.isConnected)obs.disconnect();else arrange()});obs.observe(nav);root.cancelObserve11=()=>obs.disconnect()
 nav.parentNode.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){toggle(false);more.focus()}})
}
function editor11(d,M,E,save){
 if(document.querySelector('.editor11'))return
 const ref=d.active,g=ref?.type==='group'?d.groups[ref.id]:null,dlg=document.createElement('dialog')
 dlg.className='editor11';dlg.autofocus=true;dlg.setAttribute('aria-label','正文画师串')
 const old=M.ticketString(d,ref),initial=M.ticketName(d,ref),oldNeg=M.ticketNeg(d,ref)
 let members=[],changed=false,parts=[],mode='fields'
 const opts=d.options,basePos=opts.chatPositive||'',baseNeg=opts.chatNegative||''
 dlg.innerHTML='<header><button data-back aria-label="返回">'+svg9('back')+'</button><b>正文画师串</b><button data-reset aria-label="还原" title="还原">'+svg9('undo')+'</button></header>'+
 '<nav><button data-mode="fields">'+svg9('tune')+'调整</button><button data-mode="raw">'+svg9('code')+'原串</button><button data-mode="preview">'+svg9('eye')+'预览</button></nav>'+
 '<main><section id="title14"><button class="example15" hidden aria-label="放大例图"><img alt="当前画师串例图"></button><label><input id="name11" aria-label="画师串名称" placeholder="画师串名称">'+svg9('edit')+'</label></section>'+
 '<section id="fields"><div class="line11"><b>画师</b><button data-add aria-label="添加画师" title="添加画师">'+svg9('plus')+'</button></div><div id="find11" hidden><input type="search" placeholder="画师名或含 artist: 的完整串" aria-label="搜索画师"><div class="matches11"></div></div><div id="members11"></div>'+
 '<label>质量词<textarea id="quality14" rows="2" placeholder="best quality, highres"></textarea></label><label>风格与其他词<textarea id="extra11" rows="2" placeholder="watercolor, year 2024"></textarea></label></section>'+
 '<section id="raw"><label>正面原串<textarea id="source14" rows="7" placeholder="粘贴完整正面词，画师用 artist: 标记"></textarea></label></section>'+
 '<label id="negative14">负面词<textarea id="neg11" rows="2" placeholder="可选"></textarea></label>'+
 '<section id="preview"><div class="line11"><b>正面词</b><button data-copy>复制</button></div><output></output><b>负面词</b><output id="minus14"></output><p>不含场景和角色</p><b>模型自动追加</b><p id="auto14"></p><label>正文共用正面词<textarea rows="2" id="pos14"></textarea></label><label>正文共用负面词<textarea rows="2" id="neg14"></textarea></label></section></main>'+
 '<small role="status"></small><footer><button data-new>另存并使用</button><button data-save>保存</button></footer>'
 document.body.append(dlg)
 const q=k=>dlg.querySelector(k),name=q('#name11'),extra=q('#extra11'),neg=q('#neg11'),search=q('[type=search]'),finder=q('#find11'),quality=q('#quality14'),source=q('#source14'),pos=q('#pos14'),uc=q('#neg14')
 const info=t=>q('[role=status]').textContent=t
 const cover=ref&&M.ticketCover(d,ref),example=q('.example15')
 if(cover&&(cover.path||cover.url)){
  const img=example.querySelector('img')
  img.onload=()=>{example.hidden=false}
  img.onerror=()=>{example.hidden=true}
  img.src=imgUrl(cover)
  example.onclick=()=>{
   const full=example.classList.toggle('full15')
   example.setAttribute('aria-label',full?'收起例图':'放大例图')
  }
 }
 const summaries=new Map(),shown=new Map()
 const terms={'best quality':'最佳画质','high quality':'高画质',highres:'高清',masterpiece:'杰作',watercolor:'水彩', 'jpeg artifacts':'压缩噪点',watermark:'水印',lowres:'低分辨率','bad anatomy':'肢体错误','no text':'无文字',blurry:'模糊','very aesthetic':'高美感'}
 for(const [field,title,icon] of [[quality,'质量词','wand'],[extra,'风格与其他词','palette'],[neg,'负面词','ban']]){
  const wrap=field.parentElement,button=document.createElement('button')
  const box=document.createElement('div')
  if(wrap.id)box.id=wrap.id
  box.className='terms15'
  button.innerHTML=svg9(icon)+'<b>'+title+'</b><span></span>'+svg9('edit')
  button.setAttribute('aria-controls',field.id)
  button.setAttribute('aria-expanded','false')
  field.setAttribute('aria-label',title)
  field.hidden=true
  wrap.replaceWith(box);box.append(button,field)
  button.onclick=()=>{
   field.hidden=!field.hidden
   button.setAttribute('aria-expanded',String(!field.hidden))
   if(!field.hidden){field.focus({preventScroll:true});field.scrollIntoView({block:'nearest'})}
  }
  summaries.set(field,button.querySelector('span'))
 }
 function describe(){
  for(const [field,span] of summaries){
   if(shown.get(field)===field.value)continue
   shown.set(field,field.value)
   const tokens=M.tokenize(field.value)
   const words=tokens.slice(0,2).map(t=>{
    const key=t.text.toLowerCase().replaceAll('_',' ')
    return Object.hasOwn(terms,key)?terms[key]:key.replace(/^year (\d{4})$/,'$1 年')
   })
   span.textContent=words.length?words.join('、')+(tokens.length>2?'…':''):'添加'
   span.title=field.value
  }
 }
 q('[data-save]').hidden=!g
 if(!g){q('[data-new]').textContent='保存为正文画师串';q('[data-new]').classList.add('primary11')}
 const format=(tag,w)=>w===1?tag:M.fmtWeight(w)+'::'+tag+(/[\d.]$/.test(tag)?' ':'')+'::'
 const literal=t=>t.grp?.n===1?t.grp.raw:t.raw||format(t.text,t.weight)
 const isQuality=t=>/^(?:masterpiece|.*[ _]quality|(?:very[ _])?aesthetic|(?:incredibly[ _])?absurdres|highres|lowres|high[ _]resolution|ultra[ _-]?detailed|no[ _]text|score_\d+(?:_up)?|\d+k|uhd|hd|hdr)$/i.test(t.text)
 function parse(raw){
  parts=M.tokenize(raw);members=[]
  for(const t of parts){
   if(t.isArtist){t.member={tag:t.text,weight:t.weight};members.push(t.member)}
   else t.field=isQuality(t)?quality:extra
  }
  for(const f of [quality,extra])f.value=parts.filter(t=>t.field===f).map(literal).join(', ')
  source.value=raw;render()
 }
 function current(){
  if(mode==='raw')return source.value.trim()
  const out=[],replacement=new Map()
  for(const f of [quality,extra]){
   const before=parts.filter(t=>t.field===f)
   if(f.value===before.map(literal).join(', '))continue
   const next=M.tokenize(f.value).map(literal)
   before.forEach((t,i)=>replacement.set(t,i===before.length-1?next.slice(i).join(', '):next[i]||''))
   if(!before.length&&f.value.trim())out.push(f.value.trim())
  }
  const tail=out.splice(0)
  for(const t of parts)if(t.member){
   if(!members.includes(t.member))replacement.set(t,'')
   else if(t.member.weight!==t.weight)replacement.set(t,format(t.text,t.member.weight))
  }
  const added=members.filter(m=>!parts.some(t=>t.member===m)).map(m=>format(m.tag,m.weight))
  if(!replacement.size&&!tail.length&&!added.length)return source.value.trim()
  for(let i=0;i<parts.length;i++){
   const t=parts[i]
   if(t.grp&&t.grp.n>1&&parts[i-1]?.grp!==t.grp&&!parts.slice(i,i+t.grp.n).some(x=>replacement.has(x))){
    out.push(t.grp.raw);i+=t.grp.n-1
   }else out.push(replacement.get(t)??literal(t))
  }
  return [...out,...added,...tail].filter(Boolean).join(', ')
 }
 function reset(){
  name.value=initial;neg.value=oldNeg;pos.value=basePos;uc.value=baseNeg
  finder.hidden=true;parse(old)
 }
 function update(){
  describe()
  const raw=current(),invalid=!M.tokenize(raw).length||M.tokenize(raw).some(t=>t.isArtist&&!t.weight)||(mode!=='raw'&&members.some(m=>!Number.isFinite(m.weight)||!m.weight))
  const preview=E.composeStudio({pos:M.mergeTags(raw,pos.value),neg:[neg.value.trim(),uc.value.trim()].filter(Boolean).join(', ')})
  q('output').textContent=preview.positive||'无';q('#minus14').textContent=preview.negative||'无'
  q('#auto14').textContent=preview.aqt||'未开启'
  q('[data-save]').disabled=q('[data-new]').disabled=q('[data-copy]').disabled=invalid
  const globalChange=basePos!==pos.value||baseNeg!==uc.value
  changed=raw!==old||neg.value!==oldNeg||name.value!==initial||globalChange
  info(invalid?'请填写正面词，画师权重不能为零。':globalChange?'保存后，共用词会影响所有正文插图。':'')
 }
 function show(next){
  const raw=current()
  if(mode!==next){if(mode==='fields'&&members.some(m=>!Number.isFinite(m.weight)||!m.weight)){info('请先修正画师权重。');return}mode=next;parse(raw)}
  for(const b of dlg.querySelectorAll('nav button'))b.setAttribute('aria-pressed',b.dataset.mode===mode)
  for(const id of ['fields','preview','raw'])q('#'+id).hidden=id!==mode
  q('#negative14').hidden=q('#title14').hidden=mode==='preview'
  const negative=q('#negative14 button')
  neg.hidden=mode!=='raw';negative.setAttribute('aria-expanded',String(!neg.hidden))
  q('main').scrollTop=0
 }
 for(const b of dlg.querySelectorAll('nav button'))b.onclick=()=>show(b.dataset.mode)
 const artistsByTag=new Map(Object.values(d.artists).map(a=>[M.artistKey(a.tag),a]))
 function render(){
  const list=q('#members11');list.replaceChildren()
  members.forEach((m,i)=>{
   const row=document.createElement('div');row.className='weight11'
   const tag=m.tag.replace(/^artist:/i,'')
   row.innerHTML='<span></span><button aria-label="降低权重">'+svg9('minus')+'</button><input type="number" step="0.01" inputmode="decimal"><button aria-label="提高权重">'+svg9('plus')+'</button><button aria-label="移除画师">'+svg9('remove')+'</button>'
   row.firstElementChild.textContent=tag
   const owner=artistsByTag.get(M.artistKey(m.tag))
   if(owner?.images?.length){
    const thumb=M.ticketCover(d,{type:'artist',id:owner.id})
    if(thumb){
     const img=document.createElement('img');img.alt='';img.loading='lazy';img.onerror=()=>img.remove();img.src=imgUrl(thumb)
     row.firstElementChild.prepend(img)
    }
   }
   const input=row.querySelector('input');input.value=m.weight;input.setAttribute('aria-label',tag+' 权重')
   input.oninput=()=>{m.weight=input.valueAsNumber;update()}
   const [down,up,del]=row.querySelectorAll('button')
   for(const [b,step] of [[down,-.1],[up,.1]])b.onclick=()=>{m.weight=Math.round(((m.weight||0)+step)*100)/100;input.value=m.weight;update()}
   del.onclick=()=>{members.splice(i,1);render();if(!members.length)openSearch()}
   list.append(row)
  });update()
 }
 function find(){
  const list=q('.matches11'),term=search.value.trim(),norm=t=>t.toLowerCase().replaceAll('_',' ')
  list.replaceChildren()
  const matches=Object.values(d.artists).filter(a=>norm(a.tag).includes(norm(term))&&!members.some(m=>M.artistKey(m.tag)===M.artistKey(a.tag)))
  function option(title,additions){
   const b=document.createElement('button');b.textContent=title
   b.onclick=()=>{for(const a of additions){if(!members.some(m=>M.artistKey(m.tag)===M.artistKey(a.tag)))members.push({...a})}
    finder.hidden=true;render();q('#members11').lastElementChild?.scrollIntoView({block:'nearest'})}
   list.append(b)
  }
  if(term&&/[,，\n]|artist\s*:/i.test(term)){
   const b=document.createElement('button');b.textContent='追加整串，保留质量词和风格'
   b.onclick=()=>{parse([current(),term].filter(Boolean).join(', '));finder.hidden=true};list.append(b);return
  }
  if(term&&!matches.some(a=>a.tag===M.normalizeArtistTag(term))){
   const added=M.parseArtistList(term).filter(a=>!members.some(m=>M.artistKey(m.tag)===M.artistKey(a.tag)))
   if(added.length)option('添加 '+added.map(a=>a.tag.slice(7)).join('、'),added)
  }
  for(const a of matches)option(a.tag.slice(7),[{tag:a.tag,weight:1}])
  if(!list.childElementCount)list.textContent='没有可添加的画师'
 }
 function openSearch(){finder.hidden=false;search.value='';find();search.focus()}
 q('[data-add]').onclick=()=>finder.hidden?openSearch():finder.hidden=true
 search.oninput=find
 for(const f of [extra,neg,name,quality,source,pos,uc])f.oninput=update
 q('[data-reset]').onclick=reset
 q('[data-copy]').onclick=async()=>{try{await navigator.clipboard.writeText(q('output').textContent);info('已复制正面词')}catch{info('可直接选中预览文字复制。')}}
 function leave(){if(!changed||confirm('放弃本次未保存的修改？'))dlg.close()}
 q('[data-back]').onclick=leave;dlg.oncancel=e=>{e.preventDefault();leave()};dlg.onclose=()=>dlg.remove()
 function apply(copy){
  const raw=current(),title=name.value.trim()||M.parseArtistString(raw).members.map(m=>m.tag.slice(7)).slice(0,2).join(' + ')||raw.slice(0,36)
  if(!M.sameRef(d.active,ref)&&d.active!==ref)return info('正文画师串已切换，请重新打开。')
  if(getData()!==d)return info('画师库已刷新，请重新打开。')
  const saveCommon=()=>{
   if(pos.value!==basePos)d.options.chatPositive=pos.value
   if(uc.value!==baseNeg)d.options.chatNegative=uc.value
  }
  if(copy){
   let value=title,n=1;const names=new Set(Object.values(d.groups).map(x=>x.name))
   while(names.has(value))value=title+' 副本 '+n++
   const next=M.createFromString(d,{name:value,text:raw,neg:neg.value,forceGroup:true})
   if(!next)return info('画师串无法保存，请检查内容。')
   saveCommon();E.setActive(next)
  }else{
   if(!g||d.groups[ref.id]!==g||M.ticketString(d,ref)!==old||M.ticketNeg(d,ref)!==oldNeg||g.name!==initial)return info('原串已变化，请另存为新串。')
   M.overwriteGroup(d,ref,raw,neg.value);g.name=title||raw.slice(0,36);saveCommon();save()
  }
  dlg.close()
 }
 q('[data-save]').onclick=()=>apply(false);q('[data-new]').onclick=()=>apply(true)
 reset();show('fields');dlg.showModal()
}
