'use strict';
// Actual index + Dashboard, same isolated browser origin, no production network.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright');
const DOCS=path.resolve(__dirname,'../docs'),ORIGIN='http://localhost:18511';
const TYPES={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};
const mode=process.env.F123_BELEN_MODE;
assert.ok(['base','candidate'].includes(mode));
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]])for(const lang of ['en','es'])test('FULL DASHBOARD '+name+' '+lang+' '+mode,{timeout:120000},async()=>{
 const browser=await engine.launch({headless:true});
 try{
  const ctx=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',timezoneId:'America/Guayaquil'});
  await ctx.route('**/*',async route=>{
   const u=new URL(route.request().url());if(u.origin!==ORIGIN)return route.abort();
   const f=path.resolve(DOCS,u.pathname.slice(1));if(!f.startsWith(DOCS+path.sep))return route.abort();
   try{await route.fulfill({status:200,contentType:TYPES[path.extname(f)]||'application/octet-stream',body:fs.readFileSync(f)});}catch(_){await route.fulfill({status:404,body:'fixture asset absent'});}
  });
  await ctx.addInitScript(()=>{window.WebSocket=class{constructor(){this.readyState=3;}send(){}close(){}addEventListener(){}removeEventListener(){}};});
  const app=await ctx.newPage();await app.goto(ORIGIN+'/index.html');
  await app.waitForFunction(()=>window.OCAuth&&window.OCSecure&&window.OCPayoutLedger);
  const fx=await app.evaluate(async lang=>{
   OCAuth.rolActual=()=> 'dueno';
   localStorage.setItem('f123_owned',JSON.stringify({licenseCode:'F123-TEST-0000-0000-00000',nombreNegocio:'Zeta'}));
   localStorage.setItem('f123_lang',lang);localStorage.setItem('f123_timezone','America/Guayaquil');
   await OCSecure.guardarSecreto('789',['260'],'357','');
   const api=async(u,m,b)=>{const r=await fetch(u,{method:m||'GET',headers:b?{'Content-Type':'application/json'}:undefined,body:b?JSON.stringify(b):undefined});const x=await r.json();if(!r.ok||x.error)throw Error(u+' '+JSON.stringify(x));return x;};
   const a=await api('/api/promotoras','POST',{nombre:'Zeta Payee',comisionBase:20});
   const rack=await api('/api/ubicaciones','POST',{nombre:'Zeta Rack',tipo:'socio'});
   await api('/api/ubicaciones/'+rack.id,'PUT',{promotoraId:a.id});
   const p=await api('/api/productos','POST',{nombre:'Zeta Item',sku:'PAYEE-FULL',barcode:'PAYEE-FULL',precio:100,costo:20,stockInicial:2,ubicacionId:rack.id});
   await api('/api/productos/'+p.id+'/venta','POST',{cantidad:1,modoComision:'associate',promotoraId:a.id,asistenteId:a.id,asistentePct:50});
   const before=await api('/api/respaldo/exportar'),sale=before.ventas.find(v=>v.productoId===p.id);
   if(!sale||sale.split.reparto.length!==2||sale.split.reparto.some(r=>r.promotoraId!==a.id||r.monto!==10))throw Error('invalid split fixture '+JSON.stringify(sale));
   const pay=await api('/api/payouts','POST',{ubicacionId:rack.id,payeeId:a.id,amountCents:1000,medioPago:'efectivo',opId:'payee-dashboard-full'});
   if(pay.payout.amountCents!==1000)throw Error('receipt mismatch');
   const summary=(await api('/api/liquidaciones')).find(x=>x.ubicacionId===rack.id);
   return {rack:rack.id,month:new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',timeZone:'America/Guayaquil'}).format(new Date(sale.fecha)),due:Math.round(summary.stillDue*100),receipt:pay.payout.id,product:p.id};
  },lang);
  assert.equal(fx.due,mode==='base'?0:1000);
  const dash=await ctx.newPage();await dash.goto(ORIGIN+'/dashboard.html');
  await dash.fill('#pin','789');await dash.click('#entrar');
  await dash.waitForFunction(()=>getComputedStyle(document.getElementById('tablero')).display!=='none'&&document.getElementById('kpis').children.length,null,{timeout:20000});
  await dash.evaluate(()=>location.hash='#/comisiones');
  await dash.waitForFunction(()=>document.documentElement.getAttribute('data-hub-ruta')==='comisiones'&&document.querySelector('#cm [data-comm-period-toolbar]'));
  const link=dash.locator('#cm [data-comm-pending-now] a.pagar').filter({hasText:lang==='es'?/Registrar pago/:/Record full/});
  const forRack=async()=>dash.evaluate(id=>Array.from(document.querySelectorAll('#cm [data-comm-pending-now] a.pagar')).filter(a=>a.getAttribute('href').includes('comisiones:'+encodeURIComponent(id)+'&mes=')).map(a=>({href:a.getAttribute('href'),text:a.parentElement.textContent})),fx.rack);
  const overall=await forRack();
  assert.equal(overall.length,mode==='base'?0:1,JSON.stringify({overall,fx,cm:await dash.locator('#cm').innerText()}));
  if(mode==='candidate')assert.match(overall[0].text,/10[.,]00/);
  // Month view, product grouping: the same remaining obligation must be actionable.
  const month=await dash.locator('#cm-mes option').evaluateAll(opts=>opts.map(o=>o.value).find(v=>/^\d{4}-\d{2}$/.test(v)));
  assert.ok(month,'current month option exists');await dash.selectOption('#cm-mes',month);
  await dash.waitForFunction(()=>!document.querySelector('#cm [data-comm-period-toolbar]'));
  const productLinks=await dash.evaluate(id=>Array.from(document.querySelectorAll('#cm a.pagar')).filter(a=>a.getAttribute('href').includes('comisionproducto:'+encodeURIComponent(id)+'&mes=')).map(a=>a.closest('.cm-card')?.textContent||a.parentElement.textContent),fx.product);
  assert.equal(productLinks.length,mode==='base'?0:1,JSON.stringify({productLinks,fx,cm:await dash.locator('#cm').innerText()}));
  if(mode==='candidate')assert.match(productLinks[0],/10[.,]00/);
  console.log('FULL-DASH-PAYEE',JSON.stringify({name,lang,mode,apiDue:fx.due,overall,productLinks}));
 }finally{await browser.close();}
});
