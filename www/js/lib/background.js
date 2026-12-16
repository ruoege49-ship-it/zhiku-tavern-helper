const bridge=()=>globalThis.Capacitor?.getPlatform?.()==='android'?globalThis.Capacitor.Plugins?.ZhikuBackground:null;
let singles=0,batch=null,live=false;
export const protectedBatch=()=>live&&!!batch;
export async function beginBatch(total,done){
    batch={total,done};
    if(!bridge())return false;
    try{await bridge().update(batch);live=true;return true;}
    catch{live=false;return false;}
}
export async function progress(total,done){
    if(!protectedBatch())return;
    batch={total,done};
    try{await bridge().update(batch);}catch{live=false;}
}
async function release(){
    if(!bridge()||batch||singles)return;
    live=false;
    try{await bridge().end();}catch{}
}
export async function endBatch(){
    batch=null;
    if(singles&&bridge()){
        try{await bridge().update({});live=true;}catch{live=false;}
    }
    await release();
}
export async function protect(work){
    if(!bridge())return work();
    singles++;
    try{
        if(!batch&&singles===1){
            try{await bridge().update({});live=true;}catch{live=false;}
        }
        return await work();
    }finally{singles--;await release();}
}
export function backgroundDelay(ms){
    return live&&bridge()?bridge().delay({ms:Math.ceil(ms)}):new Promise(resolve=>setTimeout(resolve,ms));
}
export function controls(handler){
    bridge()?.addListener('control',({action})=>handler(action));
}
