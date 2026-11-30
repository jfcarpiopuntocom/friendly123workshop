'use strict';
async function verify(originals,candidate){
 const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+' '+JSON.stringify([a,b]).slice(0,500));};
 const facts=Array.from({length:40},(_,i)=>({id:'cargo'+i,tipo:'cartera_cargo',ts:i+1,datos:{clienteId:'c1',monto:10}}));
 facts.push({id:'bound',tipo:'cartera_cargo',ts:55,datos:{clienteId:'c1',monto:4,ventaId:'v0'}},{id:'link',tipo:'cartera_vinculo',ts:56,datos:{clienteId:'c1',cargoId:'cargo0',ventaId:'v1',accion:'vincular'}},{id:'other',tipo:'cartera_cargo',ts:57,datos:{clienteId:'c2',monto:9}});
 const ventas=Array.from({length:16},(_,i)=>({id:'v'+i,clienteId:i===13?'c2':'c1',precioUnit:10,cantidad:1,info:{formaPago:i===14?'efectivo':'fiado'},anulada:i===15,devuelta:i===12}));
 const ids=[...facts.filter(f=>f.tipo==='cartera_cargo').map(f=>f.id),'missing'];
 async function run(files,batch){let reads=0;const g={AMG:{Hechos:{todos:async()=>{reads++;return facts.slice()}}}};new Function('window',files['docs/cartera.js'])(g);const c=g.AMG.Cartera;const before=JSON.stringify({facts,ventas});const counts=batch?await c.contarVinculos('c1',ids,ventas):await Promise.all(ids.map(async id=>{const r=await c.opcionesVinculo('c1',id,ventas);return r?r.opciones.length:0;}));const readsAtCount=reads;const details=await c.opcionesVinculo('c1','cargo5',ventas);eq(JSON.stringify({facts,ventas}),before,'read only');return {counts,readsAtCount,details}}
 const a=await run(originals,false),b=await run(candidate,true);eq(a.counts,b.counts,'count parity');eq(a.details,b.details,'options and balance parity');eq(b.readsAtCount,1,'single ledger read');
 return {H11:{cargoIds:ids.length,redReads:a.readsAtCount,greenReads:b.readsAtCount,exactCounts:true,exactDialog:true,cases:['manual link','bound charge','other customer','missing charge','cash','returned','cancelled']}};
}
module.exports=verify;