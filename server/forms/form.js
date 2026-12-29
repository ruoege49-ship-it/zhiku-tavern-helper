const form = document.querySelector('form');
const button = form.querySelector('button');
const initial = button.textContent;
const message = document.querySelector('[role=alert]');
let busy = false;
let lastBody, requestId;
form.addEventListener('input',()=>{ message.textContent=''; });
form.addEventListener('submit',async event=>{
    event.preventDefault();
    if (busy) return;
    const answers=new FormData(form);
    const survey=form.dataset.kind==='survey';
    const payload=survey ? {
        device:answers.get('device'), features:answers.getAll('features'),
        priority:answers.get('priority'), note:answers.get('note').trim()
    } : {
        area:answers.get('area'), description:answers.get('description').trim(),
        steps:answers.get('steps').trim()
    };
    if (survey && !payload.features.length) {
        message.textContent='请至少选一项常用功能。';
        form.querySelector('[name=features]').focus();
        return;
    }
    if (!survey && !payload.description) {
        message.textContent='请描述一下遇到的问题。';
        form.elements.description.focus();
        return;
    }
    const body=JSON.stringify(payload);
    if(lastBody!==body){
        lastBody=body;
        requestId=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
    }
    busy=true;
    button.disabled=true;
    message.textContent='';
    button.textContent='正在提交…';
    const abort=new AbortController();
    const timer=setTimeout(()=>abort.abort(),15000);
    try {
        const response=await fetch('submit/'+form.dataset.kind,{
            method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({id:requestId,answers:payload}),signal:abort.signal,
            credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'
        });
        if(response.status===429) throw Error('提交次数较多，请稍后重试。');
        if(response.status===400) throw Error('请检查必填项及内容长度后重试。');
        if(!response.ok || (await response.json()).saved!==true)throw Error();
        form.reset();
        form.hidden=true;
        document.getElementById('intro').hidden=true;
        const done=document.getElementById('done');
        done.hidden=false;
        done.focus();
    } catch(error) {
        message.textContent=(error.message.startsWith('请检查')||error.message.startsWith('提交次'))?error.message:'未确认收件，已保留填写内容，请重试。';
    } finally {
        clearTimeout(timer);
        busy=false;
        button.disabled=false;
        button.textContent=initial;
    }
});
