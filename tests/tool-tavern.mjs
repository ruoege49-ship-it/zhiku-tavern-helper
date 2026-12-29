import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const rt=fs.readFileSync(new URL('../runtime.js',import.meta.url),'utf8');
const src=rt.slice(rt.indexOf('const __mod_translate ='),rt.indexOf('const __mod_chars ='));
const data={options:{apiActive:'test',apis:[{id:'test',url:'https://example.invalid',model:'fixture'}],toolPluginCompat:true}};
const output={choices:[{finish_reason:'tool_calls',message:{content:null,tool_calls:[{function:{name:'submit_story_output',arguments:'{"response":"forest"}'}}]}}]};
const listeners=new Map();
const ctx={
    mainApi:'openai',
    eventTypes:{GENERATION_STOPPED:'stop',CHAT_COMPLETION_PROMPT_READY:'prompt',CHAT_COMPLETION_SETTINGS_READY:'settings'},
    eventSource:{
        on:(key,fn)=>listeners.set(key,fn),
        removeListener:(key,fn)=>{if(listeners.get(key)===fn)listeners.delete(key)},
        emit:async(key,payload)=>listeners.get(key)?.(payload)
    },
    generateRaw:async()=>{fallback++;return 'normal'}
};
let custom=0,host=0,fallback=0,fail=false;
const env={
    __mod_store:{getData:()=>data},__shim:{getRequestHeaders:()=>({})},SillyTavern:{getContext:()=>ctx},console,URL,AbortController,
    DOC:{location:{origin:'https://example.invalid'},querySelector:()=>({src:'https://example.invalid/script.js'})},
    fetch:async()=>{custom++;data.options.toolPluginCompat=false;return new Response(JSON.stringify(output))},
    loadModule:async()=>({
        createRawPrompt:m=>m,cleanUpMessage:o=>o.getMessage.replace(/<image>[\s\S]*?<\/image>/gi,''),extractMessageFromData:d=>d.choices[0].message.content || '',
        async sendOpenAIRequest(type,messages){
            host++;
            assert.equal(type,'quiet');
            const other={messages:[{role:'user'}],max_tokens:256};
            await ctx.eventSource.emit('settings',other);
            assert.equal(other.max_tokens,256);
            const payload={messages:[...messages],max_tokens:256};
            await ctx.eventSource.emit('settings',payload);
            assert.equal(payload.max_tokens,16000);
            if(fail)throw new TypeError('network');
            return output;
        }
    })
};
const api=vm.runInNewContext(src.replaceAll('import(','loadModule(')+'\n__mod_translate',env);
assert.equal(await api.askLLM('task','input',{fn:'comic'}),'forest');
data.options.toolPluginCompat=true;
assert.equal(await api.askVision('task','input','data:image/png;base64,AA'),'forest');
assert.equal(custom,2);
data.options.apiActive='st';
assert.equal(await api.askLLM('task','input'),'normal');
data.options.toolPluginCompat=true;
assert.equal(await api.askLLM('task','input',{fn:'comic'}),'forest');
fail=true;
await assert.rejects(api.askLLM('task','input'),/network/);
assert.equal(listeners.size,0);
assert.equal(host,2);
assert.equal(fallback,1);
fail=false;
const page='<image>\n@page\nstreet\n@panel P1\nrain\n</image>';
const wrapper='<recorder_body>'+page.repeat(25)+'</recorder_body>';
output.choices=[{finish_reason:'stop',message:{content:'<think>'+page+'</think>'+wrapper}}];
assert.equal(await api.askLLM('task','input',{fn:'comic'}),wrapper);
assert.equal(await api.askLLM('task','input',{fn:'ill'}),'<think></think><recorder_body></recorder_body>');
assert.equal(host,4);
output.choices=[{message:{content:'<think>planning</think>',tool_calls:[{function:{name:'submit_story_output',arguments:'{"response":"forest"}'}}]}}];
assert.equal(await api.askLLM('task','input',{fn:'ill'}),'forest');
assert.equal(host,5);
output.choices=[{message:{content:[{type:'reasoning',text:'private'},{type:'tool_use',name:'submit_story_output',input:{response:'river'}}]}}];
assert.equal(await api.askLLM('task','input',{fn:'ill'}),'river');
assert.equal(host,6);
// Some adapters send a short preface, then the actual page in one final tool.
const caption = page.replace('rain', 'rain, Text: PROHIBITED_CONTENT');
const final = response => ({function:{name:'submit_story_output',arguments:JSON.stringify({response})}});
for (const active of ['st','test']) {
    data.options.apiActive=active;
    const request = async (choice,fn='comic') => {
        data.options.toolPluginCompat=true;
        output.choices=[choice];
        const n = host + custom;
        try { return await api.askLLM('task','input',{fn}); }
        finally { assert.equal(host + custom,n+1,'read the existing response once'); }
    };
    const mixed = {message:{content:'Here is your result.',tool_calls:[final(caption)]}};
    assert.equal(await request(mixed),caption);
    assert.equal(await request(mixed,'ill'),'Here is your result.');
    assert.equal(await request({message:{content:caption}}),caption);
    assert.equal(await request({message:{content:'safety'}},'ill'),'safety');
    assert.equal(await request({message:{content:'Note',tool_calls:[{function:{name:'hulu_content',arguments:{content:'Here',response:page}}}]}}),page);
    await assert.rejects(request({message:{content:'Note',tool_calls:[final(caption),final(page)]}}),/请求调用工具/);
    await assert.rejects(request({message:{content:'Note',tool_calls:[{function:{name:'submit_story_output',arguments:'{'}}]}}),/JSON/);
    assert.equal(await request({message:{content:page,tool_calls:[final(caption)]}}),page);
    assert.equal(await request({message:{content:'<think>'+page+'</think>OK',tool_calls:[final(caption)]}}),caption);
    await assert.rejects(request({finish_reason:'content_filter',...mixed}),/content_filter/);
    await assert.rejects(request({message:{content:'PROHIBITED_CONTENT',tool_calls:[final(page)]}}),/PROHIBITED_CONTENT/);
}
assert.equal(listeners.size,0);
console.log('PASS host tool-only output, request isolation and no resend on failure');
