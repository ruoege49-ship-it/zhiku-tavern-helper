import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const rt=fs.readFileSync(new URL('../runtime.js',import.meta.url),'utf8');
const src=rt.slice(rt.indexOf('let zkCleanFetch ='),rt.indexOf('async function askLLM('));
const state={options:{}},calls=[];
const w={location:{href:'https://test.invalid/'},fetch:()=>calls.push('page')};
const DOC={defaultView:w,body:{appendChild(){}},createElement:()=>({
    style:{},setAttribute(){},isConnected:true,remove(){},contentWindow:{fetch:()=>calls.push('isolated')}
})};
const api=vm.runInNewContext(src+'\n({zkFetch,zkToolText})',{DOC,URL,getData:()=>state});
const url='/api/backends/chat-completions/generate';
api.zkFetch(url);
state.options.toolPluginCompat=true;
w.fetch=()=>calls.push('plugin');
api.zkFetch(url);
w.fetch=()=>{calls.push('failure');throw Error('network')};
assert.throws(()=>api.zkFetch(url),/network/);
state.options.toolPluginCompat=false;
api.zkFetch(url);
assert.deepEqual(calls,['isolated','plugin','failure','isolated']);
const output=(name,args)=>({function:{name,arguments:JSON.stringify(args)}});
const response=(tool_calls,content=null)=>({choices:[{message:{content,tool_calls},finish_reason:'tool_calls'}]});
const page='<image>@page\ncomic\n@panel P1\nrainy street</image>';
for (const [name,key] of [['submit_story_output','response'],['transam_content','content'],['hulu_content','content'],['output_everything_here','response']]) {
    assert.equal(api.zkToolText(response([output(name,{[key]:page})])),page);
    assert.equal(api.zkToolText({content:[{type:'tool_use',name,input:{[key]:page}}]}),page);
}
assert.equal(api.zkToolText(response([output('default_api:submit_story_output',{response:page,content:'other'})])),page);
assert.equal(api.zkToolText({choices:[{message:{function_call:{name:'submit_story_output',arguments:{response:page}}}}]}),page);
for (const name of ['submit_story_part','read_turn_input','fetch_manuscript_reference','unknown']) {
    assert.throws(()=>api.zkToolText(response([output(name,{response:page})])),/请求调用工具/);
}
assert.throws(()=>api.zkToolText(response([output('submit_story_output',{response:' '})])),/缺少正文/);
const good=output('submit_story_output',{content:'forest'});
assert.equal(api.zkToolText(response([good])),'forest');
assert.equal(api.zkToolText(response([good],'normal')),'normal');
assert.equal(api.zkToolText({content:[{type:'tool_use',name:'submit_story_output',input:{story:'ink'}}]}),'ink');
assert.throws(()=>api.zkToolText(response([good,good])),/请求调用工具/);
assert.throws(()=>api.zkToolText(response([output('unknown',{text:'ignored'})])),/请求调用工具/);
assert.throws(()=>api.zkToolText(response([{function:{name:'submit_story_output',arguments:'{'}}])),/JSON/);
console.log('PASS optional plugin transport, output extraction and no tool execution');
