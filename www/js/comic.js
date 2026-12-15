import {arrange,movable} from './balloons.js';
import {comicFrame,exportEpisode,bubbles,layouts,outside} from './episode.js';
import {recipe,genOne,pickFromHistory,hasKey,sizeOf} from './app.js';
import { $, esc, D, A, save, toast, errText, onTab, onPage, push, back, ask, pick, db, M, saveToAlbum,openSheet,closeSheet,tab,topPage } from './ui.js';
import {ico} from './kit.js';
import {worn,isAccessory} from './wardrobe.js';
import * as AI from './lib/ai.js';

const books=()=>((D().comicStudio||={}).books||=[]);
const person=k=>A().projectCast?.[k]||D().characters?.[k];
const names=keys=>keys.map(k=>person(k)?.name||'角色已移除').join('、');
const empty=()=>({scene:'',camera:'',dialogue:'',image:''});
let book,index=0,job,reading=0,writing;
function touch(b){b.updatedAt=Date.now();save();}
function setup(src){
    const s=recipe(src);
    s.pos='';s.ref=null;s.neg='';s.projectId=null;
    return s;
}
async function create(src,story=''){
    const name=story?Array.from(story.split(/[。！？\n]/)[0]||story).slice(0,16).join(''):await ask({title:'漫画名字',input:'',ok:'新建'});
    if(!name)return;
    const style=setup(src),b={id:M.uid('comic_'),name,cast:[...style.cast],style,pages:[],story,createdAt:Date.now()};
    books().unshift(b);touch(b);return b;
}
export async function addToComic(path,item){
    let b;
    if(books().length){
        const id=await pick('加入漫画',[{v:'new',t:'新建一本'},...books().map(x=>({v:x.id,t:x.name,sub:x.pages.length+' 格'}))]);
        if(!id)return;
        b=books().find(x=>x.id===id);
    }
    b||=await create(item?.recipe);
    if(!b)return;
    b.pages.push({...empty(),image:path,scene:item?.recipe?.pos||'',sent:item?.sent});
    touch(b);back();tab('comic');push('comicEdit',b.id);
}
function list(){
    const d=D(),a=A();
    if(document.activeElement!==$('#storyDraft'))$('#storyDraft').value=a.comicDraft||'';
    $('#storyMeta').textContent=[d.active&&M.resolveTicket(d,d.active)?M.ticketName(d,d.active):'',names(a.cast),'自动分镜 1–6 格'].filter(Boolean).join('　');
    $('#storyMake').disabled=!!job||!!writing;
    $('#storyMake').textContent=writing?'正在写分镜…':job?'正在画漫画…':'生成漫画';
    const q=$('#comicQ').value.trim().toLowerCase();
    $('#comicGrid').innerHTML=books().filter(b=>b.name.toLowerCase().includes(q)).map(b=>
        `<button class="comic-book" data-id="${esc(b.id)}"><i data-cover="${esc(b.pages.find(p=>p.image)?.image||'')}"></i><b>${esc(b.name)}</b><small>已画 ${b.pages.filter(p=>p.image).length} / ${b.pages.length} 格</small></button>`
    ).join('')||'<p class="empty-line">'+(q?'没有匹配的漫画':'还没有漫画')+'</p>';
    for(const el of $('#comicGrid').querySelectorAll('[data-cover]'))if(el.dataset.cover)db.thumbUrl(el.dataset.cover).then(x=>el.style.backgroundImage='url("'+x.url+'")').catch(()=>{});
}
function panelCast(p){return p.cast||book.cast;}
function looks(b,i){
    const result={...b.style.looks};
    for(let n=0;n<=i;n++){
        const p=b.pages[n];
        if(n===i||p.continueLook)Object.assign(result,p.looks);
    }
    return result;
}
function desc(p,i){
    const l=looks(book,i);
    return panelCast(p).map(k=>{
        const clothes=[...worn({...person(k),...l[k]},D().outfits||{}).values()];
        return [names([k]),...clothes.map(o=>o.name)].join(' ');
    }).join('，');
}
const btn=(act,text)=>'<button data-act="'+act+'">'+text+'</button>';
function pages(){
    const b=book,s=b.style,missing=b.pages.filter(p=>!p.image).length;
    $('#comicStyle').innerHTML=ico('palette',18)+'<span>'+esc(s.artistName||'选择画风')+'</span><small>'+sizeOf(s).join('×')+' '+s.steps+' 步</small>'+ico('go',16);
    $('#comicCast').innerHTML=ico('user',18)+'<span>'+esc(names(b.cast)||'选择角色')+'</span>'+ico('go',16);
    $('#autoPlace').hidden=!b.pages.some(p=>p.image&&bubbles(p).length);
    $('#comicCount').textContent='分镜  '+(b.pages.length-missing)+' / '+b.pages.length;
    $('#comicLayout').textContent=layouts[b.layout||'single'].name+' 排版';
    $('#comicStoryboard').innerHTML=ico('wand',16)+(b.pages.length?'AI 续写':'AI 分镜');
    $('#trialDraw').hidden=!missing||!!b.pages[0]?.image||!!job;
    $('#comicDraw').textContent=writing===b?'正在写分镜…':job?.b===b?(job.ctl.signal.aborted?'正在停止':'停止生成'):missing?'生成剩余 '+missing+' 格':b.pages.length?'预览整话':'生成漫画';
    $('#comicDraw').disabled=!!writing||!!job&&job.b!==b;
    for(const id of ['#comicStyle','#comicCast','#panelAdd','#comicImport'])$(id).disabled=job?.b===b||writing===b;
    $('#comicPages').innerHTML=b.pages.map((p,i)=>`<section class="frameC" data-i="${i}">
        <div class="headC"><b>第 ${i+1} 格</b><small>${p.image?'已画':'待画'}</small><button data-act="more" aria-label="分镜操作">${ico('more',20)}</button></div>
        <div class="bodyC"><button data-act="${p.image?'read':'image'}">${p.image?'<img alt="预览">':ico('img',24)+'加图'}</button>
        <button data-act="edit"><b>${esc(p.scene||'编辑画面')}</b><small>${esc([p.camera,desc(p,i)].filter(Boolean).join(' '))}</small><span>${esc(bubbles(p).map(x=>x.text).join(' / '))}</span></button></div>
        <div class="toolsC">${btn('edit','画面')+btn('wear','换衣')+btn('talk','对白')+btn('draw',p.image?'重画':'生成')}</div>
    </section>`).join('');
    for(const img of $('#comicPages').querySelectorAll('img')){
        const p=b.pages[+img.closest('[data-i]').dataset.i];
        db.thumbUrl(p.image).then(x=>img.src=x.url).catch(()=>img.alt='图片缺失');
    }
}
function sheet(title,html,done){
    $('#panelTitle').textContent=title;
    $('#panelFields').innerHTML=html;
    $('#panelDone').onclick=()=>{if(done()!==false)closeSheet();};
    openSheet('panel');$('#panelFields').scrollTop=0;
}
const field=(id,label,value,rows=2)=>`<label>${label}<textarea class="line" id="${id}" rows="${rows}">${esc(value||'')}</textarea></label>`;
const check=(id,label,value)=>`<label class="checkC"><input id="${id}" type="checkbox" ${value?'checked':''}>${esc(label)}</label>`;
function actors(keys){
    const all={...D().characters,...A().projectCast};
    return '<div class="actorsC">'+(Object.keys(all).length?'':'请先到角色页添加角色')+Object.keys(all).map(k=>`<label><input type="checkbox" value="${esc(k)}" ${keys.includes(k)?'checked':''}>${esc(all[k].name)}</label>`).join('')+'</div>';
}
const chosen=()=>Array.from($('#panelFields').querySelectorAll('.actorsC input:checked'),x=>x.value);
function edit(i,insert=false){
    const p=insert?empty():book.pages[i];
    sheet('第 '+(i+1)+' 格','<button id="writePanel" class="act" data-ic="wand">AI 补写本格</button>'+field('cScene','画面、动作与表情',p.scene,3)+field('cCamera','镜头与构图',p.camera,1)+field('cTalk','首句对白',bubbles(p)[0]?.text)+
        check('cAll','沿用整话角色',!p.cast)+actors(panelCast(p))+(i?check('cRef','用上一格作垫图',p.prev):''),()=>{
        const scene=$('#cScene').value.trim(),line=$('#cTalk').value.trim();
        if(!scene&&!line&&!p.image){toast('请先写画面或对白');return false;}
        p.scene=scene;p.camera=$('#cCamera').value.trim();p.prev=!!$('#cRef')?.checked;
        const bs=bubbles(p);if(line)bs[0]={...(bs[0]?.auto&&bs[0].text!==line?{}:bs[0]),text:line};else bs.shift();
        setLines(p,bs);
        p.cast=$('#cAll').checked?null:chosen();
        if(insert)book.pages.splice(i,0,p);
        touch(book);pages();
        if(insert)$('#comicPages').children[i].scrollIntoView({block:'nearest'});
    });
    $('#writePanel').onclick=async e=>{
        const btn=e.currentTarget,inputs=['#cScene','#cCamera','#cTalk'].map(id=>$(id));
        const before=inputs.map(el=>el.value);
        if(before.every(v=>v.trim()))return toast('清空需要重写的字段，再让 AI 补写');
        if(!book.story.trim()&&!before.some(v=>v.trim())&&!i)return toast('先写一句剧情或画面');
        btn.disabled=true;btn.textContent='正在补写…';
        try{
            const data={剧情:book.story,前文:book.pages.slice(Math.max(0,i-3),i).map(x=>x.scene),人物:names($('#cAll').checked?book.cast:chosen()),画面:before[0],镜头:before[1],对白:before[2]};
            const raw=await AI.askLLM('只写当前一格漫画。结合已有内容补齐空白，输出 JSON {"scene":"画面、动作、表情、背景","camera":"镜头","dialogue":"简短对白"}',JSON.stringify(data),{fn:'comic'});
            const result=AI.pickJson(raw);
            if(!btn.isConnected||!$('#sh-panel').classList.contains('on'))return;
            if(!result?.scene&&!result?.camera&&!result?.dialogue)throw Error('没有返回可用的分镜');
            inputs.forEach((el,n)=>{if(!el.value.trim())el.value=result[['scene','camera','dialogue'][n]]||'';});
        }catch(err){toast(errText(err));}finally{btn.disabled=false;btn.textContent='AI 补写本格';}
    };
    $('#cAll').onchange=()=>$('.actorsC').hidden=$('#cAll').checked;
    $('#cAll').onchange();
}
function clothing(i){
    const p=book.pages[i],cast=panelCast(p).filter(person),prev=looks(book,i);
    if(!cast.length)return toast('先选择出场角色');
    const closet=D().outfits||{};
    sheet('第 '+(i+1)+' 格穿搭',cast.map((k,n)=>{
        const c=person(k),current={...c,...prev[k]};
        const opts=new Map([...(c.outfits||[]),...Object.values(closet)].map(o=>[o.id,o]));
        return '<label>'+esc(c.name)+'<select class="line" id="dress'+n+'"><option value="">跟随画面描述</option>'+
            [...opts.values()].filter(o=>!isAccessory(o)).map(o=>'<option value="'+esc(o.id)+'" '+(current.outfitMode==='fixed'&&current.outfitId===o.id?'selected':'')+'>'+esc(o.name)+'</option>').join('')+'</select></label>';
    }).join('')+check('keepLook','后续分镜沿用',p.continueLook),()=>{
        p.looks={};p.continueLook=$('#keepLook').checked;
        cast.forEach((k,n)=>{const id=$('#dress'+n).value;p.looks[k]={...prev[k],outfitMode:id?'fixed':'story',outfitId:id};});
        touch(book);pages();
    });
}
function replace(p,next){
    if(p.image)(p.versions||=[]).push({image:p.image,sent:p.sent});
    p.image=next.image;p.sent=next.sent;resetAuto(p);
}
async function draw(ids){
    if(job)return toast('请等当前生成结束');
    if(!hasKey())return toast('请先设置 NovelAI 密钥');
    const b=book,ctl=new AbortController();
    const targets=ids.map(i=>b.pages[i]);
    if(targets.some(p=>!p.scene?.trim()))return toast('请先补上待画分镜的画面描述');
    if(!b.style.free&&!await ask({title:'生成 '+ids.length+' 格？',desc:'可能消耗 Anlas',ok:'生成'}))return;
    job={b,ctl};pages();list();
    try{
        for(const p of targets){
            if(ctl.signal.aborted)break;
            const i=b.pages.indexOf(p);if(i<0)continue;
            const prev=b.pages[i-1],s=structuredClone(b.style);
            s.cast=p.cast||b.cast;s.looks=looks(b,i);
            if(s.cast.some(k=>!person(k)))throw Error('有角色已移除，请重新选择');
            if(s.active&&M.resolveTicket(D(),s.active))s.artistNeg=M.ticketNeg(D(),s.active);
            s.free=!!(s.free||A().gen.free);
            s.pos=[p.scene,p.camera,'single panel, no speech bubbles, no text'].filter(Boolean).join(', ');
            if(p.prev){
                if(!prev?.image)throw Error('请先生成上一格，或关闭上一格垫图');
                s.ref={path:prev.image,strength:.7,noise:0};
            }
            const item=await genOne(s,{from:'漫画',signal:ctl.signal});
            replace(p,{image:item.url,sent:item.sent});touch(b);
            if(book===b)pages();
        }
    }catch(e){if(!ctl.signal.aborted)toast(errText(e));}
    finally{job=null;pages();list();}
}
async function makeComic(b){
    if(job||writing)return;
    if(!b.story.trim()){toast('先写一段剧情');$('#comicStory').focus();return;}
    if(!hasKey())return toast('请先设置 NovelAI 密钥');
    if(!AI.currentApi()?.model||!AI.currentApi()?.url)return toast('请先在 AI 预设里添加分镜接口');
    const ok=await storyboard();
    if(ok&&book===b&&topPage()==='comicEdit'&&!job)await draw(b.pages.flatMap((p,i)=>p.image?[]:[i]));
}
async function storyboard(){
    if(writing||job)return;
    const b=book,story=b.story.trim(),el=$('#comicStoryboard');
    if(!story)return $('#comicStory').focus();
    writing=b;pages();list();el.disabled=true;el.textContent='分镜中…';
    try{
        const raw=await AI.askLLM('把剧情拆成 1 到 6 格漫画，接着前文写，不重复。只返回 JSON {"pages":[{"scene":"画面、动作、表情和背景","camera":"镜头","dialogue":"对白","cast":["出场角色名字"]}]}',JSON.stringify({剧情:story,前文:b.pages.slice(-6).map(p=>[p.scene,p.dialogue]),人物:b.cast.map(k=>person(k)?.name)}),{fn:'comic'});
        const rows=AI.pickJson(raw)?.pages;
        const scenes=Array.isArray(rows)?rows.filter(p=>typeof p?.scene==='string'&&p.scene.trim()):[];
        if(!scenes.length)throw Error('未得到有效分镜');
        for(const row of scenes.slice(0,6)){
            const cast=b.cast.filter(k=>row.cast?.includes?.(person(k)?.name));
            b.pages.push({...empty(),scene:String(row.scene),camera:String(row.camera||''),dialogue:String(row.dialogue||''),cast:cast.length?cast:null});
        }
        touch(b);return true;
    }catch(e){toast(errText(e));}finally{writing=null;el.disabled=false;pages();list();}
}
async function addImage(p){
    const b=book,choice=await pick('加入图片',[{v:'history',t:'生图历史',ic:'clock'},{v:'album',t:'相册',ic:'img'}]);
    function put(path){
        const frame=p||empty();replace(frame,{image:path});
        if(!p)b.pages.push(frame);touch(b);if(b===book)pages();
    }
    if(choice==='history')return pickFromHistory(put,'加入漫画');
    if(choice!=='album')return;
    const input=document.createElement('input');input.type='file';input.accept='image/*';input.multiple=!p;
    input.onchange=async()=>{try{for(const file of input.files)put((await db.putImage(file)).path);}catch(e){toast(errText(e));}};
    input.click();
}
async function more(i){
    const p=book.pages[i],opts=[{v:'insert',t:'在后面插一格'},{v:'image',t:'从历史或相册换图'}];
    if(i)opts.push({v:'up',t:'上移'});
    if(i<book.pages.length-1)opts.push({v:'down',t:'下移'});
    if(p.versions?.length)opts.push({v:'restore',t:'恢复旧图 '+p.versions.length+' 版'});
    opts.push({v:'remove',t:'删除这格',danger:true});
    const a=await pick('第 '+(i+1)+' 格',opts);
    if(!a)return;
    if(a==='insert')return edit(i+1,true);
    if(a==='image')return addImage(p);
    if(a==='restore'){
        const v=await pick('恢复旧图',p.versions.map((x,n)=>({v:n,t:'第 '+(n+1)+' 版',sub:x.sent?.prompt?.slice(-40)})));
        if(v==null)return;
        replace(p,p.versions.splice(v,1)[0]);
    }else if(a==='remove'){
        if(!await ask({title:'删除第 '+(i+1)+' 格？',danger:true,ok:'删除'}))return;
        book.pages.splice(i,1);
    }else book.pages.splice(i+(a==='up'?-1:1),0,book.pages.splice(i,1)[0]);
    touch(book);pages();
}
function setLines(p,bs){p.bubbles=bs;p.dialogue=bs.map(b=>b.text).join('\n');}
function dialogue(p,add=false){
    const bs=bubbles(p).map(o=>({...o}));
    function append(){bs.push({text:'',kind:3});}
    if(!bs.length||add)append();
    sheet('对白与旁白','<div id="linesC"></div><button id="lineAdd">＋ 添加对白</button>',()=>{
        setLines(p,bs.filter(x=>x.text.trim()));touch(book);pages();if(topPage()==='comicReader')reader();
    });
    function render(){
        $('#linesC').innerHTML=bs.map((o,n)=>`<div>${field('line'+n,'第 '+(n+1)+' 句',o.text)}
          <select class="line" aria-label="气泡类型">${['左侧气泡','右侧气泡','图内旁白','图下对白'].map((t,j)=>'<option '+(j===(outside(o)?3:o.kind||0)?'selected':'')+'>'+t+'</option>').join('')}</select>
          <input aria-label="字号" type="range" min="70" max="150" value="${Number(o.scale)||100}"><button>删除</button></div>`).join('');
        [...$('#linesC').children].forEach((el,n)=>{
            el.querySelector('textarea').oninput=e=>{
                if(bs[n].auto)bs[n]={kind:3,scale:bs[n].scale};
                bs[n].text=e.target.value;
            };
            el.querySelector('select').onchange=e=>Object.assign(bs[n],{kind:e.target.selectedIndex,manual:true,auto:false});
            el.querySelector('input').oninput=e=>{
                if(bs[n].auto)bs[n]={text:bs[n].text,kind:3};
                bs[n].scale=+e.target.value;
            };
            el.querySelector('button').onclick=()=>{bs.splice(n,1);render();};
        });
    }
    $('#lineAdd').onclick=()=>{append();render();$('#line'+(bs.length-1)).focus();};
    render();
}
function read(i){index=i;push('comicReader');}
async function reader(){
    const token=++reading,p=book.pages[index],image=$('#readerImage');
    $('#readerTitle').textContent=book.name;$('#readerPlace').hidden=!p.image||!bubbles(p).length;
    $('#readerCount').textContent=(index+1)+' / '+book.pages.length;
    $('#readerDialog').textContent=p.image?(bubbles(p).some(b=>!outside(b))?'拖动气泡调整位置':''):p.scene;
    $('#readerPrev').disabled=!index;$('#readerNext').disabled=index===book.pages.length-1;
    image.hidden=!p.image;$('#readerSave').disabled=!p.image;
    if(p.image)try{
        const c=await comicFrame(p);
        if(token===reading){image.src=c.toDataURL();image._boxes=c.boxes;image._ratio=c.artRatio;}
    }catch(e){image.hidden=true;toast(errText(e));}
}
let placing=null;
async function arrangeLines(b,targets){
    if(placing){placing.abort();return;}
    const eligible=targets.filter(p=>p.image&&bubbles(p).some(movable));
    if(!eligible.length)return toast('没有需要自动排版的对白');
    const api=AI.currentApi();
    if(!api?.model||!api.url)return toast('请在 AI 预设里配置识图模型，当前使用图下对白');
    const ok=await ask({title:'AI 排对白',desc:'将 '+eligible.length+' 张缩略图发送到已配置的 '+api.model+' 识图，可能产生费用。手动位置保留，空白不足时放在图下。',ok:'开始排版'});
    if(!ok||placing)return;
    const ctl=placing=new AbortController();
    let placed=0,failed=0,below=0;
    try{
        for(const [i,p] of eligible.entries()){
            if(ctl.signal.aborted||AI.currentApi()?.url!==api.url)break;
            for(const id of ['#autoPlace','#readerPlace'])$(id).textContent='停止 '+(i+1)+'/'+eligible.length;
            const key=p.image,before=JSON.stringify(bubbles(p));
            try{
                const bs=await arrange(p,ctl.signal);
                if(ctl.signal.aborted)break;
                if(p.image!==key||JSON.stringify(bubbles(p))!==before||!b.pages.includes(p))continue;
                placed+=bs.filter(x=>movable(x)&&!outside(x)).length;
                below+=bs.filter(x=>movable(x)&&outside(x)).length;
                setLines(p,bs);touch(b);
                if(book===b&&topPage()==='comicReader'&&b.pages[index]===p)reader();
            }catch(e){
                if(ctl.signal.aborted)break;
                failed++;
                if(p.image===key&&JSON.stringify(bubbles(p))===before){
                    resetAuto(p);touch(b);
                    if(book===b&&topPage()==='comicReader'&&b.pages[index]===p)reader();
                }
            }
        }
    }finally{
        placing=null;
        for(const id of ['#autoPlace','#readerPlace'])$(id).textContent='AI 排对白';
        toast((ctl.signal.aborted?'已停止 ':'')+'图内 '+placed+' 句，图下 '+below+' 句'+(failed?'，识图失败 '+failed+' 格，已放图下':''));
    }
}
function resetAuto(p){
    if(bubbles(p).some(b=>b.auto))setLines(p,bubbles(p).map(b=>b.auto?{text:b.text,scale:b.scale,kind:3}:b));
}
export function initComic(){
    $('#autoPlace').onclick=()=>arrangeLines(book,book.pages);
    $('#readerPlace').onclick=()=>arrangeLines(book,[book.pages[index]]);
    onTab.comic=onTab['comic:back']=list;
    onPage['comicEdit:back']=pages;
    $('#comicQ').oninput=list;
    $('#storyDraft').oninput=e=>{A().comicDraft=e.target.value;save();};
    $('#storyMake').onclick=async()=>{
        const story=$('#storyDraft').value.trim();
        if(!story){$('#storyDraft').focus();return toast('先写一段剧情');}
        if(job||writing)return;
        if(!hasKey())return toast('请先设置 NovelAI 密钥');
        if(!AI.currentApi()?.model||!AI.currentApi()?.url)return toast('请先在 AI 预设里添加分镜接口');
        const b=await create(undefined,story);
        A().comicDraft='';save();list();push('comicEdit',b.id);
        await makeComic(b);
    };
    $('#comicNew').onclick=async()=>{const b=await create();if(b){list();push('comicEdit',b.id);}};
    $('#comicGrid').onclick=e=>{const el=e.target.closest('[data-id]');if(el)push('comicEdit',el.dataset.id);};
    onPage.comicEdit=id=>{
        book=books().find(x=>x.id===id);if(!book)return back();
        book.cast||=[];book.style||=setup();book.story||='';
        $('#comicTitle').textContent=book.name;$('#comicStory').value=book.story;
        $('.comic-edit-scroll').scrollTop=0;pages();
    };
    $('#comicRename').onclick=async()=>{
        const name=await ask({title:'漫画名字',input:book.name,ok:'保存'});
        if(name){book.name=name;$('#comicTitle').textContent=name;touch(book);}
    };
    $('#comicStory').oninput=e=>{book.story=e.target.value;touch(book);};
    $('#comicStyle').onclick=async()=>{
        const d=D(),refs=[...Object.keys(d.groups).map(id=>({type:'group',id})),...Object.keys(d.artists).map(id=>({type:'artist',id}))];
        const i=await pick('整话画风',[{v:'sync',t:'同步生图页画风和参数',sub:'保留本话角色与穿搭'},{v:'off',t:'不用画师'},...refs.map((r,n)=>({v:n,t:M.ticketName(d,r)}))]);
        if(i==null)return;
        if(i==='sync')book.style={...setup(),looks:book.style.looks};
        else{
            const r=refs[i]||null;
            Object.assign(book.style,{active:r,artistText:r?M.ticketString(d,r):'',artistName:r?M.ticketName(d,r):'',artistNeg:M.ticketNeg(d,r)});
        }
        touch(book);pages();
    };
    $('#comicCast').onclick=()=>sheet('整话角色',actors(book.cast)||'',()=>{book.cast=chosen();touch(book);pages();});
    $('#comicStoryboard').onclick=()=>{if(job?.b!==book)storyboard();};
    $('#panelAdd').onclick=()=>edit(book.pages.length,true);
    $('#comicImport').onclick=()=>addImage();
    $('#comicPages').onclick=e=>{
        const el=e.target.closest('[data-act]');if(!el)return;
        const i=+el.closest('[data-i]').dataset.i,p=book.pages[i];
        if(job?.b===book&&el.dataset.act!=='read')return toast('请先停止生成再修改分镜');
        ({read:()=>read(i),image:()=>addImage(p),more:()=>more(i),edit:()=>edit(i),talk:()=>dialogue(p),wear:()=>clothing(i),draw:()=>draw([i])})[el.dataset.act]();
    };
    $('#trialDraw').onclick=()=>draw([0]);
    $('#comicDraw').onclick=()=>{
        if(job){job.ctl.abort();pages();return;}
        if(!book.pages.length)return makeComic(book);
        const ids=book.pages.flatMap((p,i)=>p.image?[]:[i]);
        if(!ids.length)return read(0);
        draw(ids);
    };
    $('#comicLayout').onclick=async()=>{
        const v=await pick('整话导出排版',Object.entries(layouts).map(([v,l])=>({v,t:l.name})),book.layout||'single');
        if(v){book.layout=v;touch(book);pages();}
    };
    $('#episode').onclick=async e=>{
        const b=e.currentTarget;b.disabled=true;
        try{await exportEpisode(book);}catch(e){toast(errText(e));}finally{b.disabled=false;}
    };
    $('#comicRead').onclick=()=>book.pages.length?read(0):toast('先添加一格');
    onPage.comicReader=reader;
    const image=$('#readerImage');
    image.draggable=false;
    let drag;
    function point(e){
        const r=image.getBoundingClientRect(),k=Math.min(r.width/image.naturalWidth,r.height/image.naturalHeight);
        return [(e.clientX-r.left-r.width/2)/(k*image.naturalWidth)+.5,(e.clientY-r.top-r.height/2)/(k*image.naturalHeight)+.5];
    }
    image.onpointerdown=e=>{
        const [x,y]=point(e),n=image._boxes?.findLastIndex(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h);
        if(n==null||n<0)return;
        const p=book.pages[index],bs=bubbles(p);
        drag={n:image._boxes[n].n,p,bs};image.setPointerCapture(e.pointerId);
    };
    image.onpointerup=e=>{
        if(!drag||!image.hasPointerCapture(e.pointerId))return;
        const {p,bs,n}=drag;drag=null;
        const [x,y]=point(e);
        Object.assign(bs[n],{manual:true,auto:false,bx:Math.min(1,Math.max(0,x)),by:Math.min(1,Math.max(0,y/image._ratio))});
        setLines(p,bs);touch(book);reader();
    };
    image.onpointercancel=()=>drag=null;
    $('#readerPrev').onclick=()=>{index--;reader();};
    $('#readerNext').onclick=()=>{index++;reader();};
    $('#readerEdit').onclick=()=>dialogue(book.pages[index]);
    $('#readerAdd').onclick=()=>dialogue(book.pages[index],true);
    $('#readerSave').onclick=async()=>{
        const p=book.pages[index];if(!p?.image)return;
        try{const result=await saveToAlbum((await comicFrame(p)).toDataURL(),book.name+'-'+(index+1)+'.png');toast(result==='album'?'已存到相册「智库」':'已开始下载');}catch(e){toast(errText(e));}
    };
}
