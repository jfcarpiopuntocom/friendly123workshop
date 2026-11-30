'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync('product/docs/core/business-read-model.js','utf8');
let next=src;for(const o of require('./ops.json')){assert.equal(next.split(o.old).length,2);next=next.replace(o.old,o.next)}
const load=s=>new Function('module','globalThis',s+';return module.exports')({exports:{}},{});
const A=load(src),B=load(next);
test('monthly: 6000 differential histories preserve complete report and input',()=>{
 let seed=941;const r=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 const vals=[null,undefined,0,-1,1,0.105,10,Number.MAX_SAFE_INTEGER,'','3.25','x'];
 const dates=[undefined,null,'2026-11-01','2026-11-30','2026-12-01','2026-11-31','2026-12-01T04:59:59Z'];
 for(let i=0;i<6000;i++){
  const sales=Array.from({length:r(16)},(_,j)=>({id:r(5)?'s'+j:r(2)?0:null,fecha:dates[r(dates.length)],fechaLocal:r(3)?undefined:dates[r(dates.length)],cantidad:vals[r(vals.length)],precioUnit:vals[r(vals.length)],costoUnit:vals[r(vals.length)],devuelta:!r(3),fechaDevolucion:dates[r(dates.length)],anulada:!r(9),borrado:!r(9),noCommission:true,impuesto:r(3)?null:{modo:'incluido',monto:vals[r(vals.length)]}}));
  const expenses=Array.from({length:r(12)},(_,j)=>({id:r(4)?'e'+j:null,fecha:dates[r(dates.length)],monto:vals[r(vals.length)],categoria:r(2)?'inventory':'other',borrado:!r(9)}));
  if(sales.length&&r(2))sales.push({...sales[0],precioUnit:r(2)?sales[0].precioUnit:12});
  if(expenses.length&&r(2))expenses.push({...expenses[0],monto:r(2)?expenses[0].monto:12});
  const before=JSON.stringify([sales,expenses]),month=['2026-11','2026-12','invalid'][r(3)];
  assert.deepEqual(B.monthly(sales,expenses,month,'America/Guayaquil'),A.monthly(sales,expenses,month,'America/Guayaquil'),'seed '+i);
  assert.equal(JSON.stringify([sales,expenses]),before);
 }
});
if(process.env.APPLY==='1')fs.writeFileSync('product/docs/core/business-read-model.js',next);
