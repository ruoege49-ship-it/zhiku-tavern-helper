const iconPaths={
 feedback:'M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-6 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM7 9h10M7 13h6',
 survey:'M9 4H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3M9 2h6v4H9zM8 12l3 3 5-5',
 search58:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6',
 portrait58:'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z',
 landscape58:'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
 square58:'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z',
 pause58:'M8 5v14M16 5v14',play58:'M6 4v16l13-8Z',stop58:'M5 5h14v14H5Z',
 off58:'M3 3l18 18M6 6Q4 7 2 12q6 11 15 6M10 5q7-2 12 7l-2 3M10 10q-3 5 4 4',
 take58:'M9 4H5v17h14V4h-4M9 2h6v4H9zM8 12h8M8 16h6',
 refresh:'M20 11a8 8 0 1 0-2 6M20 5v6h-6',
 close:'M6 6l12 12M18 6L6 18',copy:'M8 8h13v13H8ZM4 16H3V3h13v1',
 heart:'M12 21 3 12C-3 4 7 0 12 6C17 0 27 4 21 12Z',
 star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
 plus:'M5 12h14M12 5v14',tag:'M3 3h9l9 9-9 9-9-9ZM8 8h.1M15 7h6M18 4v6',
 check:'M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10M8 11l4 4 9-10',
 shuffle:'M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3l-3-3m3 3-3 3',
 stack:'M7 3h14v14H7ZM3 7v14h14M7 14l5-5 3 3 2-2 4 4M16 7h.1',
 shirt:'M8 3 2 6l2 6 3-2v11h10V10l3 2 2-6-6-3a4 4 0 0 1-8 0Z',
 edit:'M4 20l4-1L21 6l-3-3L5 16zM15 6l3 3',
 image:'M3 3h18v18H3ZM3 17l6-6 5 5 3-3 4 4M16 8h.1',
 upload:'M12 16V3l-5 5m5-5 5 5M4 15v6h16v-6',
 crop:'M5 2v17h17M2 5h17v17',full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 book:'M3 4h6l3 2 3-2h6v15h-6l-3 2-3-2H3zM12 6v15',
 wand:'m3 18 12-12 3 3L6 21ZM11 10l3 3M6 2v6M3 5h6M19 14v6m-3-3h6'
}
function svg9(key){return '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+iconPaths[key]+'"/></svg>'}
function tool9(el,k,title,short=''){
 if(!el)return
 el.title=title;el.setAttribute('aria-label',title);el.classList.add('tool9')
 const input=el.querySelector('input')
 el.innerHTML=svg9(k)
 if(short)el.append(short)
 if(input){el.append(input);el.tabIndex=0;el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el.click()}}}
}
function library9(page,view,ui){
 const q=s=>page.querySelector(s),act=k=>q('[data-act="'+k+'"]')
 if(view==='book'&&act('bookfilter')){
  q('[data-bind=search]').placeholder='搜索画师';q('[data-bind=search]').setAttribute('aria-label','搜索画师、画师串或备注');for(const b of page.querySelectorAll('[data-act=booktab]'))b.textContent=b.textContent.split(' · ')[0]
  for(const b of page.querySelectorAll('[data-act=bookfilter]')){
   if(b.dataset.f==='fav')tool9(b,'heart','收藏')
   if(b.dataset.f==='star')tool9(b,'star','星标')
  }
  tool9(act('newcol'),'tag','新建分类')
  tool9(act('register'),'plus','添加画师串')
  tool9(act('selmode'),'check',ui.selecting?'退出多选':'多选')
  tool9(q('[data-view=batch]'),'stack','批量生成例图')
  tool9(act('randstring'),'shuffle','随机画师串')
  const filters=act('bookfilter').parentElement,actions=q('.pc-book-acts')
  if(actions){
   const row=document.createElement('div');row.className='library9';filters.before(row);row.append(filters,actions)
   if(filters.children.length>4)row.classList.add('has-tags')
  }
  for(const b of page.querySelectorAll('[data-act=use]'))b.setAttribute('aria-label',b.classList.contains('on')?'正文使用中':'设为正文画师串')
 }
 if(view==='cast'&&act('wardnew')){
  page.classList.add('ward9')
  const bar=q('.pc-outmake'),more=act('wardai').parentElement,grid=q('.pc-wardgrid')
  const empty=grid.querySelector('.pc-empty')&&!ui.wardSearch&&ui.wardFilter==='all'
  const image=bar.querySelector('label'),manual=act('wardnew')
  if(more.nextElementSibling.matches('.pc-dim'))more.nextElementSibling.remove()
  tool9(image,'image','从图片识别服装','从图片添加')
  tool9(manual,'edit','手动添加服装','手动添加')
  tool9(act('wardai'),'wand','AI 设计服装','AI 设计')
  tool9(act('wardcombine'),'shirt','搭配配饰','配饰搭配')
  tool9(act('omimport'),'upload','从穿搭管理器导入','导入穿搭')
  more.classList.add('ward-tools')
  const search=q('.pc-search'),filters=search.nextElementSibling,display=filters.nextElementSibling
  if(empty){
   const tip=document.createElement('div');tip.className='empty9';tip.innerHTML=svg9('shirt')+'<b>衣柜里还没有衣服</b><span>添加一套穿搭后，可以直接给角色穿上。</span>'
   bar.before(tip);search.hidden=filters.hidden=display.hidden=grid.hidden=true
  }else{
   filters.lastElementChild.textContent='未分配'
   const layouts=display.querySelector('.pc-chips')
   for(const b of layouts.children)tool9(b,b.dataset.v==='head'?'crop':'full',b.dataset.v==='head'?'统一裁切':'显示全图')
   const tools=document.createElement('div');tools.className='library9';filters.before(tools);tools.append(filters,layouts);display.remove()
   if(grid.querySelector('.pc-empty'))grid.querySelector('.pc-empty').textContent='没有匹配的服装'
   grid.querySelectorAll('.pc-ticket-text small').forEach(el=>el.remove())
  }
 }
 if(view==='outfit'&&q('[data-outname]')){
  const photo=q('.pc-outhero')
  page.querySelectorAll('.pc-outsec').forEach((sec,i)=>{
   const entries=sec.querySelector('.pc-pairs')
   if(entries&&!entries.querySelector('.pc-pair'))entries.hidden=true
   sec.querySelector('.pc-outsec-h b').textContent=i?'配饰':'服装'
   sec.querySelector('.pc-outsec-h small').hidden=true
   const input=sec.querySelector('textarea')
   input.placeholder=i?'眼镜、项链、发饰':'上衣、裤裙、鞋袜'
   input.setAttribute('aria-label',i?'配饰':'服装')
   const add=sec.querySelector('[data-act=addpair]')
   if(add&&add.textContent==='加')tool9(add,'plus',i?'添加配饰':'添加服装')
  })
  const helper=q('.pc-outsec+.pc-dim')
  if(helper)helper.hidden=!q('.pc-outsec .pc-pair')

  if(photo&&!photo.querySelector('img')&&!photo.querySelector('.pc-outhero-busy')){
   photo.classList.add('compact9');photo.querySelector('span')?.remove()
   tool9(q('.pc-outhero-btn'),'image','从图片识别服装','从图片添加服装')
  }
  q('[data-fold=outsteps]')?.remove()
  const sec=q('section'),line=sec?.firstElementChild
  if(line?.matches('.pc-row-between')){
   line.hidden=!line.querySelector('button')
   if(!line.hidden)line.querySelector('b').textContent='当前穿搭'
  }
  const mix=sec?.querySelector('.pc-chips label input[type=file]')?.parentElement
  if(mix&&!mix.querySelector('.pc-busy')){
   tool9(mix,'stack','从多张图片补充这套穿搭','从图片补充')
   if(mix.parentElement.nextElementSibling)mix.parentElement.nextElementSibling.textContent='多张图片会合并为一套。'
  }
  const model=q(':scope>label.pc-field.pc-mt')
  if(model&&model.nextElementSibling?.tagName==='BUTTON'){
   const extra=document.createElement('details');extra.className='extra';extra.innerHTML='<summary>预览穿搭</summary>';model.before(extra);extra.append(model,model.nextElementSibling)
  }
 }
}
let comicPage9='漫画工坊',comicMode9='剧情改编'
function comic9(page){
 const studio=page.querySelector('#pc-comic-studio'),settings=page.querySelector('#pc-comic-view')
 if(!studio||!settings)return
 const book=page.querySelector('[data-act=comicbook]'),intro=book.closest('section')
 page.querySelector('.pc-pagetitle')?.remove()
 const sections=[studio.parentElement,settings.parentElement]
 sections.forEach(s=>s.firstElementChild.remove())
 tool9(book,'book','翻看本次聊天的漫画','漫画书')
 const nav=document.createElement('div');nav.className='comicnav9'
 intro.before(nav)
 function show(name){
  comicPage9=name;sections.forEach((sec,i)=>sec.hidden=nav.children[i].textContent!==name)
  Array.from(nav.children).slice(0,2).forEach(b=>{b.classList.toggle('active',b.textContent===name);b.setAttribute('aria-pressed',b.textContent===name)})
  page.closest('main').scrollTop=0
 }
 for(const t of ['漫画工坊','漫画设置']){
  const b=document.createElement('button');b.textContent=t;b.onclick=()=>show(t);nav.append(b)
 }
 nav.append(book);intro.remove();show(comicPage9)
 function organizeStudio(){
  if(studio.querySelector('.sub9'))return
  const heads=[...studio.querySelectorAll(':scope>h3')]
  if(heads.length!==3)return
  const sub=document.createElement('div');sub.className='sub9 pc-seg three';studio.prepend(sub)
  const parts=[]
  heads.forEach((h,i)=>{
   const panel=document.createElement('div');h.before(panel)
   while(h.nextElementSibling&&h.nextElementSibling!==heads[i+1])panel.append(h.nextElementSibling)
   h.remove();parts.push(panel)
   const b=document.createElement('button');b.textContent=['剧情改编','图片排版','分镜库'][i]
   b.onclick=()=>{comicMode9=b.textContent;choose()};sub.append(b)
  })
  function choose(){parts.forEach((part,i)=>{const b=sub.children[i];part.hidden=b.textContent!==comicMode9;b.classList.toggle('on',!part.hidden)})}
  choose()
  const hint=parts[1].querySelector('.pc-dim');if(hint)hint.textContent='按选图顺序排版，可添加对白。'
  cleanStyles(studio)
 }
 let currentSection='常用',focus=null
 const scroller=page.closest('main')
 function remember(e){
  const field=e.target.closest('[data-cs],[data-cw],[data-cstyle]')
  if(!field)return
  focus={section:currentSection,top:field.getBoundingClientRect().top,scroll:scroller.scrollTop,
   selector:field.hasAttribute('data-cs')?'[data-cs="'+field.dataset.cs+'"][data-v="'+field.dataset.v+'"]':field.hasAttribute('data-cw')?'[data-cw="'+field.dataset.cw+'"]':'[data-cstyle]'}
 }
 settings.addEventListener('click',remember,true)
 settings.addEventListener('change',remember,true)
 function organizeSettings(){
  const set=settings.querySelector('.pc-comic-set')
  if(!set||set.querySelector('.comic-sections'))return
  const labels=[...set.querySelectorAll(':scope>.pc-label')]
  const categories=['常用','分格','对白','模型']
  const bar=document.createElement('div')
  bar.className='comic-sections';bar.setAttribute('aria-label','漫画设置分类')
  const chunks={}
  for(const key of categories){
   const panel=document.createElement('div');panel.className='comic-section';chunks[key]=panel
   const button=document.createElement('button');button.textContent=key
   button.onclick=()=>{if(key!==currentSection){currentSection=key;focus=null;display();scroller.scrollTop=0}}
   bar.append(button)
  }
  function display(){
   categories.forEach((key,index)=>{
    chunks[key].hidden=key!==currentSection
    bar.children[index].setAttribute('aria-pressed',String(key===currentSection))
   })
  }
  let target='常用'
  for(const el of Array.from(set.children)){
   if(el.classList.contains('pc-label')){
    const title=el.textContent.trim()
    if(title.startsWith('NovelAI'))target='模型'
    if(title==='颜色')target='常用'
    if(title.startsWith('对白怎么'))target='对白'
    if(title.startsWith('页面尺寸'))target='分格'
   }
   if(el.querySelector('[data-cstr="comicMaxTokens"],[data-cstr="comicNeg"]'))target='模型'
   if(el.querySelector('[data-cstr="comicExtra"]'))target='常用'
   chunks[target].append(el)
  }
  const provider=chunks['模型'].querySelector('[data-cs=comicBackend].on')
  const channels=provider?.parentElement
  if(channels){
   const model=chunks['模型']
   const heading=channels.previousElementSibling,description=channels.nextElementSibling
   if(provider.dataset.v!=='nai'){
    for(let el=model.firstElementChild;el&&el!==heading;el=el.nextElementSibling)el.style.setProperty('display','none','important')
   }
   model.prepend(heading,channels,description)
  }
  set.append(bar,...Object.values(chunks));display()
  const shorten=(key,text)=>{const el=set.querySelector('[data-cs="'+key+'"]')?.parentElement.previousElementSibling;if(el?.matches('.pc-label'))el.textContent=text}
  shorten('comicSize','页面尺寸')
  shorten('comicPages','每楼页数')
  shorten('comicPanels','每页格数')
  shorten('comicText','对白显示')
  shorten('comicLayout','分格方式')
  const size=set.querySelector('[data-cs=comicSize]')?.parentElement.nextElementSibling
  if(size?.matches('.pc-hint'))size.textContent='跨页自动使用横图。'
  const count=set.querySelector('[data-cpages]')
  if(count){count.placeholder='自定义页数';count.setAttribute('aria-label','自定义页数')}
  const lines=set.querySelector('[data-cs=comicText].on')
  if(lines){
   lines.parentElement.nextElementSibling.textContent=lines.dataset.v==='overlay'?'对白由浏览器叠加，下载原图不含文字。':lines.dataset.v==='draw'?'模型会把对白画在图中，中文可能出现乱码。':'漫画中不显示对白。'
   for(let n=lines.parentElement.nextElementSibling.nextElementSibling;n;n=n.nextElementSibling)n.hidden=lines.dataset.v!=='overlay'
  }
  const layout=set.querySelector('[data-cs=comicLayout]')?.parentElement
  if(layout){
   layout.nextElementSibling.textContent='艺术感使用漫画工坊的分镜库。'
   layout.nextElementSibling.nextElementSibling.textContent='自动分页由剧情长度决定。每页生图一次，超过 8 页分批写分镜。'
  }
  for(const hint of chunks['对白'].querySelectorAll('.pc-hint')){
   if(hint.textContent.startsWith('气泡按'))hint.textContent='对白用气泡，心声用虚线，旁白用方框。'
   if(hint.textContent.startsWith('挡图'))hint.remove()
  }
  labels[0].hidden=true
  const tips=set.querySelectorAll('.pc-switch small')
  if(tips[0])tips[0].textContent='关闭后仍可手动将单个楼层画成漫画。'
  if(tips[1])tips[1].textContent='关闭后，手动生成已写好的分镜。'
  if(labels[1])labels[1].textContent='分镜来源'
  const source=set.querySelector('[data-cs=comicSrc].on')
  if(source){
   const description=source.parentElement.nextElementSibling
   description.textContent={extract:'仅使用回复里已有的分镜。',inline:'聊天模型在回复末尾写分镜，不额外请求 AI。',ai:'已有分镜时直接使用，缺少时额外请求一次 AI。'}[source.dataset.v]
   for(const el of source.parentElement.children)el.textContent={extract:'已有分镜',inline:'随正文写',ai:'AI 补写'}[el.dataset.v]
   if(description.nextElementSibling?.classList.contains('pc-hint'))description.nextElementSibling.textContent='分镜指令可在「设置 → AI 预设」中修改。'
  }
  const hint=source?.parentElement.nextElementSibling?.nextElementSibling
  if(hint?.textContent.startsWith('分镜指令可在'))hint.remove()
  const style=set.querySelector('[data-cstyle] option')
  if(style)style.textContent=style.textContent.replace('跟正文画师串一样（现在是「','跟随正文 / ').replace('」）','').replace('跟正文画师串一样（还没选）','跟随正文')
  cleanStyles(settings)
  if(focus&&focus.section===currentSection){
   const field=set.querySelector(focus.selector)
   if(field&&field.getClientRects().length){
    field.focus({preventScroll:true})
    scroller.scrollTop+=field.getBoundingClientRect().top-focus.top
   }
   focus=null
  }
 }
 for(const [node,fn] of [[studio,organizeStudio],[settings,organizeSettings]]){
  fn();new MutationObserver(fn).observe(node,{childList:true,subtree:true})
 }
}
