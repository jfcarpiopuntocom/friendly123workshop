'use strict';
async function verify(originals,candidate){
 const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+' '+JSON.stringify([a,b]).slice(0,700))};
 const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);if(i<0||j<=i)throw Error(a);return s.slice(i,j)};
 const fields=['id','productoNombre','ubicacionId','ubicacionNombre','tipoProducto','eventoNombre','eventoId','eventoFecha'];
 const products=[{id:'p',nombre:'First',tipoProducto:'ticket'},{id:'p',nombre:'Duplicate'},{id:'q',nombre:'Other'}];
 const rows=Array.from({length:10000},(_,i)=>({id:'v'+i,fecha:'2026-11-29',productoId:['p','q','deleted'][i%3],ubicacionId:i%2?'u1':'u2',info:i%5?{nombreEvento:'E'+i%12,eventoId:i%2?'id'+i:null,eventOccurrenceId:'legacy'+i,fechaEvento:'2026-11-29'}:null}));
 function run(s,narrow,uid){let reads=0,builds=0;const code=cut(s,narrow?'function ventasParaDestinos(uid)':'function ventasParaReportes(uid)','const realFetch =');const fn=new Function('ventasActivas','productos','clientes','ubicaciones','promotoras','ajustesComision','payouts','payoutConflicts','ajusteRetencion','_payoutCore','nombreUbic','normPctAsociado','esDelMesActual','fechaLocalDe',code+';return '+(narrow?'ventasParaDestinos':'ventasParaReportes'))(()=>{reads++;return rows},products,[],[],[],[],[],[],null,()=>({buildObligations:()=>{builds++;return []},money:x=>x/100}),x=>'Shelf '+x,x=>x||0,()=>true,x=>x);return {rows:fn(uid),reads,builds}}
 const evidence=[];for(const uid of ['todas','u1','u2','missing']){const a=run(originals['docs/mock-backend.js'],false,uid),b=run(candidate['docs/mock-backend.js'],true,uid);eq(a.rows.map(r=>Object.fromEntries(fields.map(k=>[k,r[k]]))),b.rows,'projection parity '+uid);eq(b.builds,0,'no financial ledger');eq(b.reads,1,'one sales read');if(a.rows.length&&Object.keys(a.rows[0]).length<=Object.keys(b.rows[0]).length)throw Error('not narrow');evidence.push({uid,rows:b.rows.length,oldReads:a.reads,newReads:b.reads,oldObligationBuilds:a.builds,newObligationBuilds:b.builds,oldBytes:JSON.stringify(a.rows).length,newBytes:JSON.stringify(b.rows).length});}
 if(!candidate['src/app/app-inline-01.js'].includes('/ventas/todas?proyeccion=destinos'))throw Error('missing selector wiring');
 if(!candidate['src/app/app-inline-01.js'].includes('verDinero ? "" : "?proyeccion=destinos"'))throw Error('missing expenses wiring');
 return {H14_H23:{parity:true,fields,scopes:evidence}};
}
module.exports=verify;