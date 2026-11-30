'use strict';
async function verify(oldSource,newSource,modelSource,auditSource){
 const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+' '+JSON.stringify([a,b]).slice(0,700));};
 const model={},audit={};new Function('globalThis','module',modelSource)(model,undefined);new Function('globalThis','module',auditSource)(audit,undefined);
 const now=new Date(),date=now.toISOString(),sale={id:'s',fecha:date,precioUnit:10,cantidad:2,costoUnit:5,formaPago:'efectivo'},payment={id:'p1',tipo:'cartera_abono',ts:now.getTime(),datos:{clienteId:'c',monto:10,opId:'one',motivo:'abono'}};
 const expense=n=>({id:'g',fecha:date,categoria:'rent',concepto:n,monto:7});
 function fixture(src,{role='dueno',sales=[sale],controlled=false,dest=true}={}){
  const a=src.indexOf('async function cargarGastos(){'),b=src.indexOf('async function registrarGasto(',a);if(a<0||b<a)throw Error('boundaries');
  let calls=[],pending=[],handlers=[],projectionCalls=0,destCalls=[],r=role;
  const nodes={gastosResumen:{innerHTML:''},listaGastos:{innerHTML:''},gastosPorCategoria:{innerHTML:'',querySelectorAll:()=>[{getAttribute:()=> 'rent',addEventListener:(_,fn)=>handlers.push(fn)}]},gastoFecha:{value:''}};
  const RM={...model.OCBusinessReadModel,monthly:(...a)=>{if(a[0].length)projectionCalls++;return model.OCBusinessReadModel.monthly(...a)},businessResult:(...a)=>{projectionCalls++;return model.OCBusinessReadModel.businessResult(...a)}};
  const w={OCBusinessReadModel:RM,...audit,OCAuth:{rolActual:()=>r},AMG:{Hechos:{todos:async type=>{calls.push(type);return[payment]}}}};
  if(dest)w.OCExpenseReceipt={destinations:(...args)=>destCalls.push(args)};
  const reply=(x,ok=true)=>({ok,json:async()=>x}),cut=n=>({schema:1,ventas:sales,gastos:[expense(n)],ajustesComision:[]});
  const fetch=async url=>{calls.push(url);if(url.endsWith('/reporting/corte')){if(controlled)return new Promise(resolve=>pending.push(n=>resolve(reply(cut(n)))));return reply(cut('initial'))}if(url.endsWith('/gastos'))return reply({gastos:[expense('initial')]});if(url.endsWith('/ubicaciones'))return reply([]);return reply(sales)};
  const run=new Function('window','document','localStorage','fetch','API','fmtMoney','escHtml','gastoCatLabel','fechaGastoVisible','argHtml','let _gastoCatFiltro="",_gastosCache;'+src.slice(a,b)+';return cargarGastos;')(w,{getElementById:id=>nodes[id]||null},{getItem:k=>k==='f123_timezone'?'UTC':'en'},fetch,'/api',n=>'$'+Number(n).toFixed(2),String,String,String,JSON.stringify);
  return{run,nodes,calls,pending,handlers,destCalls,stats:()=>({projectionCalls}),setRole:v=>r=v,value:()=>nodes.gastosResumen.innerHTML.match(/Money received this month \(paid sales \+ payments on account\)<\/div>\s*<div[^>]*>([^<]+)/)?.[1]};
 }
 const sales=[sale,{...sale,id:'fiado',formaPago:'fiado'},{...sale,id:'courtesy',formaPago:'cortesia'},{...sale,id:'gift',cortesia:true}];const o=fixture(oldSource,{sales}),n=fixture(newSource,{sales});await o.run();await n.run();eq([o.value(),n.value()],['$90.00','$30.00'],'flat reporting shape');
 const a=fixture(oldSource,{role:'empleado'}),b=fixture(newSource,{role:'empleado'});await a.run();await b.run();eq(b.calls.includes('cartera_abono'),false,'employee no cash ledger');eq(b.stats().projectionCalls,0,'employee no owner projection');eq(a.destCalls,b.destCalls,'employee destinations preserved');
 async function race(src){const f=fixture(src,{controlled:true});const A=f.run(),B=f.run();f.pending[1]('NEW');await B;const afterNew=f.nodes.listaGastos.innerHTML.includes('NEW');f.pending[0]('OLD');await A;return{afterNew,oldOverwrote:f.nodes.listaGastos.innerHTML.includes('OLD')};}
 const red=await race(oldSource),green=await race(newSource);eq(red,{afterNew:true,oldOverwrote:true},'H24 RED');eq(green,{afterNew:true,oldOverwrote:false},'H24 GREEN');
 const f=fixture(newSource);await f.run();let initial=f.calls.slice();for(let i=0;i<5;i++){f.handlers.at(-1)();}eq(f.calls,initial,'H25 no reads for 5 toggles');await f.run();if(f.calls.length<=initial.length)throw Error('H25 external refresh missing');let before=f.calls.length;f.handlers[0]();eq(f.calls.length,before,'H25 old handler invalidated');
 return {H21_flat:{red:o.value(),green:n.value()},H23:{redCalls:a.calls,greenCalls:b.calls,redOwnerProjections:a.stats().projectionCalls,greenOwnerProjections:b.stats().projectionCalls,destinationsEqual:true,remaining:'legacy sales report for destination selector only'},H24:{red,green},H25:{filterToggles:5,readsAfterToggles:0,explicitRefreshReads:f.calls.length-initial.length,oldHandlerIgnored:true}};
}
module.exports=verify;