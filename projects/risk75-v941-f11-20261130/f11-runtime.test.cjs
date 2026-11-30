'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {browser}=require('./helpers/browser.cjs');
const core=require('../docs/core/payout-ledger.js');
const p=(id,opId,amountCents)=>({id,opId,status:'paid',locationId:'lab-rack',payeeId:'lab-payee',amountCents,items:[{kind:'sale',sourceId:'lab-sale',payeeId:'lab-payee',amountCents}]});
const a=p('a','x',100),b=p('b','x',100),c=p('b','y',200);
const send=async(app,records)=>{const cat=app.catalog();cat.payouts=records;cat.payoutConflicts=[];await app.OCSync.aplicarCatalogo(cat,null);};
const view=async app=>{const e=await app.request('/api/respaldo/exportar');return {payouts:e.payouts,conflicts:e.payoutConflicts,verified:core.verifiedPayouts(e.payouts,e.payoutConflicts)}};
test('runtime join control: one-shot receipt component excludes divergent money',async()=>{
 const app=browser();await send(app,[a,b,c]);const r=await view(app);
 assert.equal(r.conflicts.length,1);assert.equal(r.verified.length,0);
 assert.equal(r.conflicts[0].records.length,3);
});
test('runtime join RED: batching cannot change verified payments after equivalent alias',async()=>{
 const app=browser();await send(app,[a,b]);const middle=await view(app);
 assert.equal(middle.verified.length,1);assert.equal(middle.conflicts.length,0);
 await send(app,[c]);const r=await view(app);
 assert.equal(r.verified.length,0,'split arrival must exclude the same connected conflict as single batch');
 assert.equal(r.conflicts.length,1);assert.equal(r.conflicts[0].records.length,3);
});

test('runtime join: evidence survives backup round trip, forwarding and retry',async()=>{
 const app=browser();await send(app,[a,b]);
 const snapshot=await app.request('/api/respaldo/exportar');
 assert.equal(snapshot.payouts.length,1);assert.equal(snapshot.payoutAliases.length,1);
 const recovered=browser();await recovered.request('/api/respaldo/importar','POST',snapshot);
 const receiver=browser();await receiver.receive(recovered);
 const before=await receiver.request('/api/respaldo/exportar');
 assert.equal(before.payoutAliases.length,1);
 await send(receiver,[c]);await send(receiver,[a,b,c]);
 const result=await view(receiver);assert.equal(result.verified.length,0);assert.equal(result.conflicts.length,1);assert.equal(result.conflicts[0].records.length,3);
});
test('runtime join: all 24 permutations and partitions preserve the same conflict',async()=>{
 const orders=[[a,b,c],[a,c,b],[b,a,c],[b,c,a],[c,a,b],[c,b,a]];
 for(const order of orders)for(let mask=0;mask<4;mask++){
 const app=browser();let batch=[];
 for(let i=0;i<3;i++){batch.push(order[i]);if(i===2||(mask&(1<<i))){await send(app,batch);batch=[];}}
 const result=await view(app);
 assert.equal(result.verified.length,0,'mask '+mask);assert.equal(result.conflicts.length,1);
 assert.deepEqual(result.conflicts[0].records.map(p=>p.id+':'+p.opId).sort(),['a:x','b:x','b:y']);
 }
});
test('runtime join: same receipt replay cannot grow the alias set',async()=>{
 const app=browser();for(let i=0;i<10;i++)await send(app,[a,b]);
 const e=await app.request('/api/respaldo/exportar');assert.equal(e.payouts.length,1);assert.equal(e.payoutAliases.length,1);assert.equal(e.payoutConflicts.length,0);
});

test('F11 snapshot coherence: standalone alias, divergent alias and duplicate alias cannot be imported',async()=>{
 const app=browser();await send(app,[a,b]);const snapshot=await app.request('/api/respaldo/exportar');
 for(const invalid of [[p('orphan','z',100)],[{...b,amountCents:200,items:[{...b.items[0],amountCents:200}]}],[snapshot.payouts[0]]]){
  const target=browser();await assert.rejects(target.request('/api/respaldo/importar','POST',{...snapshot,payoutAliases:invalid}),/alias/i);
  assert.equal((await view(target)).verified.length,0);
 }
});
test('F11 complete snapshot guard accepts transitive equivalent aliases but not orphan components',()=>{
 const d=p('b','z',100),e=p('d','z',100);
 assert.equal(core.validateAliasSnapshot([a],[],[b,d,e]),null);
 assert.match(core.validateAliasSnapshot([a],[],[b,e]),/original/);
 assert.match(core.validateAliasSnapshot([a],[],[b,{...d,amountCents:200,items:[{...d.items[0],amountCents:200}]}]),/conflict/i);
});

test('F11 malformed remote alias conflict context returns an error, never throws',()=>{
 for(const bad of [{},[null],[{records:[null]}]])assert.match(core.validateAliasSnapshot([a],bad,[b]),/invalid/i);
});
test('F11 invalid remote complete sidecar is quarantined without creating money, survives replay and backup',async()=>{
 const app=browser();await send(app,[a]);
 const cat=app.catalog();cat.payoutAliases=[p('orphan','z',200)];
 for(let i=0;i<3;i++)await app.OCSync.aplicarCatalogo(cat,null);
 const snapshot=await app.request('/api/respaldo/exportar');
 assert.equal((await view(app)).verified.length,1);
 assert.equal(snapshot.payoutQuarantine.filter(q=>q.record.id==='orphan').length,1);
 assert.match(snapshot.payoutQuarantine.find(q=>q.record.id==='orphan').reason,/alias/i);
 const recovered=browser();await recovered.request('/api/respaldo/importar','POST',snapshot);
 assert.equal((await view(recovered)).verified.length,1);
 assert.equal((await recovered.request('/api/respaldo/exportar')).payoutQuarantine.filter(q=>q.record.id==='orphan').length,1);
});
