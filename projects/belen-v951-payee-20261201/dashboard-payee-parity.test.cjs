'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path');
const {amend}=require('./injerto.cjs');
const read=p=>fs.readFileSync(path.join(process.env.PRODUCT_DIR,p),'utf8');
const ledger=read('docs/core/payout-ledger.js'),business=read('docs/core/business-read-model.js'),dashboard=read('src/dashboard/dashboard-main.js'),html=read('docs/dashboard.html');
function cut(a,b){const i=dashboard.indexOf(a),j=dashboard.indexOf(b,i+1);assert(i>=0&&j>i,a);return dashboard.slice(i,j);}
const projection=cut('  function zonaNegocioDashboard()','  /* Owner and Admin are different grants.')+'\n'+cut('  function cmMesActual()','  function cmMeses()');
const sale={id:'sale',fecha:new Date().toISOString(),productoId:'prod',ubicacionId:'rack',precioUnit:100,costoUnit:20,cantidad:1,promotoraId:'p',modoComision:'associate',split:{comisionPct:20,montoComisionSocio:20,montoNetoDueno:80,reparto:[{promotoraId:'p',rol:'vendedor',monto:10},{promotoraId:'p',rol:'asistente',monto:10}]}};
const initial={ventas:[sale],productos:[{id:'prod',nombre:'Test',precio:100,costo:20,stockActual:1}],ubicaciones:[{id:'rack',nombre:'Rack',tipo:'socio',promotoraId:'p'}],promotoras:[{id:'p',nombre:'Synthetic'}],clientes:[],ajustesComision:[],payouts:[]};
function snapshot(source,state){
 const root={};new Function('globalThis','module',source)(root,undefined);new Function('globalThis','module',business)(root,undefined);
 const api=new Function('window','localStorage','_fuenteDatosDashboard','datos',projection+'\nreturn {local:datosDesdeLocal,remote:cmObligaciones,rows:cmFilasDesde,balances:cmSaldos};')(root,{getItem:k=>k==='f123_timezone'?'UTC':null},'local',{});
 const d=api.local(state),l=d.liquidaciones[0],remote={...d,payoutObligations:undefined};
 const remoteRows=api.balances(api.rows(remote,d.ventas[0].mes));
 return {earned:l.comisionSocio,paid:l.paid,due:l.stillDue,remoteDue:remoteRows.reduce((s,r)=>s+r.dueCents,0)/100,remotePaid:remoteRows.reduce((s,r)=>s+r.paidCents,0)/100,roles:d.ventas[0].reparto.map(r=>r.rol),status:l.paymentStatus};
}
const root={};new Function('globalThis','module',ledger)(root,undefined);
const L=root.OCPayoutLedger;
const p=L.planPayout({sales:initial.ventas,locations:initial.ubicaciones,payeeId:'p',locationId:'rack',period:sale.fecha.slice(0,7),opId:'payment',id:'receipt',amountCents:1000}).payout;
assert(p);
const paid={...initial,payouts:[p]},reversed={...initial,payouts:[p,{...p,id:'reverse',opId:'reverse',reversalOf:p.id}]};
const before=JSON.stringify(paid),candidate=amend(ledger);
test('dashboard shell loads the shared payout ledger',()=>assert.match(html,/src=["'][^"']*core\/payout-ledger\.js(?:\?[^"']*)?["']/));
test('dashboard local and remote-derived commission projection RED vs GREEN',()=>{
 const b=snapshot(ledger,paid),c=snapshot(candidate,paid);
 assert.deepEqual([b.earned,b.paid,b.due,b.remotePaid,b.remoteDue],[20,20,0,20,0]);
 assert.deepEqual([c.earned,c.paid,c.due,c.remotePaid,c.remoteDue],[20,10,10,10,10]);
 assert.equal(c.status,'due');assert.deepEqual(c.roles,['vendedor','asistente']);assert.equal(JSON.stringify(paid),before);
 console.log('DASHBOARD-PAYEE',JSON.stringify({base:b,candidate:c}));
});
test('dashboard reopening, duplicate transport and reversal keep cash and history',()=>{
 const c=snapshot(candidate,JSON.parse(JSON.stringify(paid))),d=snapshot(candidate,{...paid,payouts:[p,{...p}]}),v=snapshot(candidate,reversed);
 assert.deepEqual(c,d);assert.deepEqual([v.earned,v.paid,v.due,v.remotePaid,v.remoteDue],[20,0,20,0,20]);
});
