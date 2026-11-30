'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const model=fs.readFileSync('docs/core/business-read-model.js','utf8'),b=fs.readFileSync('docs/mock-backend.js','utf8'),a=fs.readFileSync('src/app/app-inline-01.js','utf8');
const rm={};new Function('globalThis','module',model)(rm,undefined);const RM=rm.OCBusinessReadModel;
const start=b.indexOf('function _claveEventoVenta('),end=b.indexOf('function ventasParaDestinos(',start),rs=b.indexOf('if (path === "/api/eventos" && opts'),re=b.indexOf('\n      if ((m = path.match',rs);
assert.ok(start>=0&&end>start&&rs>=0&&re>rs);
function harness(ventas,guardado=true){
 const movimientos=[];let saves=0,notifications=0,role='dueno';
 const run=new Function('window','ZONA','ventasActivas','_rolLocal','movimientos','mov','J','guardarEstadoLocal','avisarCatalogoCambiado','_revNueva',b.slice(start,end)+'return async function(path,opts,body){let debePersistir=true,selloUltimo="before";'+b.slice(rs,re)+'}')({OCBusinessReadModel:RM},'UTC',()=>ventas,()=>role,movimientos,(kind,detalle)=>movimientos.push({kind,detalle}),(data,status=200)=>({data,status}),async()=>{saves++;return guardado},()=>notifications++,()=>2);
 return {run:body=>run('/api/eventos',{method:'PATCH'},body),movimientos,stats:()=>[saves,notifications],role:r=>role=r};
}
const fixtures=()=>[{id:'v1',rev:1,precioUnit:15,cantidad:2,info:{nombreEvento:'Taller',fechaEvento:'2026-12-01'}},{id:'v2',rev:1,precioUnit:18,cantidad:3,info:{nombreEvento:'Taller',fechaEvento:'2026-12-02'}},{id:'v3',rev:1,precioUnit:7,cantidad:1,info:{nombreEvento:'Taller',fechaEvento:'2026-12-01'}}];
const clave='dia:taller|2026-12-01';
test('H13 name-only edit rejects homonyms; scoped rename preserves expense key and money',async()=>{
 const ventas=fixtures(),h=harness(ventas),before=JSON.stringify(ventas),req={nombreAnterior:'Taller',nombreNuevo:'New',fechaNueva:'2026-12-05'};
 assert.equal((await h.run(req)).status,409);assert.equal(JSON.stringify(ventas),before);assert.deepEqual(h.stats(),[0,0]);
 const r=await h.run({...req,eventoClave:clave});assert.equal(r.status,200);assert.equal(r.data.ventasAfectadas,2);
 assert.equal(ventas[1].info.nombreEvento,'Taller');assert.equal(ventas[0].info.eventoClave,clave);assert.equal(ventas[2].info.eventoClave,clave);
 assert.equal(RM.eventKey({id:'v1',eventoNombre:ventas[0].info.nombreEvento,eventoFecha:ventas[0].info.fechaEvento,eventoClave:ventas[0].info.eventoClave},'UTC'),clave);
 assert.deepEqual(ventas.map(v=>v.precioUnit*v.cantidad),[30,54,7]);assert.deepEqual(h.stats(),[1,1]);assert.equal(h.movimientos.length,1);
});
test('H13 rejected save restores rows and audit; staff forbidden',async()=>{
 const ventas=fixtures(),h=harness(ventas,false),before=JSON.stringify(ventas),req={nombreAnterior:'Taller',nombreNuevo:'New',eventoClave:clave,fechaNueva:'2026-12-05'};
 h.role('empleado');assert.equal((await h.run(req)).status,403);h.role('dueno');
 assert.equal((await h.run(req)).status,503);assert.equal(JSON.stringify(ventas),before);assert.equal(h.movimientos.length,0);assert.deepEqual(h.stats(),[1,0]);
});
test('H13 dated, explicit and undated legacy occurrences do not alias',()=>{
 assert.notEqual(RM.eventKey({eventoNombre:'Taller',eventoFecha:'2026-12-01'},'UTC'),RM.eventKey({eventoNombre:'Taller',eventoFecha:'2026-12-02'},'UTC'));
 assert.notEqual(RM.eventKey({eventoNombre:'Taller',eventoFecha:'2026-12-01',eventoId:'a'},'UTC'),RM.eventKey({eventoNombre:'Taller',eventoFecha:'2026-12-01',eventoId:'b'},'UTC'));
 assert.notEqual(RM.eventKey({id:'a',eventoNombre:'Taller'},'UTC'),RM.eventKey({id:'b',eventoNombre:'Taller'},'UTC'));
});
test('H13 guest/export read scoped to selected occurrence; late response cannot cross context',async()=>{
 const i=a.indexOf('let _eventoActivo = null,'),j=a.indexOf('async function mostrarInvitados()',i);assert.ok(i>=0&&j>i);
 const state={nombre:'Taller',fecha:'2026-12-01',clave,cuaderno:'A'},localStorage={getItem:k=>k==='f123_evento_activo'?JSON.stringify(state):'UTC',setItem(){},removeItem(){}};
 let scope='A',answer;const rows=[{id:'a',eventoNombre:'Taller',eventoFecha:'2026-12-01'},{id:'b',eventoNombre:'Taller',eventoFecha:'2026-12-02'}];
 const w={OCBusinessReadModel:RM,OCAuth:{rolActual:()=> 'dueno'},OCTienda:{cuadernoId:()=>scope}};
 const read=new Function('window','localStorage','API','fetch',a.slice(i,j)+';return {read:_ventasDelEventoActivo,info:infoEventoActivo};')(w,localStorage,'/api',()=>new Promise(resolve=>answer=resolve));
 assert.deepEqual(read.info(),{nombreEvento:'Taller',fechaEvento:'2026-12-01',eventoClave:clave});
 let p=read.read();answer({ok:true,json:async()=>rows});assert.deepEqual(await p,[rows[0]]);
 p=read.read();scope='B';answer({ok:true,json:async()=>rows});assert.equal(await p,null);assert.equal(read.info(),undefined);
});
