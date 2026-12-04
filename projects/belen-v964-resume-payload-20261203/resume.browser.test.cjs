'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{test}=require('node:test');
const {execFileSync}=require('node:child_process');
const {tmpdir}=require('node:os');
const {chromium,webkit}=require('playwright');
const root=process.env.PRODUCT_DIR;assert(root);
const original=fs.readFileSync(path.join(root,'docs/plan-pagos-ui.js'),'utf8');
const store=fs.readFileSync(path.join(root,'docs/pago-intento-idb.mjs'),'utf8');
function amend(s){
 const a='dato.monto, dato.motivo || "Abono",';
 assert.equal(s.split(a).length,2,'exact source anchor');
 return s.replace(a,'dato.monto, dato.motivo == null ? "Abono" : dato.motivo,');
}
const candidate=amend(original);
if(process.argv.includes('--apply')){
 fs.writeFileSync(path.join(root,'docs/plan-pagos-ui.js'),candidate);
}else{
 // Use the production build script on just the assets involved in this test.
 const scratch=fs.mkdtempSync(path.join(tmpdir(),'friendly-resume-'));
 const docs=path.join(scratch,'docs'),scripts=path.join(scratch,'scripts');
 const build=path.join(scripts,'build-min-scripts.cjs');
 const minified=path.join(docs,'plan-pagos-ui.min.js');
 let candidateBundle;
 try {
  fs.mkdirSync(docs);fs.mkdirSync(scripts);
  fs.copyFileSync(path.join(root,'docs/index.html'),path.join(docs,'index.html'));
  fs.copyFileSync(path.join(root,'scripts/build-min-scripts.cjs'),build);
  fs.writeFileSync(path.join(docs,'plan-pagos-ui.js'),candidate);
  execFileSync(process.execPath,[build],{
   env:{...process.env,NODE_PATH:path.resolve(root,'node_modules')},
   stdio:'pipe'
  });
  candidateBundle=fs.readFileSync(minified);
 } finally {
  for(const file of [build,minified,path.join(docs,'index.html'),path.join(docs,'plan-pagos-ui.js')])
   fs.rmSync(file,{force:true});
  for(const dir of [docs,scripts,scratch])
   if(fs.existsSync(dir))fs.rmdirSync(dir);
 }
 const baseBundle=fs.readFileSync(path.join(root,'docs/plan-pagos-ui.min.js'));
 assert.notDeepEqual(candidateBundle,baseBundle);
 for(const [name,engine] of Object.entries({chromium,webkit}))test(name+' exact v964 resume preserves immutable payload, including empty reason',{timeout:120000},async()=>{
  let server,browser;
  const receipts=new Map(),allocations=new Map(),calls=[];
  try{
   server=http.createServer((req,res)=>{
    const p=new URL(req.url,'http://localhost').pathname;
    if(p==='/base.min.js'||p==='/candidate.min.js'){
     res.setHeader('Content-Type','application/javascript');
     return res.end(p==='/base.min.js'?baseBundle:candidateBundle);
    }
    if(p==='/pago-intento-idb.mjs'){res.setHeader('Content-Type','application/javascript');return res.end(store);}
    if(p.endsWith('/cartera')){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({saldo:-2,consumosPendientes:[{cargoKey:'synthetic:12',motivo:'Synthetic other purchase',monto:12,pendiente:12,estado:'pendiente'},{cargoKey:'synthetic:2',motivo:'Synthetic selected purchase',monto:2,pendiente:2,estado:'pendiente'}]}));}
    if(req.method==='POST'&&(p.endsWith('/abonar')||p.endsWith('/aplicar'))){
     let raw='';req.on('data',x=>raw+=x);req.on('end',()=>{
      const d=JSON.parse(raw),id=p.split('/')[3],key=JSON.stringify([id,d.opId]);calls.push({id,route:p.split('/').pop(),body:d});
      res.setHeader('Content-Type','application/json');
      if(p.endsWith('/abonar')){
       const prior=receipts.get(key);
       if(prior&&(prior.monto!==d.monto||prior.motivo!==d.motivo)){res.statusCode=409;return res.end(JSON.stringify({error:'immutable payment payload conflict'}));}
       const receipt=prior||{opId:d.opId,movimientoId:'receipt:'+id,monto:d.monto,motivo:d.motivo};receipts.set(key,receipt);return res.end(JSON.stringify(receipt));
      }
      if(![...receipts.values()].some(r=>r.movimientoId===d.abonoId)){res.statusCode=409;return res.end(JSON.stringify({error:'receipt missing'}));}
      const prior=allocations.get(key);
      if(prior&&JSON.stringify(prior.partes)!==JSON.stringify(d.partes)){res.statusCode=409;return res.end(JSON.stringify({error:'allocation conflict'}));}
      allocations.set(key,d);return res.end(JSON.stringify({opId:d.opId,aplicacionId:'apply:'+id}));
     });return;
    }
    res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><body><script src="/'+(p==='/base'?'base':'candidate')+'.min.js"></script></body>');
   });
   await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
   const origin='http://127.0.0.1:'+server.address().port;browser=await engine.launch();
   const ctx=await browser.newContext();await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   for(const mode of ['base','candidate'])for(const motive of ['','Abono','Pago parcial'])for(const lang of ['es','en']){
    const id='SYN-'+mode+'-'+lang+'-'+(motive===''?'empty':motive==='Abono'?'normal':'partial');
    const payment={opId:'customer-payment:'+id,monto:2,motivo:motive};
    receipts.set(JSON.stringify([id,payment.opId]),{...payment,movimientoId:'receipt:'+id}); // simulate lost ACK after commit
    const p=await ctx.newPage();await p.goto(origin+'/'+mode);
    const prepareModal=async({id,payment,lang})=>{
     const license=('SYNTHETIC-'+id).toUpperCase(),instance='fixture-device';
     localStorage.setItem('f123_owned',JSON.stringify({licenseCode:license,instanceId:instance}));
     window.OCAuth={rolActual:()=> 'dueno'};window.OCTienda={licenciaActual:()=>license};window.OCI18n={locale:()=>lang};
     window.AMG={PlanPagos:{estadoDelPlan:async()=>({hayPlan:false})}};
     const bytes=new TextEncoder().encode('f123-credit-intent-v1:'+license+'\u0000'+instance);
     const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
     const {createPaymentIntentStore}=await import('/pago-intento-idb.mjs');
     window.store=createPaymentIntentStore({indexedDB,namespace:hash});
     if(payment)await store.putIfAbsent({clientId:id,kind:'payment',value:payment});
    };
    await p.evaluate(prepareModal,{id,payment,lang});
    await p.evaluate(id=>abonarCliente(id,'Synthetic'),id);
    await p.waitForFunction(()=>document.getElementById('pp-ab-ok')&&!document.getElementById('pp-ab-ok').disabled&&document.querySelectorAll('.pp-chip').length===2);
     assert.match(await p.locator('#pp-ab-msg').textContent(),lang==='en'?/earlier payment will use its original reference/i:/Pago anterior por confirmar/);
     assert.deepEqual(await p.evaluate(id=>store.get({clientId:id,kind:'payment'}),id),payment);
    await p.locator('.pp-chip[data-k="synthetic:2"]').click();assert.equal(await p.locator('#pp-ab-monto').inputValue(),'2.00');
    await p.locator('#pp-ab-ok').click();
    let saved;
    if(mode==='base'&&motive===''){
     await p.waitForFunction(()=>document.getElementById('pp-ab-ok')&&!document.getElementById('pp-ab-ok').disabled);
     assert.match(await p.locator('#pp-ab-msg').textContent(),lang==='en'?/Payment unconfirmed/:/Pago sin confirmar/);
     assert.equal(calls.filter(x=>x.id===id).length,0);
     saved=await p.evaluate(id=>store.get({clientId:id,kind:'allocation'}),id);assert.equal(saved.motivo,'');assert.equal(saved.paymentOpId,payment.opId);
     await p.locator('#pp-ab-ok').click();await p.waitForFunction(()=>!document.getElementById('pp-ab-ok')?.disabled);
     assert.equal(calls.filter(x=>x.id===id).length,0);
     // A new document uses the corrected asset and the same IndexedDB records.
     await p.goto(origin+'/candidate');
     await p.evaluate(prepareModal,{id,lang});
     assert.deepEqual(await p.evaluate(id=>store.get({clientId:id,kind:'payment'}),id),payment);
     assert.deepEqual(await p.evaluate(id=>store.get({clientId:id,kind:'allocation'}),id),saved);
     await p.evaluate(id=>abonarCliente(id,'Synthetic'),id);
     await p.getByRole('button',{name:lang==='en'?'Resume operation':'Reanudar operación'}).waitFor();
     assert.equal(await p.locator('#pp-ab-monto').inputValue(),'2.00');
     await p.locator('#pp-ab-ok').click();
    }
    await p.waitForFunction(()=>!document.getElementById('pp-modal-abono'));
    const actual=calls.filter(x=>x.id===id);assert.equal(actual.length,2);
    assert.equal(actual[0].route,'abonar');assert.deepEqual(actual[0].body,payment);
    assert.equal(actual[1].route,'aplicar');assert.equal(actual[1].body.abonoId,'receipt:'+id);
    assert.deepEqual(actual[1].body.partes,[{cargoKey:'synthetic:2',monto:2}]);
    if(saved)assert.equal(actual[1].body.opId,saved.opId);
    assert.equal([...receipts.keys()].filter(k=>JSON.parse(k)[0]===id).length,1);assert.equal([...allocations.keys()].filter(k=>JSON.parse(k)[0]===id).length,1);
    assert.deepEqual(await p.evaluate(async id=>[await store.get({clientId:id,kind:'payment'}),await store.get({clientId:id,kind:'allocation'})],id),[null,null]);
    await p.close();
   }
  }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
 });
}
