'use strict';
function verify(original,candidate,modelSource){
 const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+' '+JSON.stringify([a,b]).slice(0,800));};
 const w={};new Function('globalThis','module',modelSource)(w,undefined);
 const month='2026-11',zone='America/Guayaquil',date='2026-11-16T12:00:00Z';
 const perchas=Array.from({length:100},(_,i)=>({id:'l'+i}));
 const ventas=perchas.map((p,i)=>({id:'v'+i,ubicacionId:p.id,fecha:date,precioUnit:10,cantidad:1,costoUnit:3,comisionAsociado:2,netoCasa:8,direccionComision:'duenoPaga'}));
 const ajustesComision=Array.from({length:10000},(_,i)=>({id:'a'+i,ventaId:'v'+i%100,fecha:date,tipo:'ajuste',montoComisionSocio:.01,montoNetoDueno:-.01}));
 // Same ID, identical replay; same ID conflicting across shelves; orphan
 // conflicting with a valid copy; sale copies conflicting across shelves.
 ajustesComision.push({...ajustesComision[0]},{...ajustesComision[1],ventaId:'v2'},{...ajustesComision[3],ventaId:'missing'}, {id:'orphan',ventaId:'missing',fecha:date,montoComisionSocio:2,montoNetoDueno:-2},{ventaId:'v4',fecha:date,montoComisionSocio:1,montoNetoDueno:-1});
 ventas.push({...ventas[5],ubicacionId:'l6'});
 const corte={schema:1,ventas,ajustesComision};const originalBytes=JSON.stringify(corte);
 function run(source){let inspected=0,full=[];const start=source.indexOf('function finanzasPorPercha('),end=source.indexOf('// Ordenar por columna',start);if(start<0||end<start)throw Error('source boundaries');const RM={...w.OCBusinessReadModel,businessResult(x){inspected+=x.adjustments.length;const r=w.OCBusinessReadModel.businessResult(x);full.push(r);return r;}};const f=new Function('window',source.slice(start,end)+';return finanzasPorPercha;')({OCBusinessReadModel:RM});return{results:[...f(perchas,corte,month,zone)],full,inspected};}
 const a=run(original),b=run(candidate);eq(a.results,b.results,'shelf parity');eq(a.full,b.full,'full model parity including conflicts');eq(JSON.stringify(corte),originalBytes,'immutable input');
 if(b.inspected>=a.inspected/50)throw Error('no bounded work');
 return {H03:{baselineEntries:a.inspected,candidateEntries:b.inspected,exactParity:true,shelves:perchas.length,adjustments:ajustesComision.length}};
}
module.exports=verify;