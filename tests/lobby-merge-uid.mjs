import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
// 0.9.31 共享服务器：换设备把旧身份的分享并过来
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zhiku-thumb-'));
let proc,base;
async function start(){
 proc=spawn(process.execPath,[fileURLToPath(new URL('../server/lobby.mjs',import.meta.url))],{env:{...process.env,PORT:'0',DATA_DIR:dir},stdio:['ignore','pipe','pipe']});
 const result=await Promise.race([once(proc.stdout,'data').then(([b])=>String(b)),once(proc,'exit').then(()=>{throw Error('Server exited')})]);
 const port=result.match(/ready (\d+)/)?.[1];assert(port,result);base='http://127.0.0.1:'+port;
}
async function stop(){if(proc && proc.exitCode===null){const p=once(proc,'exit');proc.kill();await p;}}
const owner='fixture-owner-123456789',other='fixture-reader-123456789';
const request=async(method,url,body,uid=owner)=>{const r=await fetch(base+url,{method,headers:{'Content-Type':'application/json','X-Piaoce-Uid':uid},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,json:await r.json().catch(()=>null)};};
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWZkAAAAASUVORK5CYII=';
const jpg='data:image/jpeg;base64,'+Buffer.from([255,216,255,224,0,16,74,70,73,70,0,1,1,0,0,1,0,1,0,0,255,217]).toString('base64');
const post=(extra={})=>({kind:'group',name:'P',nickname:'Fixture',note:'',tags:[],content:{artistString:'artist:one',members:[{tag:'one',weight:1}]},images:[{data:png,...extra}]});
try {
 await start();
 const made=await request('POST','/lobby/posts',post());assert.equal(made.status,201);
 assert.equal((await request('GET','/lobby/posts?mine=1',undefined,other)).json.total,0);
 const m=await request('POST','/lobby/merge-uid',{old:[owner,'bad']},other);assert.equal(m.json.moved,1);
 const mine=(await request('GET','/lobby/posts?mine=1',undefined,other)).json;assert.equal(mine.total,1);assert.equal(mine.items[0].mine,true);
 assert.equal((await request('GET','/lobby/posts?mine=1',undefined,owner)).json.total,0);
 assert.equal((await request('POST','/lobby/merge-uid',{old:[owner]},other)).json.moved,0);
 console.log('lobby merge-uid ok');
} finally { await stop(); fs.rmSync(dir,{recursive:true,force:true}); }
