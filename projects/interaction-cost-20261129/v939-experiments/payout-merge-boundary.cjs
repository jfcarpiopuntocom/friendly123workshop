'use strict';
// Characterization: success means the known RED was reproduced, not that F11 passed.
// Run: node .../v939-experiments/payout-merge-boundary.cjs <pinned product checkout>
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]),L=require(path.join(root,'docs/core/payout-ledger.js'));
const source=fs.readFileSync(path.join(root,'docs/mock-backend.js'),'utf8');
const start=source.indexOf('  function _mergePayoutEvidence('),end=source.indexOf('  function _serializarMergeCanonico(',start);
assert.ok(start>=0&&end>start);
const body=source.slice(start,end);
const mk=(id,opId,amountCents=100)=>({id,opId,amountCents,status:'paid',payeeId:'p',locationId:'r',period:'2026-11',method:'efectivo',items:[{kind:'sale',sourceId:'s',payeeId:'p',amountCents}]});
const A=mk('a','x'),B=mk('b','x'),C=mk('b','y',200);
for(const p of [A,B,C])assert.equal(L.validatePayoutRecord(p,'dueno'),null);
const json=v=>JSON.parse(JSON.stringify(v));
function open(state){
 const {payouts,payoutConflicts,payoutQuarantine}=json(state||{payouts:[],payoutConflicts:[],payoutQuarantine:[]});
 const merge=new Function('_payoutCore','payouts','payoutConflicts','payoutQuarantine','clonar','_observarRev',body+';return _mergePayoutEvidence;')(()=>L,payouts,payoutConflicts,payoutQuarantine,json,()=>{});
 return {merge,state:()=>json({payouts,payoutConflicts,payoutQuarantine}),verified:()=>L.verifiedPayouts(payouts,payoutConflicts).reduce((n,p)=>n+p.amountCents,0)};
}
const x=open();x.merge({payouts:[A,B]},'dueno');const after=x.state();
assert.equal(after.payouts.length,1);assert.equal(after.payoutConflicts.length,0);
const y=open(after);y.merge({payouts:[C]},'dueno');
const z=open();z.merge({payouts:[A,B,C]},'dueno');
assert.equal(y.verified(),300);assert.equal(z.verified(),0);
console.log(JSON.stringify({status:'KNOWN_RED_REPRODUCED',incrementalCents:y.verified(),batchCents:z.verified(),after}));
