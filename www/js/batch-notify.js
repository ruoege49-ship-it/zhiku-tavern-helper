import { toast, tab } from './ui.js';
import * as N from './lib/nai.js';

const plugin = () => window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.LocalNotifications : null;
let paused = false, stopped = false, ready = false;
export async function startBatch(total) {
    paused = stopped = false;
    const p=plugin(); if(!p)return;
    try {
        const permission=await p.checkPermissions();
        if(permission.display!=='granted') await p.requestPermissions();
        if(!ready) {
            await p.registerActionTypes({types:[{id:'zk-batch',actions:[{id:'pause',title:'暂停'},{id:'stop',title:'停止',destructive:true}]}]});
            await p.addListener('localNotificationActionPerformed',event=>{
                if(event.actionId==='pause')paused=!paused;
                if(event.actionId==='stop'){stopped=true;N.stopQueue();}
                tab('gen');
            });
            ready=true;
        }
        await updateBatch(0,total);
        toast('批量出图已开始，锁屏可能会暂停');
    } catch(e) { console.warn('[智库] 通知不可用',e); }
}
export async function updateBatch(done,total,failed=0) {
    const p=plugin();if(!p)return;
    try {
        await p.cancel({notifications:[{id:2202}]});
        const fill=Math.round(done/Math.max(1,total)*10);
        await p.schedule({notifications:[{id:2202,title:`智库 批量 ${done}/${total}`,body:`${'━'.repeat(fill)}${'─'.repeat(10-fill)}${failed?`　失败 ${failed}`:''}`,actionTypeId:'zk-batch',ongoing:done<total}]});
    } catch(e){console.warn('[智库] 通知更新失败',e);}
}
export async function finishBatch(done,failed) {
    const p=plugin();if(!p)return;
    try { await p.cancel({notifications:[{id:2202}]});await p.schedule({notifications:[{id:2203,title:'智库 批量完成',body:`出完 ${done} 张　失败 ${failed}`,extra:{page:'gen'}}]}); } catch(e){console.warn('[智库] 完成通知失败',e);}
}
export async function waitBatch() {
    while(paused&&!stopped)await new Promise(r=>setTimeout(r,200));
    if(stopped)throw Object.assign(new Error('已停止'),{name:'AbortError'});
}
