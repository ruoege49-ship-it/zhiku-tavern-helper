import { $, $$, D, A, save, toast, errText, onSheet, openSheet, closeSheet, tab, saveFile, M, db } from './ui.js';
import { renderLib } from './lib.js';
import { renderGen, generate } from './app.js';
import qrcode from './vendor/qrcode.mjs';
import { stringToBytes } from './vendor/qrcode_UTF8.mjs';
qrcode.stringToBytes = stringToBytes;

const enc = new TextEncoder(), dec = new TextDecoder();
const b64url = bytes => { let s=''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); };
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/') + '='.repeat((4-s.length%4)%4)), c=>c.charCodeAt(0));
const hash9 = bytes => { let h=2166136261; for (const b of bytes) h=Math.imul(h^b,16777619); return String(h>>>0).padStart(9,'0').slice(-9); };
async function compressed(bytes) {
    if (!globalThis.CompressionStream) return { flag:'u', bytes };
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
    return { flag:'g', bytes:new Uint8Array(await new Response(stream).arrayBuffer()) };
}
async function decompressed(flag, bytes) {
    if (flag === 'u') return bytes;
    if (flag !== 'g' || !globalThis.DecompressionStream) throw new Error('这台设备不支持此口令的压缩格式');
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
export async function makeCode(payload) {
    const stripSecrets = value => {
        if (Array.isArray(value)) return value.map(stripSecrets);
        if (!value || typeof value !== 'object') return value;
        return Object.fromEntries(Object.entries(value).filter(([k])=>!/key|token|secret|password|api|url/i.test(k)).map(([k,v])=>[k,stripSecrets(v)]));
    };
    const safe = { type:payload.type, name:String(payload.name || '').slice(0,40), value:stripSecrets(payload.value) };
    if(payload.by) safe.by=String(payload.by).slice(0,30);
    if(payload.example && /^data:image\/jpeg;base64,/.test(payload.example)) safe.example=payload.example;
    if (!['group','artist','character','outfit','snippet','fixed','preset'].includes(safe.type)) throw new Error('不能分享这种内容');
    const {flag,bytes} = await compressed(enc.encode(JSON.stringify(safe)));
    const code = `智库口令 #ZK2 ${safe.name} ${hash9(bytes)}# ${flag}${b64url(bytes)}`;
    return code;
}
export async function readCode(text) {
    const match = String(text || '').match(/智库口令 #ZK2 ([^\n#]{1,40}) (\d{9})# ([ug])([A-Za-z0-9_-]+)/);
    if (!match) throw new Error('没有找到智库口令');
    const bytes = unb64(match[4]); if (hash9(bytes) !== match[2]) throw new Error('口令校验失败');
    const data = JSON.parse(dec.decode(await decompressed(match[3], bytes)));
    if (!data || !['group','artist','character','outfit','snippet','fixed','preset'].includes(data.type) || !data.value) throw new Error('口令内容无效');
    return data;
}
let incoming = null, outgoing = '', sharePayload = null, coverPath = '';
let codeView = 'text', qrData = '', includeImage = false, includeName = true, exampleData = '';
const loadImage = src => new Promise((ok,bad)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>bad(new Error('二维码图片打不开'));im.src=src;});
async function smallExample() {
    if(!coverPath)return '';
    if(exampleData)return exampleData;
    const im=await loadImage(await db.imageDataUrl(coverPath)),c=document.createElement('canvas');
    const scale=Math.min(1,256/Math.max(im.naturalWidth,im.naturalHeight));c.width=Math.max(1,Math.round(im.naturalWidth*scale));c.height=Math.max(1,Math.round(im.naturalHeight*scale));
    c.getContext('2d').drawImage(im,0,0,c.width,c.height);
    return exampleData=c.toDataURL('image/jpeg',.42);
}
async function showCodeView() {
    const textImageSkipped=codeView==='text' && includeImage;
    if(textImageSkipped)includeImage=false;
    $$('#codeTabs [data-kind]').forEach(b=>b.classList.toggle('on',b.dataset.kind===codeView));
    $('#codeText').hidden=codeView!=='text'; $('#codeQr').hidden=codeView!=='qr'; $('#codeCard').hidden=codeView!=='card';
    $('#codeImageCheck').classList.toggle('on',includeImage);
    $('#codeNameCheck').classList.toggle('on',includeName);
    $('#codeSigner').hidden=!includeName;
    if(!sharePayload)return;
    $('#codeNote').textContent=textImageSkipped?'口令文字放不下例图，已关闭例图':'';qrData='';
    try {
        const by=includeName ? $('#codeSigner').value.trim() : '';
        let example='';
        if(includeImage && codeView!=='text') example=await smallExample();
        outgoing=await makeCode({...sharePayload,by,example});
        $('#codeText').value=outgoing;
        if(codeView==='text')return;
        let qr=qrcode(0,'L');
        try{qr.addData(outgoing);qr.make();}
        catch(e){if(!example)throw e;includeImage=false;$('#codeImageCheck').classList.remove('on');outgoing=await makeCode({...sharePayload,by});qr=qrcode(0,'L');qr.addData(outgoing);qr.make();$('#codeNote').textContent='例图太大，二维码已自动关闭例图';}
        qrData=qr.createDataURL(5,4);
        if (codeView==='qr') $('#codeQr').innerHTML=`<img src="${qrData}" alt="智库口令二维码">`;
        else {
            const c=$('#codeCard'),x=c.getContext('2d'),im=await loadImage(qrData);c.width=720;c.height=920;
            x.fillStyle='#F3F2EF';x.fillRect(0,0,720,920);
            x.fillStyle='#1E1B18';x.font='600 48px sans-serif';x.fillText('智库',56,92);
            x.font='600 38px sans-serif';let name=$('#codeName').textContent;
            while(x.measureText(name).width>600 && name.length>1)name=name.slice(0,-1);
            x.fillText(name,56,168);x.drawImage(im,70,210,580,580);
            x.font='26px sans-serif';x.fillText('扫码收下这份分享',56,850);
        }
    } catch(e) { $('#codeNote').textContent=codeView==='text' ? errText(e) : '内容太长，二维码放不下；请复制口令发送'; }
}
export function shareItem(type, id) {
    const d=D(); let name='', value;
    if (type === 'group' || type === 'artist') { const ref={type,id}; name=M.ticketName(d,ref); value={ text:M.ticketString(d,ref), negative:M.ticketNeg(d,ref), note:M.resolveTicket(d,ref)?.item?.note || '' }; }
    else if (type === 'character') { value=d.characters[id]; name=value?.name; }
    else if (type === 'outfit') { value=d.outfits[id]; name=value?.name; }
    else if (type === 'fixed') { value=A().fixed.find(x=>x.id===id); name=value?.n; }
    else if (type === 'snippet') { value=A().snippets.find(x=>x.id===id); name=value?.name; }
    else if (type === 'preset') { value=d.aiPresets?.list?.[id]; name=value?.name; }
    if (!value) { toast('这项找不到了'); return; }
    openSheet('shareCode',{type,id,name,value});
}
export async function importCode(text) {
    try { incoming = await readCode(text); openSheet('codeIn'); return true; }
    catch (e) { toast(errText(e)); return false; }
}
export function openCodeScanner() { incoming=null;openSheet('codeIn'); }
async function collect() {
    if (!incoming) return;
    const d=D(), {type,name,value}=incoming;
    let target=null;
    if (type==='group' || type==='artist') { const ref=M.createFromString(d,{name,text:value.text,note:value.note || '',neg:value.negative || '',forceGroup:type==='group'});target=ref && M.resolveTicket(d,ref)?.item; }
    else if (type==='character') { const id=M.uid('c_'); target=(d.characters ||= {})[id]={...value,key:id,name}; }
    else if (type==='outfit') { const id=M.uid('o_'); target=(d.outfits ||= {})[id]={...value,id,name}; }
    else if (type==='fixed') (A().fixed ||= []).push({...value,id:M.uid('f')});
    else if (type==='snippet') (A().snippets ||= []).push({...value,id:M.uid('s')});
    else if (type==='preset') (d.aiPresets ||= {list:{}}).list[M.uid('p_')]={...value,name};
    if(incoming.example){try{const im=await db.putImage(incoming.example);if(target){if(['group','artist'].includes(type))(target.images ||= []).push({id:M.uid('i'),path:im.path,createdAt:Date.now()});else target[type==='character'?'avatar':'image']=im.path;}}catch(e){console.warn('[智库] 口令例图无法保存',e);}}
    save(); renderLib(); renderGen(); closeSheet(); toast('已收下');
}
export function initCodeShare() {
    onSheet.shareCode = async payload => {
        sharePayload=payload;includeImage=false;includeName=true;exampleData='';
        $('#codeName').textContent='分享 ' + payload.name;
        $('#codeText').value='正在生成…'; $('#codeNote').textContent='';codeView='text';qrData='';
        $('#codeSigner').value=A().shareNick || 'if love';
        $('#codeThumb').style.backgroundImage='';
        coverPath=['group','artist'].includes(payload.type) ? M.ticketCover(D(),{type:payload.type,id:payload.id})?.path : payload.value?.avatar || payload.value?.image || '';
        $('#codeImageToggle').hidden=!coverPath;
        if(coverPath)db.thumbUrl(coverPath).then(t=>{if($('#sh-shareCode').classList.contains('on'))$('#codeThumb').style.backgroundImage=`url("${t.url}")`;}).catch(()=>{});
        await showCodeView();
    };
    onSheet.codeIn = () => {
        $('#codeInName').textContent=incoming?.name || '';
        $('#codeInType').textContent=(({group:'画师串',artist:'画师',character:'角色',outfit:'衣服',fixed:'固定词',snippet:'片段',preset:'预设'})[incoming?.type] || '') + (incoming?.by ? `　署名 ${incoming.by}` : '');
        $('#codeInPreview').textContent=JSON.stringify(incoming?.value || {},null,2).slice(0,500);
        $('#codeTry').hidden = !['group','artist'].includes(incoming?.type);
        $('#codeCollect').hidden = !incoming;
    };
    $('#codeTabs').onclick=e=>{const b=e.target.closest('[data-kind]');if(!b)return;codeView=b.dataset.kind;showCodeView();};
    $('#codeImageToggle').onclick=()=>{includeImage=!includeImage;showCodeView();};
    $('#codeNameToggle').onclick=()=>{includeName=!includeName;showCodeView();};
    $('#codeSigner').onchange=()=>{A().shareNick=$('#codeSigner').value.trim();save();showCodeView();};
    $('#codeCopy').onclick=async()=>{try{await navigator.clipboard.writeText(outgoing);toast('已复制口令');}catch(e){toast(errText(e));}};
    $('#codeSend').onclick=async()=>{try{if(codeView==='card'){const blob=await new Promise(ok=>$('#codeCard').toBlob(ok,'image/png'));if(blob)await saveFile('智库分享.png',blob);}else if(codeView==='qr'){const blob=await (await fetch(qrData)).blob();await saveFile('智库二维码.png',blob);}else if(navigator.share)await navigator.share({text:outgoing,title:'智库口令'});else await navigator.clipboard.writeText(outgoing);}catch(e){if(e.name!=='AbortError')toast(errText(e));}};
    $('#codeImage').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const url=URL.createObjectURL(f),im=await loadImage(url),c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0);URL.revokeObjectURL(url);const pixels=ctx.getImageData(0,0,c.width,c.height);const found=globalThis.jsQR?.(pixels.data,c.width,c.height);if(!found)throw new Error('没有识别到二维码');await importCode(found.data);}catch(error){toast(errText(error));}};
    $('#codeCollect').onclick=collect;
    $('#codeTry').onclick=()=>{if(!incoming)return;const {text,negative}=incoming.value;closeSheet();tab('gen');generate({raw:{prompt:text,negative:negative || ''}});};
    const scan=async()=>{try{const text=await navigator.clipboard.readText();if(!text.includes('智库口令 #ZK2 '))return;const key=text.match(/#ZK2 [^#]+#/ )?.[0];if(!key||A().lastCodeSeen===key)return;A().lastCodeSeen=key;save();await importCode(text);}catch{}};
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)scan();});
    setTimeout(scan,1500);
}
