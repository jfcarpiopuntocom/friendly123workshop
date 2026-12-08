'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
function transformBackend(s){
 const old='return J({ semaforoGeneral: "verde", resumenDia: { entra: 0, sale: 0, gananciaHoy: 0, inventarioValorizado: 0, ventasCount: 0 }, resumenSemana: { entra: 0, ventasCount: 0 }, alertas: [] });';
 assert.equal(s.split(old).length,2);
 return s.replace(old,'return J({ error: "Dashboard calculation unavailable", resumenDia: { entra: null, sale: null, gananciaHoy: null, inventarioValorizado: null, ventasCount: null }, resumenSemana: { entra: null, ventasCount: null }, alertas: null }, 503);');
}
function transformUI(s){
 const old='    if (sub) sub.textContent = t("hoy.err");';
 assert.equal(s.split(old).length,2);
 return s.replace(old,old+`
    const hero = document.getElementById("heroSemaforo");
    if (hero) hero.className = "hero-semaforo tag-card";
    const title = document.getElementById("heroTitulo");
    if (title) { title.setAttribute("data-i18n", "hoy.err"); title.textContent = t("hoy.err"); }
    for (const id of ["resEntra","resSale","resGanancia","resInventario","resVentasCount","resTicketProm"]) {
      const el = document.getElementById(id); if (el) el.textContent = "—";
    }
    const alerts = document.getElementById("listaAlertas");
    if (alerts) alerts.textContent = t("hoy.err");
    const alertsTitle = document.getElementById("ocAvisosHoyTitulo");
    if (alertsTitle) alertsTitle.textContent = t("hoy.alertsHeading") + " (—)";
    const alertsPanel = document.getElementById("ocAvisosHoy");
    if (alertsPanel) alertsPanel.style.borderLeftColor = "";
    const restock = document.getElementById("ocRestockHoy");
    if (restock) restock.style.display = "none";
    const boost = document.getElementById("estrellaHoy");
    if (boost) boost.textContent = "";
`);
}
module.exports={transformBackend,transformUI};
if(require.main===module){
 const root=path.resolve(process.env.PRODUCT_DIR),backend=fs.readFileSync(path.join(root,'docs/mock-backend.js'),'utf8'),ui=fs.readFileSync(path.join(root,'src/app/app-inline-01.js'),'utf8');
 function fallback(src){
  const start=src.indexOf('try { console.error("[dashboard] fallo el calculo del dia:');
  assert.ok(start>=0);
  const end=src.indexOf('\n       }',start);
  return new Function('J','e',src.slice(start,end))((body,status=200)=>({body,status}),new Error('synthetic'));
 }
 test('RED calculation failure publishes a false zero and healthy state',()=>{const x=fallback(backend);assert.equal(x.status,200);assert.equal(x.body.resumenDia.entra,0);assert.equal(x.body.semaforoGeneral,'verde');});
 test('GREEN calculation failure is explicitly unavailable',()=>{const x=fallback(transformBackend(backend));assert.equal(x.status,503);assert.equal(x.body.resumenDia.entra,null);assert.equal(x.body.resumenDia.ventasCount,null);assert.equal(x.body.alertas,null);assert.equal(x.body.semaforoGeneral,undefined);});
 async function render(src){
  const a=src.indexOf('async function cargarHoy(){'),z=src.indexOf('  const hero = document.getElementById("heroSemaforo");',src.indexOf('  } catch (err) {',a)+1);
  // Execute full function; 503 must return before the successful branch.
  const end=src.indexOf('\n}',a)+2; assert.ok(end>a);
  const nodes=new Map();
  const doc={getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'$99.00',className:'hero-semaforo tag-card verde',style:{borderLeftColor:'green'},setAttribute(){}});return nodes.get(id);}};
  const fn=new Function('document','fetch','API','ubicacionActual','t',src.slice(a,end)+'\nreturn cargarHoy;')(doc,async()=>({ok:false,status:503}),'/api','todas',x=>x);
  await fn();return doc;
 }
 test('GREEN error clears stale numbers and healthy signal',async()=>{const doc=await render(transformUI(ui));for(const id of ['resEntra','resSale','resGanancia','resInventario','resVentasCount','resTicketProm'])assert.equal(doc.getElementById(id).textContent,'—');assert.equal(doc.getElementById('heroSemaforo').className,'hero-semaforo tag-card');assert.equal(doc.getElementById('listaAlertas').textContent,'hoy.err');});
}
