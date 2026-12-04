'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path');
const {amend:payee}=require(process.env.PAYEE_GRAFT);
const {amend:partition}=require(process.env.PARTITION_GRAFT);
const raw=fs.readFileSync(path.join(process.env.PRODUCT_DIR,'docs/core/payout-ledger.js'),'utf8');
const load=s=>new Function('module','globalThis',s+';return module.exports;')({exports:{}},{});
const B=load(raw),P=load(payee(raw)),N=load(partition(raw)),C=load(partition(payee(raw)));
const sale=(parts)=>({id:'s',fecha:'2026-11-01',ubicacionId:'r',split:{reparto:parts.map(([promotoraId,n])=>({promotoraId,monto:n/100}))}});
const scope=(parts,extra={})=>({sales:[sale(parts)],locations:[{id:'r'}],locationId:'r',month:'2026-11',payouts:[],payeeId:'__unassigned__',opId:'pay1',id:'receipt1',...extra});
const view=(L,input)=>new Map(L.balancesByPayee(input).map(x=>[x.payeeId,[x.earnedCents,x.paidCents,x.dueCents]]));
const plan=(L,input,amountCents)=>{const v=L.planPayout({...input,amountCents});assert.ok(v.payout,JSON.stringify(v));assert.equal(L.validatePayoutRecord(v.payout),null);return v.payout;};
test('combined gate requires BOTH grafts: null and literal ID, two roles and one legacy receipt',()=>{
 const i=scope([['__unassigned__',1000],['__unassigned__',1000],[null,300]]);
 const receipt=plan(B,i,1000),paid={...i,payouts:[receipt]};
 const wanted=new Map([['__unassigned__',[2000,1000,1000]],[null,[300,0,300]]]);
 assert.notDeepEqual(view(B,paid),wanted);assert.notDeepEqual(view(P,paid),wanted);assert.notDeepEqual(view(N,paid),wanted);
 assert.deepEqual(view(C,paid),wanted);
 assert.equal(partition(payee(raw)),payee(partition(raw)),'transformers commute');
 assert.equal(C.planPayout({...paid,amountCents:1000}).existing,true);
 assert.equal(C.planPayout({...paid,amountCents:1001}).status,409);
 const p2=plan(C,{...paid,payeeId:null,opId:'pay2',id:'receipt2'},100);
 assert.equal(p2.items.every(x=>x.payeeId===null),true);
 assert.deepEqual(view(C,{...paid,payouts:[receipt,p2]}),new Map([['__unassigned__',[2000,1000,1000]],[null,[300,100,200]]]));
});
test('500 combined identity and cash histories with replay, reversal and immutable input',()=>{
 let seed=947;const r=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n;};
 for(let k=0;k<500;k++){
  const ids=['__unassigned__',null,'p','p|q','__proto__','constructor'];const parts=[];
  for(const id of ids)for(let j=0,n=2+r(4);j<n;j++)parts.push([id,1+r(10000)]);
  const oracle=new Map();for(const [id,n] of parts)oracle.set(id,(oracle.get(id)||0)+n);
  const pid=ids[r(ids.length)],amount=1+r(oracle.get(pid));const i=scope(parts,{payeeId:pid}),before=JSON.stringify(i);
  const p=plan(C,i,amount),rev={...p,id:'rev',opId:'rev',reversalOf:p.id};
  assert(p.items.every(x=>x.payeeId===pid));assert.equal(p.items.reduce((s,x)=>s+x.amountCents,0),amount);
  const expected=new Map([...oracle].map(([id,n])=>[id,[n,id===pid?amount:0,n-(id===pid?amount:0)]]));
  const unpaid=new Map([...oracle].map(([id,n])=>[id,[n,0,n]]));
  for(const a of [parts,[...parts].reverse()]){
   assert.deepEqual(view(C,scope(a,{payouts:[p,{...p}]})),expected);
   assert.deepEqual(view(C,scope(a,{payouts:[rev,p]})),unpaid);
  }
  assert.equal(JSON.stringify(i),before);
 }
});
