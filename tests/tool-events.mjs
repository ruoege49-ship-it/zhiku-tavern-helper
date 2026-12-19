import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const rt=fs.readFileSync(new URL('../runtime.js',import.meta.url),'utf8');
assert.match(rt,/toolPluginCompat: true,/);
const src=rt.slice(rt.indexOf('const __mod_translate ='),rt.indexOf('const __mod_chars ='));
const state={options:{toolPluginCompat:true,apiActive:'x',apis:[{id:'x',url:'https://test.invalid',key:'fixture-secret',model:'fixture'}]},aiPresets:{active:'plain'}};
const events=[],sent=[];
const ctx={eventTypes:{CHAT_COMPLETION_PROMPT_READY:'prompt',CHAT_COMPLETION_SETTINGS_READY:'settings'},
 eventSource:{async emit(key,data){
   events.push(key);
   assert.equal(data.type,'quiet');
   assert.ok(!JSON.stringify(data).includes('fixture-secret'));
   if(key==='prompt') data.chat=[{role:'system',content:'added'},...data.chat];
   else {
     assert.equal(data.messages[0].content,'added');
     data.tools=[{type:'function',function:{name:'submit_story_output'}}];
     data.tool_choice='auto';
     data.model='should-not-override';
     data.stream=true;
   }
 }}};
const env={__mod_store:{getData:()=>state},__shim:{getRequestHeaders:()=>({})},SillyTavern:{getContext:()=>ctx},console,URL,AbortController,
 fetch:async(url,init)=>{
   const body=JSON.parse(init.body);sent.push(url);
   assert.equal(body.tools[0].function.name,'submit_story_output');
   assert.equal(body.model,'fixture');
   assert.equal(body.stream,false);
   assert.equal(body.tool_choice,'auto');
   return Response.json({choices:[{message:{tool_calls:[{function:{name:'submit_story_output',arguments:'{"response":"forest"}'}}]}}]});
 }};
const api=vm.runInNewContext(src+'\n__mod_translate',env);
for(const direct of [true,false]){
 state.options.apis[0].bypass=direct;
 assert.equal(await api.askLLM('s','u',{fn:'comic'}),'forest');
 assert.equal(await api.askVision('s','u','data:image/png;base64,AA',{fn:'img'}),'forest');
}
assert.deepEqual(events,Array(4).fill(['prompt','settings']).flat());
assert.equal(sent.length,4);
