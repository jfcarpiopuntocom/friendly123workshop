import {test} from 'node:test';
import assert from 'node:assert/strict';
import currency from 'currency.js';
import canonicalize from 'canonicalize';
import {allocationSignature,installments,paymentAmount,newOpId} from './money.mjs';
import {businessDate,aging} from './calendar.mjs';
import {createCustody} from './custody.mjs';
test('RED witnesses: independent rounding and object-only canonicalization are insufficient',()=>{
 assert.notEqual(Math.round(100/3)*3,100);
 const a=[{cargoKey:'A',amountCents:1},{cargoKey:'B',amountCents:2}];
 assert.notEqual(canonicalize(a),canonicalize([...a].reverse()));
 assert.notEqual(new Date(Date.UTC(2026,11,6,2)).toISOString().slice(0,10),'2026-12-05');
});
test('money conservation and positive final installment on generated cases',()=>{
 let x=1234567;for(let i=0;i<10000;i++){x=(Math.imul(1664525,x)+1013904223)>>>0;const total=1+x%1000000,n=1+x%Math.min(total,360);
 const a=installments(total,n);assert.equal(a.length,n);assert.equal(a.reduce((s,v)=>s+v,0),total);assert.ok(a.every(Number.isSafeInteger));assert.ok(a.every(v=>v>0));assert.equal(currency(total,{fromCents:true}).intValue,total);}
 assert.deepEqual(installments(100,3),[33,33,34]);assert.throws(()=>installments(2,3));
});
test('canonical allocation identity preserves economic distinctions',()=>{
 const a=[{cargoKey:'é',amountCents:20},{cargoKey:'e\u0301',amountCents:30},{cargoKey:'__proto__',amountCents:40}];
 assert.equal(allocationSignature(a),allocationSignature([...a].reverse().map(r=>({amountCents:r.amountCents,cargoKey:r.cargoKey}))));
 assert.notEqual(allocationSignature(a),allocationSignature(a.map((r,i)=>i? r:{...r,amountCents:21})));
 assert.throws(()=>allocationSignature([a[0],a[0]]));assert.throws(()=>allocationSignature([{cargoKey:'X',amountCents:'1'}]));assert.throws(()=>allocationSignature([{cargoKey:'X',amountCents:1,extra:true}]));
 assert.equal(paymentAmount(0.29,29),29);for(const args of [[0.291,29],[0.29,30],[NaN,1],[0,0],['0.29',29]])assert.throws(()=>paymentAmount(...args));
 const ids=new Set(Array.from({length:10000},newOpId));assert.equal(ids.size,10000);
});
test('business dates and aging use explicit zone and unambiguous boundaries',()=>{
 assert.equal(businessDate(Date.UTC(2026,11,6,4,59,59)),'2026-12-05');assert.equal(businessDate(Date.UTC(2026,11,6,5)),'2026-12-06');
 const today='2026-03-31';
 for(const [due,days,band] of [['2026-03-31',0,'0-15'],['2026-03-16',15,'0-15'],['2026-03-15',16,'16-30'],['2026-03-01',30,'16-30'],['2026-02-28',31,'31-60'],['2026-01-30',60,'31-60'],['2026-01-29',61,'61+']])assert.deepEqual(aging(due,today),{state:days?'overdue':'today',days,band});
 assert.equal(aging(null,today).state,'unknown');assert.equal(aging('2026-04-01',today).state,'future');assert.throws(()=>aging('2026-02-30',today));
 assert.equal(aging('2024-02-29','2024-03-01').days,1);
});
function store(){const rows=new Map();return async(k,p)=>{if(rows.has(k))return rows.get(k)===p?'pending':'conflict';rows.set(k,p);return 'claimed';};}
const command={license:'SYNTHETIC',opId:'payment:synthetic-1',amountCents:500};
test('definite pre-send retries only once; same authority and exact command',async()=>{
 let calls=0;const dispatch=createCustody({claim:store(),send:async c=>{assert.deepEqual(c,command);calls++;return calls===1?{stage:'definite-pre-send',retryable:true}:{committed:true,receiptOpId:c.opId};}});
 assert.deepEqual(await dispatch(command),{state:'confirmed',fallbackLegacy:false});assert.equal(calls,2);
});
test('uncertain and contradictory results remain latched; never use alternate authority',async()=>{
 for(const response of [{status:401},{status:403},{status:409},{status:202},{committed:true,receiptOpId:'another'},new Error('lost ACK')]){
  const claim=store();let calls=0;const send=async()=>{calls++;if(response instanceof Error)throw response;return response;};
  let first=createCustody({claim,send});assert.deepEqual(await first(command),{state:'pending',fallbackLegacy:false});assert.equal(calls,1);
  first=createCustody({claim,send});assert.deepEqual(await first(command),{state:'pending',fallbackLegacy:false});assert.deepEqual(await first({...command,amountCents:600}),{state:'conflict',fallbackLegacy:false});assert.equal(calls,1);
 }
});
test('bounded retries stop when definite pre-send failure persists',async()=>{
 let calls=0;const dispatch=createCustody({claim:store(),send:async()=>{calls++;return {stage:'definite-pre-send',retryable:true};}});
 assert.deepEqual(await dispatch(command),{state:'pending',fallbackLegacy:false});assert.equal(calls,2);
});
