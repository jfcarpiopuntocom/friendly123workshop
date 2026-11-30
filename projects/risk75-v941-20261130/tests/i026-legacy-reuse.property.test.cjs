'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const PL=require('../docs/core/payout-ledger.js');
const load=(src,dep)=>new Function('module','require','globalThis',src+';return module.exports')({exports:{}},()=>dep,{});
const prior=fs.readFileSync('../before-5/docs/core/ledger.js','utf8'),next=fs.readFileSync('docs/core/ledger.js','utf8');
test('I026: 4000 histories including cancellation, returns, missing IDs, adjustments and conflicting receipts',()=>{
 const O=load(prior,PL),R=load(next,PL);let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 for(let i=0;i<4000;i++){
 const ventas=Array.from({length:rnd(20)},(_,j)=>({id:rnd(10)?'s'+j:'',productoId:'p',ubicacionId:'u',cantidad:1,precioUnit:10,fecha:'2026-11-30',split:{montoBruto:10,montoComisionSocio:2,montoNetoDueno:8},liquidada:rnd(2)===0,anulada:i%2===0&&rnd(5)===0,devuelta:rnd(5)===0}));
 const ajustes=Array.from({length:rnd(8)},(_,j)=>({id:rnd(10)?'a'+j:'',ubicacionId:'u',fecha:'2026-11-30',tipo:'ajuste',montoComisionSocio:rnd(100)-50,liquidada:rnd(2)===0}));
 const receipt={id:'pay',opId:'op',status:'paid',locationId:'u',payeeId:'a',amountCents:200,items:[{kind:'sale',sourceId:'s0',payeeId:'a',amountCents:200}]};
 const payouts=i%3===0?[receipt]:i%3===1?[receipt,{...receipt,amountCents:300,items:[{...receipt.items[0],amountCents:300}]}]:[];
 const input={ventas,ajustes,payouts,ubicaciones:[{id:'u',tipo:'socio',socioId:'a'}]};
 const before=JSON.stringify(input);assert.deepEqual(R.buildLedger(input),O.buildLedger(input),'seed '+i);assert.equal(JSON.stringify(input),before);
 }
});
test('I026: one redundant projection removed; cancellation retains original separate pass',()=>{
 for(const anulada of [false,true]){
 const input={ventas:[{id:'s',ubicacionId:'u',cantidad:1,precioUnit:10,anulada,liquidada:true}],ubicaciones:[{id:'u',tipo:'socio',socioId:'a'}]};
 function count(src){let calls=0;const R=load(src,{...PL,buildObligations(...args){calls++;return PL.buildObligations(...args)}});return {result:R.buildLedger(input),calls}}
 const a=count(prior),b=count(next);assert.deepEqual(a.result,b.result);assert.equal(b.calls,a.calls-(anulada?0:1));
 }
});
