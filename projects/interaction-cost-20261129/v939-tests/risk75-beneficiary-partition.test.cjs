'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('../docs/core/payout-ledger.js'),old=require('../../baseline/docs/core/payout-ledger.js');
const sale=(id,pid,n)=>({id,ubicacionId:'r',promotoraId:pid,fecha:'2026-11-01',split:{montoComisionSocio:n}});
const f={sales:[sale('a',null,10),sale('b','__unassigned__',20)],locations:[{id:'r'}],payouts:[],month:'2026-11'};
const summary=R=>R.balancesByPayee(f).map(o=>[o.payeeId,o.dueCents]);
test('F12/F26 RED sentinel mixes payees; GREEN rejects mixed payout and keeps distinct balances',()=>{
 assert.deepEqual(summary(old),[[null,3000]]);
 assert.deepEqual(summary(R),[[null,1000],['__unassigned__',2000]]);
 const plan={...f,opId:'o',id:'p',payeeId:null,locationId:'r',method:'efectivo',amountCents:3000};
 assert.equal(old.planPayout(plan).payout.items.length,2);
 assert.equal(R.planPayout(plan).status,409);
 const valid=R.planPayout({...plan,amountCents:1000}).payout;
 assert.equal(valid.items.length,1);assert.equal(valid.items[0].payeeId,null);
 const other=R.planPayout({...plan,payeeId:'__unassigned__',amountCents:2000}).payout;
 assert.equal(other.items.length,1);assert.equal(other.items[0].payeeId,'__unassigned__');
});
test('F12/F26 1000 ordinary beneficiary partitions preserve projection',()=>{
 let seed=939;const r=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 for(let i=0;i<1000;i++){
  const v={...f,sales:Array.from({length:1+r(35)},(_,j)=>sale('s'+j,[null,'a','b','c'][r(4)],(r(10000)+1)/100))};
  assert.deepEqual(R.balancesByPayee(v),old.balancesByPayee(v),'seed '+i);
 }
});
