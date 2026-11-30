'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync('product/docs/sync-realtime.js','utf8');
const start=src.indexOf('  function recibirPaginaPull(m)'),end=src.indexOf('  function pullDelRelay()',start);
assert.ok(start>=0&&end>start);
const source=src.slice(start,end);
function rig({fail=false}={}){
 let cursor={rev:3,seq:10},recovered=0,pulls=0,timers=0;
 const run=new Function('localStorage','clavePullRelay','pullDelRelay','setTimeout','ws','let _paginasPull=0;'+source+';return recibirPaginaPull;')(
 {setItem(k,v){if(fail)throw Object.assign(Error('synthetic quota'),{name:'QuotaExceededError'});cursor=JSON.parse(v);}},
 ()=> 'synthetic-scope',()=>pulls++,()=>timers++,{markRecovered(){recovered++}});
 return {run,state:()=>({cursor,recovered,pulls,timers})};
}
test('KNOWN RED: failed cursor persistence still marks last page recovered',()=>{
 const r=rig({fail:true});r.run({rev:4,seq:11,more:false});
 assert.deepEqual(r.state(),{cursor:{rev:3,seq:10},recovered:1,pulls:0,timers:0});
});
test('KNOWN RED: failed persistence still schedules more pulls on stale cursor',()=>{
 const r=rig({fail:true});for(let i=0;i<17;i++)r.run({rev:4,seq:11,more:true});
 assert.deepEqual(r.state(),{cursor:{rev:3,seq:10},recovered:0,pulls:16,timers:1});
});
test('KNOWN RED: out-of-order page in same revision can regress saved seq',()=>{
 const r=rig();r.run({rev:3,seq:20,more:true});r.run({rev:3,seq:10,more:false});
 assert.deepEqual(r.state(),{cursor:{rev:3,seq:10},recovered:1,pulls:1,timers:0});
});
test('control: successful last page stores cursor before recovery marker',()=>{
 const r=rig();r.run({rev:4,seq:11,more:false});
 assert.deepEqual(r.state(),{cursor:{rev:4,seq:11},recovered:1,pulls:0,timers:0});
});
