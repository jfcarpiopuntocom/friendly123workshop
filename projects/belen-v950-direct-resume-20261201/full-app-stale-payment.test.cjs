'use strict';
// Runs the actual v950 HTML, minified runtime, mock-backend and durable Hechos.
// Only synthetic customer records; production network blocked by the preload.
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium,webkit}=require('playwright');
const mode=process.env.F123_BELEN_MODE;
assert.ok(['base','candidate'].includes(mode),'explicit baseline/candidate required');
for(const [engineName,engine] of [['Chromium',chromium],['WebKit',webkit]])for(const lang of ['en','es']){
 test('FULL APP '+engineName+' '+lang+' '+mode+': stale direct-payment modal after ACK loss',{timeout:120000},async()=>{
  const browser=await engine.launch({headless:true});
  try{
   const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1280,height:800}});
   await context.route(/^https?:\/\//,r=>r.abort());
   await context.routeWebSocket(/^wss?:\/\//,s=>s.close());
   const page=await context.newPage();
   await page.goto(pathToFileURL(path.resolve(__dirname,'../docs/index.html')).href,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.AMG&&AMG.Hechos&&window.abonarCliente&&window.OCI18n);
   const fx=await page.evaluate(async ({lang,mode})=>{
    OCAuth.rolActual=()=> 'dueno';OCI18n.setLang(lang);document.getElementById('oc-gate')?.remove();
    if(String(ocEnviarAbono).includes('directModal')!==(mode==='candidate'))throw Error('wrong served payment runtime');
    const original=window.fetch;
    const c=await (await original('/api/clientes',{method:'POST',body:JSON.stringify({nombre:'Synthetic stale payment fixture'})})).json();
    if(!c.id)throw Error('customer fixture failed: '+JSON.stringify(c));
    const fiar=await original('/api/clientes/'+c.id+'/fiar',{method:'POST',body:JSON.stringify({monto:35})});
    if(!fiar.ok)throw Error('credit fixture failed: '+await fiar.text());
    window.__belenCalls=[];window.__loseOnce=true;
    window.fetch=async(u,o)=>{
     const response=await original(u,o);
     if(String(u)==='/api/clientes/'+c.id+'/abonar'&&o&&o.method==='POST'){
      const payload=JSON.parse(o.body),body=await response.clone().json();
      window.__belenCalls.push({opId:payload.opId,status:response.status,body});
      if(window.__loseOnce){window.__loseOnce=false;throw Error('synthetic lost ACK after actual backend');}
     }
     return response;
    };
    abonarCliente(c.id,'Synthetic stale payment fixture');
    return {id:c.id};
   },{lang,mode});
   const button=page.locator('#pp-ab-ok'),amount=page.locator('#pp-ab-monto');
   await page.waitForFunction(()=>!document.getElementById('pp-ab-ok').disabled);
   await amount.fill('10');await button.click();
   await page.waitForFunction(()=>window.__belenCalls.length===1&&!document.getElementById('pp-ab-ok').disabled);
   const first=await page.evaluate(async id=>({calls:window.__belenCalls,info:await(await fetch('/api/clientes/'+id+'/cartera')).json(),facts:await AMG.Hechos.todos()}),fx.id);
   assert.equal(first.calls[0].status,200,JSON.stringify(first.calls[0]));
   assert.equal(first.info.saldo,-25);
   const relevant=facts=>facts.filter(h=>h.tipo==='cartera_abono'&&h.datos.clienteId===fx.id);
   assert.equal(relevant(first.facts).length,1);assert.equal(relevant(first.facts)[0].datos.monto,10);
   // Simulate a second operator action confirming the already-sent intention,
   // without refreshing the stale first modal. It must reuse the original receipt.
   await page.evaluate(async id=>{await ocEnviarAbono(id,10,'Abono');},fx.id);
   const confirmed=await page.evaluate(()=>window.__belenCalls);
   assert.equal(confirmed.length,2);assert.equal(confirmed[0].opId,confirmed[1].opId);
   await button.click();
   await page.waitForFunction(()=>!document.getElementById('pp-ab-ok')||!document.getElementById('pp-ab-ok').disabled);
   const result=await page.evaluate(async id=>({calls:window.__belenCalls,info:await(await fetch('/api/clientes/'+id+'/cartera')).json(),facts:await AMG.Hechos.todos(),message:document.getElementById('pp-ab-msg')?.textContent||''}),fx.id);
   const abonos=relevant(result.facts),expected=mode==='base'?2:1;
   assert.equal(result.calls.length,mode==='base'?3:2);
   assert.equal(new Set(result.calls.map(c=>c.opId)).size,expected);
   assert.equal(abonos.length,expected);
   assert.equal(abonos.reduce((sum,h)=>sum+Number(h.datos.monto),0),expected*10);
   assert.equal(result.info.saldo,-35+expected*10);
   assert.equal(result.info.integridad.ok,true);
   if(mode==='candidate'){
    assert.deepEqual(result.facts,first.facts,'no new business fact on stale retry');
    assert.match(result.message,lang==='es'?/referencia anterior cambió/:/previous reference changed/);
   }
   console.log('FULL-BELEN',JSON.stringify({engineName,lang,mode,calls:result.calls.length,unique:expected,abonos:abonos.length,monto:expected*10,saldo:result.info.saldo,integridad:result.info.integridad.ok}));
  }finally{await browser.close();}
 });
}
