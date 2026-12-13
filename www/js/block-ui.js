import { $, A, D, save, toast, onSheet, openSheet, closeSheet, longPress, esc, M, db } from './ui.js';
import { setBlocked } from './lib/extras.js';

const BUILTIN=['手总画坏','脸崩','画风太油','太像别人','不稳定','颜色脏','和别的串打架','不喜欢'];
let current=null, selected=new Set(), scopes={random:true,batch:true,share:false};
function render() {
    const reasons=[...BUILTIN,...(A().blockReasons || [])];
    $('#blockReasons').innerHTML=reasons.map(x=>`<button class="qf${selected.has(x)?' on':''}" data-reason="${esc(x)}">${esc(x)}</button>`).join('');
    for(const b of $('#blockScopes').querySelectorAll('[data-scope]')) b.querySelector('.box').classList.toggle('on',!!scopes[b.dataset.scope]);
}
export function openBlock(type,id,name,onDone=()=>{}) {
    current={type,id,name,onDone}; selected=new Set();scopes={random:true,batch:true,share:false};
    $('#blockTitle').textContent=`拉黑 ${name}`;$('#blockNote').value='';$('#blockThumb').style.backgroundImage='';
    const path=['group','artist'].includes(type) ? M.ticketCover(D(),{type,id})?.path : '';
    if(path)db.thumbUrl(path).then(t=>{if(current?.id===id)$('#blockThumb').style.backgroundImage=`url("${t.url}")`;}).catch(()=>{});
    openSheet('block');
}
export function initBlockUi() {
    onSheet.block=render;
    $('#blockReasons').onclick=e=>{const b=e.target.closest('[data-reason]');if(!b)return;const x=b.dataset.reason;selected.has(x)?selected.delete(x):selected.add(x);render();};
    longPress($('#blockReasons'),'[data-reason]',(_,b)=>{const x=b.dataset.reason;if(BUILTIN.includes(x))return;A().blockReasons=A().blockReasons.filter(y=>y!==x);save();render();toast('已删除原因');});
    $('#blockScopes').onclick=e=>{const b=e.target.closest('[data-scope]');if(!b)return;scopes[b.dataset.scope]=!scopes[b.dataset.scope];render();};
    $('#blockSave').onclick=()=>{
        if(!current)return;const note=$('#blockNote').value.trim();
        if(note && !BUILTIN.includes(note)) A().blockReasons=[note,...(A().blockReasons||[]).filter(x=>x!==note)].slice(0,12);
        setBlocked(D(),current.type,current.id,current.name,[...selected],note,scopes);
        save();closeSheet();current.onDone();toast('已拉黑');
    };
}
