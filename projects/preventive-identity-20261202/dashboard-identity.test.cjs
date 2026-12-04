'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(process.env.PRODUCT_DIR,'src/dashboard/dashboard-main.js'),'utf8');
const a=source.indexOf('  function cmSaldos(filas)'),b=source.indexOf('  function cmSaldosPeriodo',a);
assert(a>=0&&b>a);
const exact=source.slice(a,b);
const old='[v.mes || "", v.ubicacionId || v.ubicacionNombre || "", o.payeeId || ""].join("|")';
const next='JSON.stringify([v.mes || "", v.ubicacionId || v.ubicacionNombre || "", o.payeeId ?? null])';
assert.equal(exact.split(old).length,2);
const load=s=>new Function(s+'\nreturn cmSaldos;')();
const base=load(exact),candidate=load(exact.replace(old,next));
const row=(rack,payee,due,paid=0,held=0,month='2026-11')=>({mes:month,ubicacionId:rack,_obligations:[{payeeId:payee,dueCents:due,paidCents:paid,heldCents:held}]});
const view=rows=>rows.map(r=>[r.ubicacionId,r.payeeId,r.dueCents,r.paidCents,r.heldCents]);
test('PREV-ID-02: exact source RED, tuple candidate GREEN',()=>{
 const rows=[row('A|B','C',100),row('A','B|C',200)];
 assert.deepEqual(view(base(rows)),[['A|B','C',300,0,0]]);
 assert.deepEqual(view(candidate(rows)),[['A|B','C',100,0,0],['A','B|C',200,0,0]]);
});
test('500 adversarial histories: independent nested Map per rack/payee, never merely grand total',()=>{
 const ids=['A','B','C','A|B','B|C','A|B|C','__unassigned__','__proto__','constructor','toString','é','e\u0301','0','a b','a"b','a\\b',null];
 let seed=7821;const r=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n;};
 for(let i=0;i<500;i++){
  const rows=[row('A|B','C',100),row('A','B|C',200)];
  for(let j=0;j<30;j++)rows.push(row(ids[r(ids.length-1)],ids[r(ids.length)],r(10000)-5000,r(5000),r(300)));
  const before=JSON.stringify(rows),oracle=new Map();
  for(const v of rows){const rack=v.ubicacionId,o=v._obligations[0],pid=o.payeeId;
   if(!oracle.has(rack))oracle.set(rack,new Map());const m=oracle.get(rack);
   const p=m.get(pid)||[0,0,0];p[0]+=o.dueCents;p[1]+=o.paidCents;p[2]+=o.heldCents;m.set(pid,p);}
  for(const input of [rows,[...rows].reverse()]){
   const out=candidate(input),actual=new Map();
   for(const x of out){if(!actual.has(x.ubicacionId))actual.set(x.ubicacionId,new Map());const m=actual.get(x.ubicacionId);assert(!m.has(x.payeeId));m.set(x.payeeId,[x.dueCents,x.paidCents,x.heldCents]);}
   assert.deepEqual(actual,oracle);
  }
  assert.equal(JSON.stringify(rows),before);
 }
});
test('ordinary identities preserve exact historical projection',()=>{
 const rows=[row('r1','p1',100,20,30),row('r1','p2',200),row('r2',null,40),row('r1','p1',50,10)];
 assert.deepEqual(candidate(rows),base(rows));
});
