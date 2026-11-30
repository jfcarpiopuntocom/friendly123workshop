'use strict';
const fs=require('node:fs'),path=require('node:path');
async function ledgerJourneys(src,n){
 const t=Date.UTC(2026,10,10,12),now=new Date(Date.UTC(2026,10,29,12));
 const rows=Array.from({length:n},(_,i)=>({id:"irrelevant-"+i,tipo:"venta",ts:t+i,datos:{productoId:"synthetic"}}));
 rows.push({id:"debt",tipo:"cartera_cargo",ts:t,datos:{clienteId:"client",monto:35,motivo:"debt"}},{id:"pay",tipo:"cartera_abono",ts:t+1000,datos:{clienteId:"client",monto:10,motivo:"payment",opId:"synthetic-pay"}},{id:"plan",tipo:"plan_pago_creado",ts:t,datos:{clienteId:"client",montoTotal:35,numCuotas:5,montoCuota:7,primerVencimiento:"2026-11-10T12:00:00Z",frecuencia:"mensual",diaAncla:10}},{id:"cashin",tipo:"caja_chica_ingreso",ts:t,datos:{perchaId:"shelf",monto:20}},{id:"cashout",tipo:"caja_chica_retiro",ts:t+1000,datos:{payload:{perchaId:"shelf",monto:4}}});
 let counts={calls:0,rows:0,verifyCalls:0,verifyRows:0,writes:0};const w={AMG:{Hechos:{todos:async(tipo)=>{const a=tipo===undefined?rows:rows.filter(h=>h.tipo===tipo);counts.calls++;counts.rows+=a.length;return a.slice().sort((a,b)=>a.ts-b.ts||a.id.localeCompare(b.id));},verificarCadenas:async a=>{counts.verifyCalls++;counts.verifyRows+=a.length;return{ok:true}},registrar:async()=>{counts.writes++;throw Error("unexpected write in replay fixture")}}}};
 for(const s of src)new Function("window",s)(w);
 const before=JSON.stringify(rows),result=[];
 async function check(name,fn,oracle){counts={calls:0,rows:0,verifyCalls:0,verifyRows:0,writes:0};let value=await fn();if(!oracle(value))throw Error(name+" bad projection "+JSON.stringify(value));result.push({n,name,...counts});}
 await check("cash-box balance",()=>w.AMG.CajaChica.saldoDePercha("shelf"),x=>x.saldo===16&&x.movimientos.length===2);
 await check("customer balance",()=>w.AMG.Cartera.saldoDeCliente("client",[]),x=>x.saldo===-25);
 await check("payment replay",()=>w.AMG.Cartera.registrarMovimiento("client","abono",10,"payment",{opId:"synthetic-pay"}),x=>x.id==="pay"&&counts.writes===0);
 await check("payment plan active debt",()=>w.AMG.PlanPagos.estadoDelPlan("client",now),x=>x.hayPlan&&x.abonadoDesdeElPlan===10);
 await check("payment plan absent",()=>w.AMG.PlanPagos.estadoDelPlan("absent",now),x=>!x.hayPlan);
 if(before!==JSON.stringify(rows))throw Error("fixture data modified");return result;
}
(async()=>{if(!process.argv[2])throw Error('usage: node ledger-journeys.cjs PRODUCT_CHECKOUT');const s=["docs/cartera.js","docs/caja-chica.js","docs/plan-pagos.js"].map(p=>fs.readFileSync(path.join(process.argv[2],p),'utf8'));const out=[];for(const n of [0,1000,10000,50000])out.push(...await ledgerJourneys(s,n));console.log(JSON.stringify(out,null,2));})().catch(e=>{console.error(e);process.exitCode=1});
