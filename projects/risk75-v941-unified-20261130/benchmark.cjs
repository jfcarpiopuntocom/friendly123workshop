'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path'),{performance}=require('node:perf_hooks');
const root=path.resolve('product'),base='f9c18bd898426c2c9cb7cbaa706007dc576629a3';
const load=s=>new Function('window',s+';return window.AMG.Cartera;')({});
const old=load(cp.execFileSync('git',['-C',root,'show',base+':docs/cartera.js'],{encoding:'utf8'}));
const candidate=load(fs.readFileSync(path.join(root,'docs/cartera.js'),'utf8'));
const served=load(fs.readFileSync(path.join(root,'docs/cartera.min.js'),'utf8'));
const chain=n=>Array.from({length:n},(_,i)=>({id:'s'+i,clienteId:'syn',fecha:'2026-11-25',cantidad:1,precioUnit:10,anulada:i<n-1,restauracionDe:i?'s'+(i-1):undefined,info:{formaPago:'fiado',fiadoAtomico:true}}));
const charges=(n,step)=>Array.from({length:n},(_,i)=>({id:'c'+i,tipo:'cartera_cargo',ts:i*step,datos:{clienteId:'syn',monto:10,opId:'charge:'+i}}));
const median=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)];
const results=[];
for(const [name,facts,sales] of [['restore-3000',[],chain(3000)],['charges-dense-30000',charges(30000,1),[]],['charges-sparse-30000',charges(30000,2000),[]]]){
 const baseline=old.calcularSaldo(facts,'syn',sales),now=candidate.calcularSaldo(facts,'syn',sales);
 assert.deepEqual(now,baseline);assert.deepEqual(served.calcularSaldo(facts,'syn',sales),now);
 const before=JSON.stringify([facts,sales]),times=[[],[]];
 for(let i=0;i<5;i++)for(const j of i%2?[1,0]:[0,1]){const t=performance.now();(j?candidate:old).calcularSaldo(facts,'syn',sales);times[j].push(performance.now()-t);}
 assert.equal(JSON.stringify([facts,sales]),before);
 const a=median(times[0]),b=median(times[1]);results.push({name,baselineSourceMs:a,candidateSourceMs:b,ratio:a/b,samples:times,exactOutput:true});
}
console.log(JSON.stringify({scope:'Node isolated projection; baseline source vs candidate source; minified output checked for parity; not browser startup or Confirm Sale',results},null,2));
