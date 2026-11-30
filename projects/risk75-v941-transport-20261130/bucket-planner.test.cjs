'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {canonical,makePlanner}=require('./bucket-planner.cjs');
const source=fs.readFileSync(path.join(process.argv[2]||'product','docs/sync-realtime.js'),'utf8');
const line=source.split('\n').find(x=>x.includes('function firmaFicha(x)'));
assert.ok(line);const old=new Function(line+';return firmaFicha')();
const ficha=n=>({lista:'productos',dato:{id:'synthetic',nombre:n}});
const rec=n=>({key:'p:synthetic',value:ficha(n)});
function finish(pl,plan){for(const g of plan.groups)for(const c of g.chunks)pl.ack({scope:g.scope,rev:g.rev,bucket:g.bucket,id:c.id})}
test('known RED: exact historical hash collision suppresses a changed product',()=>{
 assert.equal(old(ficha('Aa')),old(ficha('B@')));assert.notEqual(canonical(ficha('Aa')),canonical(ficha('B@')));
});
test('bucket experiment: collision, unchanged replay, cold restart and scope separation',()=>{
 const pl=makePlanner({scope:'test/license-A/relay-A/v2'});const a=pl.plan([rec('Aa')]);assert.equal(a.groups.length,1);finish(pl,a);
 assert.equal(pl.plan([rec('Aa')]).groups.length,0);
 const prior=pl.signatures(),cold=makePlanner({scope:'test/license-A/relay-A/v2',prior});assert.equal(cold.plan([rec('Aa')]).groups.length,0);
 const b=cold.plan([rec('B@')]);assert.equal(b.groups.length,1);assert.notEqual(b.groups[0].digest,Object.values(prior)[0]);
 const g=b.groups[0];assert.equal(cold.ack({scope:'test/license-B/relay-A/v2',rev:g.rev,bucket:g.bucket,id:g.chunks[0].id}),false);
 finish(cold,b);assert.equal(cold.plan([rec('B@')]).groups.length,0);
});
test('evidence variants with same logical key retained, order independent',()=>{
 const a={key:'pay:a',value:{id:'a',opId:'x',amountCents:100}},b={key:'pay:a',value:{id:'a',opId:'y',amountCents:200}};
 const pl=makePlanner({scope:'synthetic'});const p=pl.plan([a,b]);assert.equal(p.groups.flatMap(g=>g.chunks.flatMap(c=>c.rows)).length,2);finish(pl,p);assert.equal(pl.plan([b,a]).groups.length,0);
});
test('partial ACK, stale ACK and replay never certify a different snapshot',()=>{
 const pl=makePlanner({scope:'synthetic',buckets:1,maxChunkBytes:130});
 const rows=Array.from({length:10},(_,i)=>({key:'k'+i,value:{id:'x'+i,n:'a'.repeat(30)}}));
 const a=pl.plan(rows),g=a.groups[0];assert.ok(g.chunks.length>1);
 assert.equal(pl.ack({scope:g.scope,rev:g.rev,bucket:g.bucket,id:g.chunks[0].id}),false);assert.deepEqual(pl.signatures(),{});
 const b=pl.plan(rows.map((r,i)=>i?r:{...r,value:{...r.value,n:'new'}}));
 assert.equal(pl.ack({scope:g.scope,rev:g.rev,bucket:g.bucket,id:g.chunks.at(-1).id}),false);assert.deepEqual(pl.signatures(),{});
 finish(pl,b);assert.equal(pl.plan(rows).groups.length,1);
});
test('1000 constructive collision pairs cannot be suppressed by old short hash equality',()=>{
 const pl=makePlanner({scope:'synthetic',cacheBytes:1024});
 for(let i=0;i<1000;i++){const prefix='prefix'+i;const a=rec(prefix+'Aa'),b=rec(prefix+'B@');assert.equal(old(a.value),old(b.value));finish(pl,pl.plan([a]));assert.equal(pl.plan([b]).groups.length,1);assert.ok(pl.cacheBytes()<=1024)}
});
test('deletion and oversize fail visibly; malformed non-JSON is rejected',()=>{
 const pl=makePlanner({scope:'synthetic',maxChunkBytes:120});finish(pl,pl.plan([rec('Aa')]));assert.equal(pl.plan([]).absent.length,1);assert.throws(()=>pl.plan([rec('x'.repeat(1000))]),/budget/);assert.throws(()=>canonical({n:NaN}),/non-JSON/);
});
