'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const root=path.resolve(process.env.PRODUCT_DIR);
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),'af89574ff9c12139bb8e3db4ede6276672cf4d49');
const car=fs.readFileSync(path.join(root,'docs/cartera.js'),'utf8'),plan=fs.readFileSync(path.join(root,'docs/plan-pagos.js'),'utf8');
function replace(s,a,b){assert.equal(s.split(a).length,2,'anchor '+a);return s.replace(a,b);}
function transformCartera(s){
 s=replace(s,'        if (revCent <= 0 || revCent > _centavos(abOrig.monto)) continue;', '        if (rd.monto == null || revCent <= 0 || revCent !== _centavos(abOrig.monto) || Number(rd.monto) !== revCent / 100) { ambiguous++; continue; }');
 s=replace(s,'var revCent = _centavos(rd.monto || abOrig.monto);','var revCent = _centavos(rd.monto);');
 return s;
}
function transformPlan(s){return replace(s,'if (m.tipo !== "abono") return false;','if (m.tipo !== "abono" || m.revertido === true) return false;');}
const t=Date.UTC(2026,11,1,12),now=t+3*86400000;
const base=[{id:'c',tipo:'cartera_cargo',ts:t-1000,datos:{clienteId:'c1',monto:50}},{id:'plan',tipo:'plan_pago_creado',ts:t,datos:{clienteId:'c1',montoTotal:50,numCuotas:5,montoCuota:10,primerVencimiento:'2026-12-02T12:00:00Z',frecuencia:'mensual'}},{id:'p',tipo:'cartera_abono',ts:t+1000,datos:{clienteId:'c1',monto:20,opId:'payment:p'}}];
const rev=monto=>({id:'r',tipo:'cartera_reverso_abono',ts:t+2000,datos:{clienteId:'c1',abonoId:'p',opId:'reversal:r',monto}});
async function project(c,p,hs){
 const before=JSON.stringify(hs),window={AMG:{Hechos:{todos:async()=>hs,verificarCadenas:async()=>({ok:true}),verificarCadena:async()=>({ok:true})}}};
 new Function('window',c)(window);new Function('window',p)(window);
 const r=await window.AMG.Cartera.saldoDeCliente('c1',[]),s=await window.AMG.PlanPagos.estadoDelPlan('c1',now);
 assert.equal(JSON.stringify(hs),before);return {r,s};
}
test('RED full reversal not reflected in plan on exact v968',async()=>{const {r,s}=await project(car,plan,[...base,rev(20)]);assert.equal(r.saldo,-50);assert.equal(s.abonadoDesdeElPlan,20);});
test('GREEN full reversal, ordinary payment and replay',async()=>{
 for(const [tail,saldo,paid] of [[[],-30,20],[[rev(20)],-50,0],[[rev(20),{...rev(20),id:'r-copy'}],-50,0]]){
  for(const reverse of [false,true]){const hs=[...base,...tail];if(reverse)hs.reverse();const {r,s}=await project(transformCartera(car),transformPlan(plan),hs);assert.equal(r.saldo,saldo);assert.equal(s.abonadoDesdeElPlan,paid);assert.equal(r.saldoProvisional,false);}
 }
});
test('GREEN imported partial, zero or missing reversal cannot produce verified plan',async()=>{
 for(const m of [10,0,null,20.001]){const {r,s}=await project(transformCartera(car),transformPlan(plan),[...base,rev(m)]);assert.equal(r.saldoProvisional,true);assert.equal(s.estado,'en_revision');assert.equal(s.abonadoDesdeElPlan,null);}
});
module.exports={transformCartera,transformPlan};
