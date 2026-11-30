'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const load=s=>new Function('window',s+';return window.AMG.Cartera;')({});
const base=load(cp.execFileSync('git',['show','f9c18bd898426c2c9cb7cbaa706007dc576629a3:docs/cartera.js'],{encoding:'utf8'}));
const candidate=load(fs.readFileSync('docs/cartera.js','utf8'));
function rng(){let x=941;return n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n}}
test('3000 mixed nested/flat histories preserve full projection, multiplicity, grouping and order',()=>{
 const r=rng();
 for(let i=0;i<3000;i++){
  const facts=Array.from({length:1+r(70)},(_,j)=>{
   const tipo=r(2)?'cartera_cargo':'cartera_abono',d={clienteId:r(7)?'syn':'other',monto:1+r(5),motivo:'m'+r(3)};
   if(tipo==='cartera_abono'&&r(2))d.opId='payment'+r(5);
   return {id:'f'+j,tipo,ts:r(5)*2000+r(10),datos:r(2)?d:{payload:d}};
  });
  const saved=JSON.stringify(facts);
  assert.deepEqual(candidate.calcularSaldo(facts,'syn',[]),base.calcularSaldo(facts,'syn',[]),'seed '+i);
  assert.equal(JSON.stringify(facts),saved);
 }
});
