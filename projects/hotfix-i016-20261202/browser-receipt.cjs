'use strict';
const { chromium, webkit } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const assert = require('node:assert/strict');
const [product, engine] = process.argv.slice(2);
(async () => {
 const browser = await ({chromium,webkit})[engine].launch();
 try {
  const page = await browser.newPage({viewport:{width:390,height:680}});
  await page.goto(pathToFileURL(path.join(product,'docs','index.html')).href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.OCAuth&&window.OCPayoutLedger&&typeof cambiarMesComisiones==='function',null,{timeout:9000});
  const fixture = await page.evaluate(async () => {
   window.OCAuth.rolActual=()=> 'dueno';
   localStorage.setItem('f123_lang','en');
   async function request(url,method='GET',body){
    const r=await fetch(url,{method,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
    if(!r.ok)throw Error(url+' HTTP '+r.status);
    return r.json();
   }
   const a=await request('/api/promotoras','POST',{nombre:'Synthetic payee',comisionBase:20});
   const rack=await request('/api/ubicaciones','POST',{nombre:'Synthetic rack',tipo:'socio'});
   await request('/api/ubicaciones/'+rack.id,'PUT',{promotoraId:a.id});
   const item=await request('/api/productos','POST',{nombre:'Synthetic item',barcode:'I016-UI',precio:100,costo:20,stockInicial:2,ubicacionId:rack.id});
   await request('/api/productos/'+item.id+'/venta','POST',{cantidad:1,modoComision:'associate',promotoraId:a.id,asistenteId:a.id,asistentePct:50});
   const snapshot=await request('/api/respaldo/exportar');
   const sold=snapshot.ventas.find(row=>row.productoId===item.id);
   if(sold.split.reparto.length!==2||!sold.split.reparto.every(p=>p.promotoraId===a.id))
    throw Error('Expected two role rows');
   const month=sold.fecha.slice(0,7);
   const cash=await request('/api/payouts','POST',{ubicacionId:rack.id,payeeId:a.id,amountCents:1000,medioPago:'efectivo',opId:'ui-i016-1'});
   cambiarMesComisiones(month);
   await cargarComisiones();
   const card=document.querySelector('[data-comm-person-card][data-payee-id="'+a.id+'"]');
   if(!card)throw Error('Monthly commission card missing for synthetic beneficiary');
   const stats=[...card.querySelectorAll('.stats .cifra')].map(e=>e.textContent);
   return {stats,due:card.querySelector('[data-comm-pay-person]')?.dataset.payDue??null,amount:cash.payout.amountCents};
  });
  assert.equal(fixture.amount,1000);
  const money = fixture.stats.map(s=>Number(s.replace(/[^\d.]/g,'')));
  assert.deepEqual(money,[20,10,10],'the monthly commission card must show USD 20 earned, 10 paid and 10 due');
  assert.equal(fixture.due,'10');
  console.log(JSON.stringify({engine,...fixture}));
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
