'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync('docs/core/payout-ledger.js','utf8'),op=require('./i031-experiment.json');
const load=x=>new Function('module','globalThis',x+';return module.exports')({exports:{}},{});
const M=Number.MAX_SAFE_INTEGER;
test('KNOWN RED: individually safe obligations overflow payee aggregate even after I031 map fix',()=>{
 const sales=['a','b'].map(id=>({id,ubicacionId:'u',promotoraId:'p',split:{montoComisionSocio:1},fecha:'2026-11-30'}));
 const payouts=sales.map((v,i)=>({id:'pay'+i,opId:'op'+i,status:'paid',locationId:'u',payeeId:'p',amountCents:i?2:M,items:[{kind:'sale',sourceId:v.id,payeeId:'p',amountCents:i?2:M}]}));
 for(const P of [load(src),load(src.replace(op.old,op.next))]){
 for(const p of payouts)assert.equal(P.validatePayoutRecord(p),null);
 const rows=P.buildObligations({sales,payouts});assert.ok(rows.every(r=>Number.isSafeInteger(r.paidCents)));
 const exact=rows.reduce((n,r)=>n+BigInt(r.paidCents),0n);
 assert.equal(exact,9007199254740993n);
 assert.equal(BigInt(P.balancesByPayee({sales,payouts})[0].paidCents),9007199254740992n);
 }
});
