import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = path => fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const src=read('src/index.js');
const fn=src.slice(src.indexOf('async function updateZhiku'),src.indexOf('async function startExtension'))
    .replace('import.meta.url','moduleURL').replace("import('../../../extensions.js')",'host');
const calls=[];
const env={URL, AbortSignal, location:{origin:'https://st.test'}, __PC_VERSION:'1',
    moduleURL:'https://st.test/scripts/extensions/third-party/my%20zk/index.js?v=1',
    host:{extensionTypes:{'third-party/my zk':'local'}},checkHost:()=>({getRequestHeaders:()=>({token:'test'})}),
    fetch:async(url,opts)=>{calls.push([String(url),opts]);return {ok:status===200,status,json:async()=>opts.method?result:{version}}}};
const update=vm.runInNewContext(fn+';updateZhiku',env);
let status=200,result={isUpToDate:false},version='1';
assert.equal(await update(),true);
assert.equal(calls[0][0],'/api/extensions/update');
assert.deepEqual(JSON.parse(calls[0][1].body),{extensionName:'my zk',global:false});
assert.equal(calls[0][1].headers.token,'test');
env.host.extensionTypes['third-party/my zk']='global';
result.isUpToDate=true;
assert.equal(await update(),false);
assert.equal(JSON.parse(calls[1][1].body).global,true);
assert.equal(calls[2][0],'https://st.test/scripts/extensions/third-party/my%20zk/manifest.json');
version='2';
assert.equal(await update(),true);
result={};
await assert.rejects(update,/没有返回更新结果/);
for(const [code,msg] of [[403,/管理员/],[404,/目录/],[500,/手动更新/]]){
    status=code;
    await assert.rejects(update,msg);
}
const n=calls.length;
env.host.extensionTypes={};
await assert.rejects(update,/范围/);
env.moduleURL='https://st.test/index.js';
await assert.rejects(update,/目录/);
assert.equal(calls.length,n);
assert.match(read('index.js'),/candidate.start\(updateZhiku\)/);
assert.match(read('runtime.js'),/await pcManualUpdate\(\)/);
