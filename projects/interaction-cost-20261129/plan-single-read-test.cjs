'use strict';
const fs=require('node:fs'),path=require('node:path'),patch=require('./plan-single-read-patch.cjs');
async function comparePlans(originals,patched){
 const assert=(condition,msg)=>{if(!condition)throw Error(msg)};
 const t=Date.UTC(2026,10,10,12),now=new Date(Date.UTC(2026,10,29,12));
 const plan={id:"plan",tipo:"plan_pago_creado",ts:t,datos:{clienteId:"c",montoTotal:35,numCuotas:5,montoCuota:7,primerVencimiento:"2026-11-10T12:00:00Z",frecuencia:"mensual",diaAncla:10}};
 const fact=(id,tipo,monto,ts=t+1000,more={})=>({id,tipo,ts,datos:{clienteId:"c",monto,...more}});
 const cases=[
 ["partial",[plan,fact("debt","cartera_cargo",35),fact("p","cartera_abono",10)],3,1],
 ["no plan",[fact("debt","cartera_cargo",35)],1,1],
 ["cancelled",[plan,fact("debt","cartera_cargo",35),fact("cancel","plan_pago_anulado",0,t+2000)],1,1],
 ["paid",[plan,fact("debt","cartera_cargo",35),fact("p","cartera_abono",35)],2,1],
 ["late",[plan,fact("debt","cartera_cargo",35)],3,1],
 ["old payment",[plan,fact("debt","cartera_cargo",35),fact("p","cartera_abono",10,t-1000)],3,1],
 ["nested",[plan,fact("debt","cartera_cargo",35),{id:"p",tipo:"cartera_abono",ts:t+1000,datos:{payload:{clienteId:"c",monto:10}}}],3,1],
 ["same moment cancel",[plan,fact("debt","cartera_cargo",35),fact("cancel","plan_pago_anulado",0,t)],1,1],
 ["read failure",[plan],1,1],
 ["integrity failure",[plan,fact("debt","cartera_cargo",35)],2,1],
 ["no cartera",[plan,fact("p","cartera_abono",10)],2,1]
 ];
 async function run(src,name,rows){let reads=0,verify=0,verifyRows=0;const before=JSON.stringify(rows),w={AMG:{Hechos:{todos:async()=>{reads++;if(name==="read failure")throw Error("read failed");return rows.slice().sort((a,b)=>a.ts-b.ts||a.id.localeCompare(b.id))},verificarCadenas:async hs=>{verify++;verifyRows+=hs.length;if(name==="integrity failure")throw Error("verify failed");return {ok:true}}}}};for(const s of src)new Function("window","console",s)(w,{error(){}});if(name==="no cartera")delete w.AMG.Cartera;const result=await w.AMG.PlanPagos.estadoDelPlan("c",now);assert(before===JSON.stringify(rows),"mutation");return {result,reads,verify,verifyRows};}
 const evidence=[];for(const n of [0,1000,10000,50000]){const noise=Array.from({length:n},(_,i)=>({id:"noise-"+i,tipo:"venta",ts:t+i,datos:{productoId:"synthetic"}}));for(const [name,facts,red,green] of cases){const rows=[...noise,...facts];const a=await run(originals,name,rows),b=await run(patched,name,rows);assert(JSON.stringify(a.result)===JSON.stringify(b.result),name+" parity "+JSON.stringify({a,b}));assert(a.reads===red&&b.reads===green,name+" counts "+JSON.stringify({a,b}));assert(a.verify===b.verify&&a.verifyRows===b.verifyRows,name+" verify parity");evidence.push({n,name,baseline:a,candidate:b});}}return evidence;
}
(async()=>{if(!process.argv[2])throw Error('usage: node plan-single-read-test.cjs PRODUCT_CHECKOUT');const originals=['docs/cartera.js','docs/plan-pagos.js'].map(p=>fs.readFileSync(path.join(process.argv[2],p),'utf8'));console.log(JSON.stringify(await comparePlans(originals,patch(...originals)),null,2));})().catch(e=>{console.error(e);process.exitCode=1});
