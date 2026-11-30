'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync('product/docs/sync-realtime.js','utf8'),op=require('./op.json');
assert.equal(src.split(op.old).length,2);
function rig(code,{initial={rev:3,seq:10},failure='',store=new Map([['room-A/cf',JSON.stringify(initial)]])}={}){
 let key='room-A/cf',socket={markRecovered(){marks++}},generation=1,marks=0,pulls=0,writes=0,readAfterWrite=false;const timers=[];
 const storage={getItem(k){if(failure==='read'||failure==='readback'&&readAfterWrite)throw Error('unreadable');return store.get(k)??null},setItem(k,v){writes++;if(failure==='quota')throw Error('quota');if(failure!=='lost')store.set(k,v);readAfterWrite=true}};
 const h=new Function('localStorage','clavePullRelay','pullDelRelay','setTimeout','getSocket','getGeneration',`let reintentoMs=1000,intentosSeguidos=0,_paginasPull=0,ws=getSocket(),_conexionGeneracion=getGeneration();${code};return {run:m=>{ws=getSocket();_conexionGeneracion=getGeneration();recibirPaginaPull(m)},fire:i=>{ws=getSocket();_conexionGeneracion=getGeneration();timersDummy(i)}};`.replace('timersDummy(i)','arguments[6][i]()'))(storage,()=>key,()=>pulls++,(fn)=>timers.push(fn),()=>socket,()=>generation,timers);
 return {run:h.run,fire:h.fire,store,changeFailure:v=>{failure=v;readAfterWrite=false},switchScope:()=>{key='room-B/cf';generation++;socket={markRecovered(){marks++}}},reconnect:()=>{generation++;socket={markRecovered(){marks++}}},state:()=>({cursor:JSON.parse(store.get(key)||'null'),marks,pulls,writes,timers:timers.length})};
}
test('W17 W71 original RED, candidate rejects quota and does not chain pages',()=>{
 const a=rig(op.old,{failure:'quota'});a.run({rev:3,seq:11,more:false});assert.equal(a.state().marks,1);
 for(const failure of ['quota','lost','read','readback']){
  const r=rig(op.next,{failure});
  for(let i=0;i<17;i++)r.run({rev:3,seq:11+i,more:true});
  r.run({rev:3,seq:40,more:false});assert.equal(r.state().marks,0,failure);assert.equal(r.state().pulls,0,failure);assert.equal(r.state().timers,0,failure);
 }
});
test('W17 successful retry reopens with stored cursor and then declares recovered',()=>{
 const r=rig(op.next,{failure:'quota'});r.run({rev:3,seq:20,more:false});
 assert.equal(r.state().marks,0);assert.deepEqual(r.state().cursor,{rev:3,seq:10});
 const reopened=rig(op.next,{store:r.store});assert.deepEqual(reopened.state().cursor,{rev:3,seq:10});
 reopened.run({rev:3,seq:20,more:false});assert.equal(reopened.state().marks,1);assert.deepEqual(reopened.state().cursor,{rev:3,seq:20});
});
test('W18 original RED, candidate preserves high-water within same revision',()=>{
 for(const [code,seq,marks] of [[op.old,10,1],[op.next,20,0]]){const r=rig(code);r.run({rev:3,seq:20,more:true});r.run({rev:3,seq:10,more:false});assert.equal(r.state().cursor.seq,seq);assert.equal(r.state().marks,marks)}
});
test('W18 different revision preserves existing reset contract, final duplicate may finish',()=>{
 const r=rig(op.next);r.run({rev:4,seq:1,more:true});assert.deepEqual(r.state().cursor,{rev:4,seq:1});r.run({rev:4,seq:1,more:false});assert.equal(r.state().marks,1);
});
test('W18 1000 generated same-revision histories never regress cursor',()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 for(let i=0;i<1000;i++){const r=rig(op.next);let max=10;for(let j=0;j<20;j++){const seq=rnd(100);r.run({rev:3,seq,more:false});max=Math.max(max,seq);assert.equal(r.state().cursor.seq,max)}}
});
test('invalid cursor input fails closed',()=>{
 for(const m of [{rev:3,seq:-1},{rev:3,seq:1.5},{rev:3,seq:Number.MAX_SAFE_INTEGER+1},{rev:3,seq:null},{rev:"3",seq:20}]){const r=rig(op.next);r.run(m);assert.equal(r.state().writes,0);assert.equal(r.state().marks,0)}
});
test('delayed pagination continues only in its original socket, generation and scope',()=>{
 for(const action of [null,'switchScope','reconnect']){const r=rig(op.next);for(let i=0;i<16;i++)r.run({rev:3,seq:11+i,more:true});assert.equal(r.state().pulls,15);assert.equal(r.state().timers,1);if(action)r[action]();r.fire(0);assert.equal(r.state().pulls,action?15:16)}
});
