const simpleState={open:false,undo:null}
const simplePlans=[
 ['手动选段','长按或双击段落，选画幅生图','自动 0 次','每次手动生成，文本 AI 1 次，生图 1 次。',{}],
 ['随文插图','聊天模型顺手写出插图标记','文本 AI 0 次，生图 0–1 次','每条回复最多画 1 张，没有标记就不画。',{illustMode:'inline',markerAuto:true,illustMax:1}],
 ['回复后配图','AI 读完回复，挑一个画面','文本 AI 1 次，生图 1 次','目标为 1 张。已有标记时直接按标记画。',{illustMode:'after',markerAuto:true,illustMax:1}],
 ['自动漫画','将新回复改编成两页漫画','文本 AI 1 次，生图 2 次','超过 40 字才自动改编。已有分镜时按实际页数画。',{comicOn:true,comicAuto:true,comicSrc:'ai',comicPages:2}]
]
const baseline={markerAuto:false,illustMode:'off',comicOn:false,comicAuto:false,storyLookAuto:false}
function activePlan(o){
 const actual={illustMode:'off',markerAuto:true,comicOn:false,comicAuto:true,storyLookAuto:false,illustMax:1,comicPages:0,comicSrc:'ai',...o}
 return simplePlans.findIndex(p=>Object.entries({...baseline,...p[4]}).every(([k,v])=>actual[k]===v))
}
function currentCalls(o){
 const parts=[],n=Math.max(1,Number(o.illustMax)||1),draw=o.markerAuto!==false
 if(o.illustMode==='inline')parts.push('随文标记不额外调用文本 AI，'+(draw?'最多生图 '+n+' 次。':'点标记才生图。'))
 else if(o.illustMode==='after')parts.push('回复后通常调用文本 AI 1 次，'+(draw?'目标生图 '+n+' 次。':'只写标记，不自动画。')+(draw?'已有标记时直接按标记画。':''))
 else if(draw)parts.push('已有插图标记时，每个标记生图 1 次。')
 if(o.comicOn&&o.comicAuto!==false){
  const pages=Number(o.comicPages)||0,batches=Math.max(1,Math.ceil(pages/8))
  parts.push(!['inline','extract'].includes(o.comicSrc)?'缺少分镜且回复超过 40 字，文本 AI '+(batches>1?'最多 ':'')+batches+' 次。'+(pages?'目标 '+pages+' 页。':'页数由 AI 决定。'):'漫画不额外请求分镜。')
  parts.push('漫画每页生图 1 次。')
 }
 if(o.storyLookAuto)parts.push('已启用角色时，每 '+Math.max(1,Number(o.storyLookEvery)||5)+' 楼记录外貌，另调文本 AI 1 次。')
 return parts.join('')||'没有自动生成任务。'
}
function simpleSetup(page,d,save){
 const nav=page.querySelector('.categories'),panel=document.createElement('section')
 panel.className='quick10';nav.after(panel)
 let o=d.options
 function paint(){
  o=d.options
  const active=activePlan(o),name=active<0?'自定义':simplePlans[active][0]
  panel.innerHTML='<button class="quick-head" aria-expanded="'+simpleState.open+'">'+svg9('wand')+'<b>一键配置</b><span>'+name+'</span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg></button><div class="quick-body" '+(simpleState.open?'':'hidden')+'><div class="quick-intro">每条新回复的预计额外调用，不含聊天本身和重试。</div><div class="quick-note">启用后关闭其他自动出图和外貌记录，可撤销。</div><div class="plans"></div></div>'
  const head=panel.querySelector('.quick-head')
  head.onclick=()=>{simpleState.open=!simpleState.open;paint();panel.querySelector('.quick-head').focus({preventScroll:true})}
  if(active<0||!simpleState.open){
   const desc=document.createElement('div');desc.className='quick-now';desc.textContent=active<0?currentCalls(o):simplePlans[active][2]+'。'+simplePlans[active][3]
   head.after(desc)
  }
  const list=panel.querySelector('.plans')
  simplePlans.forEach(([label,what,cost,note,opts],i)=>{
   const row=document.createElement('div')
   row.className='plan10'
   row.innerHTML='<div><b>'+label+'</b><span>'+what+'</span></div><button aria-label="应用'+label+'" aria-pressed="'+(active===i)+'">'+(active===i?'已启用':'启用')+'</button><strong>'+cost+'</strong><small>'+note+'</small>'
   const btn=row.querySelector('button')
   btn.disabled=active===i
   btn.onclick=()=>{
    const next={...baseline,...opts}
    simpleState.undo=Object.keys(next).map(k=>[k,o[k]])
    Object.assign(o,next)
    save();document.querySelector('#pc-root .quick10')?.scrollIntoView({block:'nearest'})
   }
   list.append(row)
  })
  if(simpleState.undo){
   const restore=document.createElement('button');restore.className='undo10';restore.textContent='撤销上次配置'
   restore.onclick=()=>{for(const [k,v] of simpleState.undo){if(v===undefined)delete o[k];else o[k]=v}simpleState.undo=null;save()}
   head.after(restore)
  }
 }
 paint()
 panel.hidden=layoutState.tab!==0
 nav.addEventListener('click',()=>panel.hidden=layoutState.tab!==0)
 const story=page.querySelector('[data-sfold=chat] [data-storylookauto]')?.parentElement.querySelector('small')
 if(story)story.textContent='开启时先调用 1 次文本 AI，之后每 '+(o.storyLookEvery||5)+' 楼再调用 1 次，更新角色外貌。'
 const mode=page.querySelector('[data-sfold=chat] [data-act=illmode]')?.parentElement
 if(mode){
  const refresh=()=>mode.nextElementSibling.textContent=currentCalls({...d.options,storyLookAuto:false,comicOn:false})
  refresh()
  page.addEventListener('zk-local-settings',()=>{refresh();paint()})
  page.addEventListener('change',()=>queueMicrotask(()=>{if(page.isConnected){refresh();paint()}}))
 }
}
