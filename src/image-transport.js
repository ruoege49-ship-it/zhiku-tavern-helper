// Copyright if love. SPDX-License-Identifier: LicenseRef-NoClaude-Noncommercial-1.0
// Cover both fetch and body reads, including hosts whose fetch wrapper ignores abort.
function imageTransport(send, timeoutMs = 180000) {
    const pending = new Set();
    async function request(url, init = {}) {
        if (typeof AbortController === 'undefined') return send(url, init);
        const ctrl = new AbortController();
        const until = Date.now() + timeoutMs;
        const fail = message => Object.assign(new Error(message), {name:'AbortError'});
        async function bounded(work) {
            let timer, cancel;
            const stopped = new Promise((_, reject) => {
                cancel = (reason) => {
                    reject(fail(reason));
                    ctrl.abort();
                };
            });
            const stop = () => cancel('生图已停止');
            pending.add(stop);
            init.signal?.addEventListener('abort',stop,{once:true});
            try {
                if(init.signal?.aborted || ctrl.signal.aborted)throw fail('生图已停止');
                timer = setTimeout(()=>cancel('生图请求超时，已停止等待。请先检查出图记录，再决定是否重试。'), Math.max(0,until-Date.now()));
                return await Promise.race([work(),stopped]);
            } finally {
                clearTimeout(timer);
                pending.delete(stop);
                init.signal?.removeEventListener('abort',stop);
            }
        }
        const response=await bounded(()=>send(url,{...init,signal:ctrl.signal}));
        return new Proxy(response,{get(target,prop){
            const value=Reflect.get(target,prop,target);
            if(typeof value!=='function')return value;
            if(['arrayBuffer','text','blob','json'].includes(prop))return (...args)=>bounded(()=>value.apply(target,args));
            return value.bind(target);
        }});
    }
    request.stop=()=>{for(const stop of pending)stop()};
    return request;
}
