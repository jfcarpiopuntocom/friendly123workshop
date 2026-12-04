'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {execFileSync}=require('node:child_process'),{createRequire}=require('node:module');
const product=path.resolve(process.env.PRODUCT_DIR),lab=path.resolve(process.env.LAB_DIR);
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:product,encoding:'utf8'}).trim(),'bb11ca8f84d0064fa8ecea957c9430f37bc45d98');
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:lab,encoding:'utf8'}).trim(),'25caed5d374d222778eee923e9f867f20b568730');
const {chromium,webkit}=createRequire(path.join(product,'package.json'))('playwright');
const raw=fs.readFileSync(path.join(product,'src/pago-intento-idb.mjs'),'utf8');
assert.equal(raw,fs.readFileSync(path.join(product,'docs/pago-intento-idb.mjs'),'utf8'));
const experiment=fs.readFileSync(path.join(lab,'projects/fiado-id-order-v964-20261204/order.test.cjs'),'utf8');
const i=experiment.indexOf('function replaceOnce('),j=experiment.indexOf('async function make(',i);
assert(i>=0&&j>i);
const candidate=new Function('raw','assert',experiment.slice(i,j)+'\nreturn candidate;')(raw,assert);
function abortAfter(src,stage){
 const i=src.indexOf('    async archiveIncompatibleAllocation('),j=src.indexOf('    async removeIfOp(',i);
 assert(i>=0&&j>i);
 const block=src.slice(i,j);
 const anchors={add:'archive.onsuccess=()=>{',put:'mark.onsuccess=()=>{',delete:'del.onsuccess=()=>result(true);'};
 const anchor=anchors[stage];assert.equal(block.split(anchor).length,2);
 const replace=stage==='delete'?'del.onsuccess=()=>{store.transaction.abort();};':anchor+'store.transaction.abort();return;';
 return src.slice(0,i)+block.replace(anchor,replace)+src.slice(j);
}
const sources={base:raw,candidate};
for(const mode of ['base','candidate'])for(const stage of ['add','put','delete'])sources[mode+'-'+stage]=abortAfter(sources[mode],stage);
const namespace='a'.repeat(64);
const p={opId:'customer-payment:synthetic',monto:2,motivo:''};
const a={opId:'customer-allocation:synthetic',paymentOpId:p.opId,abonoId:null,monto:3,motivo:'',partes:[{cargoKey:'cargo:1',monto:1},{cargoKey:'cargo:2',monto:2}]};
const reverseKeys=x=>Object.fromEntries(Object.keys(x).reverse().map(k=>[k,x[k]]));
const reordered={...reverseKeys(a),partes:a.partes.map(reverseKeys)};
const refs={namespace,p,a,reordered,reorderedPayment:reverseKeys(p)};
for(const [engineName,engine] of Object.entries({chromium,webkit}))test(engineName+' native IDB exact-source identity, abort and two-tab gates',{timeout:120000},async()=>{
 let server,browser;
 try{
  server=http.createServer((req,res)=>{
   const file=new URL(req.url,'http://localhost').pathname.slice(1);
   if(file.endsWith('.mjs')&&Object.hasOwn(sources,file.slice(0,-4))){
    res.setHeader('Content-Type','application/javascript');return res.end(sources[file.slice(0,-4)]);
   }
   res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Synthetic isolated fixture</title>');
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await engine.launch();const context=await browser.newContext();
  await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const page=await context.newPage();await page.goto(origin);
  const setup=async(page,mode,id,seed=true)=>page.evaluate(async({refs,mode,id,seed})=>{
   const {createPaymentIntentStore}=await import('/'+mode+'.mjs');
   const store=createPaymentIntentStore({indexedDB,namespace:refs.namespace});
   const pk={clientId:id,kind:'payment'},ak={clientId:id,kind:'allocation'};
   if(seed){await store.putIfAbsent({...pk,value:refs.p});await store.putIfAbsent({...ak,value:refs.a});}
   window.fixture={store,pk,ak,refs};
  },{refs,mode,id,seed});
  const dump=async(page)=>page.evaluate(async()=>{
   const {store,pk,ak,refs}=fixture;
   const archives=await new Promise((resolve,reject)=>{
    const q=indexedDB.open('f123_payment_intents_v1',1);
    q.onerror=()=>reject(q.error);q.onsuccess=()=>{
     const db=q.result,tx=db.transaction('intents'),r=tx.objectStore('intents').getAll();
     r.onsuccess=()=>resolve(r.result.filter(x=>x.key.startsWith(JSON.stringify([refs.namespace,ak.clientId,'allocation'])+':incompatible:')));
     r.onerror=()=>reject(r.error);tx.oncomplete=()=>db.close();tx.onabort=()=>db.close();
    };
   });
   return {payment:await store.get(pk),allocation:await store.observe(ak),archives};
  });
  const capture=async(page,operation)=>page.evaluate(async op=>{
   const {store,pk,ak,refs}=fixture;
   try{
    let value;
    if(op==='retry')value=await store.putIfAbsent({...pk,value:refs.reorderedPayment});
    else if(op==='receipt')value=await store.replaceIfOp({...ak,expectedOpId:refs.a.opId,value:{...refs.reordered,abonoId:'receipt-1'}});
    else if(op==='change')value=await store.putIfAbsent({...pk,value:{...refs.p,monto:4}});
    else value=await store.archiveIncompatibleAllocation({clientId:ak.clientId,payment:op==='archive-reordered'?refs.reorderedPayment:refs.p,allocation:op==='archive-reordered'?refs.reordered:refs.a});
    return {ok:true,value};
   }catch(e){return {ok:false,error:String(e.message||e)};}
  },operation);
  for(const mode of ['base','candidate']){
   await setup(page,mode,mode+'-identity');
   const retry=await capture(page,'retry');assert.equal(retry.ok,mode==='candidate');
   if(retry.ok)assert.equal(retry.value.created,false);
   assert.equal((await capture(page,'change')).ok,false);
   const receipt=await capture(page,'receipt');assert.equal(receipt.ok,mode==='candidate');
   assert.equal((await dump(page)).allocation.value.abonoId,mode==='candidate'?'receipt-1':null);
   await setup(page,mode,mode+'-order-archive');
   const result=await capture(page,'archive-reordered');assert.equal(result.ok,mode==='candidate');
   const state=await dump(page);assert.deepEqual(state.payment,p);
   assert.equal(state.archives.length,mode==='candidate'?1:0);
   assert.equal(state.allocation.generation,mode==='candidate'?1:0);
   for(const stage of ['add','put','delete']){
    const id=mode+'-abort-'+stage;
    await setup(page,mode+'-'+stage,id);
    const before=await dump(page);
    const outcome=await capture(page,'archive');
    assert.equal(outcome.ok,false,mode+' '+stage+' must reject after injected abort');
    assert.match(outcome.error,/abort/i);
    assert.deepEqual(await dump(page),before,mode+' '+stage+' rolls back all rows and generation');
    await setup(page,mode,id,false);assert.equal((await capture(page,'archive')).ok,true);
    const after=await dump(page);assert.deepEqual(after.payment,p);assert.equal(after.allocation.value,null);assert.equal(after.allocation.generation,1);assert.equal(after.archives.length,1);
   }
   const second=await context.newPage();await second.goto(origin);
   const id=mode+'-two-tabs';await setup(page,mode,id);await setup(second,mode,id,false);
   const outcomes=await Promise.all([capture(page,'archive'),capture(second,'archive')]);
   assert.equal(outcomes.filter(x=>x.ok).length,1);
   const after=await dump(second);assert.deepEqual(after.payment,p);assert.equal(after.allocation.value,null);assert.equal(after.allocation.generation,1);assert.equal(after.archives.length,1);
   await second.close();
  }
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
});

const uiSource=fs.readFileSync(path.join(product,'docs/plan-pagos-ui.js'),'utf8');
function exactReplace(s,a,b){assert.equal(s.split(a).length,2,'UI anchor drift: '+a);return s.replace(a,b);}
function canonicalPaymentJSON(dato){
 return JSON.stringify(dato,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
}
const uiAnchor='  function _pagoSinRecibo(dato) {';
let uiCandidate=exactReplace(uiSource,uiAnchor,canonicalPaymentJSON.toString()+'\n'+uiAnchor);
for(const [a,b] of [
 ['return JSON.stringify(copia);','return canonicalPaymentJSON(copia);'],
 ['JSON.stringify(existente) !== JSON.stringify(dato)','canonicalPaymentJSON(existente) !== canonicalPaymentJSON(dato)'],
 ['JSON.stringify(comprobado) !== JSON.stringify(dato)','canonicalPaymentJSON(comprobado) !== canonicalPaymentJSON(dato)'],
 ['JSON.stringify(refs[0]) !== JSON.stringify(anterior)','canonicalPaymentJSON(refs[0]) !== canonicalPaymentJSON(anterior)']
])uiCandidate=exactReplace(uiCandidate,a,b);
test('exact UI: repairing only compatibility is insufficient; complete candidate needs no rewrite',async()=>{
 const i=uiSource.indexOf(uiAnchor),j=uiSource.indexOf('  async function _pagoLiberarReferencia(',i);
 assert(i>=0&&j>i);
 const base=uiSource.slice(i,j),helper=canonicalPaymentJSON.toString()+'\n';
 const partial=exactReplace(base,'return JSON.stringify(copia);','return canonicalPaymentJSON(copia);');
 let fixed=partial;
 for(const [a,b] of [
  ['JSON.stringify(existente) !== JSON.stringify(dato)','canonicalPaymentJSON(existente) !== canonicalPaymentJSON(dato)'],
  ['JSON.stringify(comprobado) !== JSON.stringify(dato)','canonicalPaymentJSON(comprobado) !== canonicalPaymentJSON(dato)']
 ])fixed=exactReplace(fixed,a,b);
 for(const [mode,src] of [['base',base],['partial',partial],['full',fixed]]){
  let writes=0;const ctx={tienda:'synthetic',rol:'dueno',store:{get:async()=>p,replaceIfOp:async()=>{writes++;}}};
  const fn=new Function('global','_pagoMismaSesion','_pagoIDB','abonoPendiente','leerAsignacion',helper+src+'\nreturn guardarReferenciaPagoDurable;')({OCI18n:{locale:()=> 'en'}},()=>{},async()=>ctx,()=>null,()=>null);
  const result=fn('synthetic',reverseKeys(p),false,'client','payment',{ctx});
  if(mode==='base'){await assert.rejects(result,/original opId/);assert.equal(writes,0);}
  else if(mode==='partial'){await assert.rejects(result,/no durable readback/);assert.equal(writes,1);}
  else {assert.equal(await result,ctx);assert.equal(writes,0);}
 }
});
function makeBundle(){
 const scratch=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'friendly-order-'));
 try{
  const docs=path.join(scratch,'docs'),scripts=path.join(scratch,'scripts');fs.mkdirSync(docs);fs.mkdirSync(scripts);
  const build=path.join(scripts,'build-min-scripts.cjs');
  fs.copyFileSync(path.join(product,'docs/index.html'),path.join(docs,'index.html'));
  fs.copyFileSync(path.join(product,'scripts/build-min-scripts.cjs'),build);
  fs.writeFileSync(path.join(docs,'plan-pagos-ui.js'),uiCandidate);
  execFileSync(process.execPath,[build],{env:{...process.env,NODE_PATH:path.join(product,'node_modules')},stdio:'pipe'});
  return fs.readFileSync(path.join(docs,'plan-pagos-ui.min.js'));
 }finally{fs.rmSync(scratch,{recursive:true,force:true});}
}
const baseBundle=fs.readFileSync(path.join(product,'docs/plan-pagos-ui.min.js')),fixedBundle=makeBundle();
assert.notDeepEqual(baseBundle,fixedBundle);
for(const [engineName,engine] of Object.entries({chromium,webkit}))test(engineName+' exact served modal: equivalent legacy and IDB references, real mutation blocked',{timeout:120000},async()=>{
 let server,browser;
 const receipts=new Map(),applications=new Map(),calls=[];
 try{
  server=http.createServer((req,res)=>{
   const p=new URL(req.url,'http://localhost').pathname;
   const asset=p.match(/^\/(base|candidate)\/(plan-pagos-ui\.min\.js|pago-intento-idb\.mjs)$/);
   if(asset){res.setHeader('Content-Type','application/javascript');return res.end(asset[2]==='plan-pagos-ui.min.js'?(asset[1]==='base'?baseBundle:fixedBundle):(asset[1]==='base'?raw:candidate));}
   if(p.endsWith('/cartera')){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({saldo:-2,consumosPendientes:[{cargoKey:'synthetic:2',motivo:'Synthetic selected purchase',monto:2,pendiente:2,estado:'pendiente'}]}));}
   if(req.method==='POST'&&(p.endsWith('/abonar')||p.endsWith('/aplicar'))){
    let body='';req.on('data',x=>body+=x);req.on('end',()=>{
     const d=JSON.parse(body),id=p.split('/')[3],key=JSON.stringify([id,d.opId]),kind=p.split('/').pop();calls.push({id,kind,body:d});
     res.setHeader('Content-Type','application/json');
     if(kind==='abonar'){
      const prior=receipts.get(key);
      if(!prior||prior.monto!==d.monto||prior.motivo!==d.motivo){res.statusCode=409;return res.end(JSON.stringify({error:'original receipt mismatch'}));}
      return res.end(JSON.stringify(prior));
     }
     if(![...receipts.values()].some(r=>r.movimientoId===d.abonoId)||d.partes.length!==1||d.partes[0].cargoKey!=='synthetic:2'||d.partes[0].monto!==2){res.statusCode=409;return res.end(JSON.stringify({error:'allocation mismatch'}));}
     applications.set(key,d);return res.end(JSON.stringify({opId:d.opId,aplicacionId:'apply:'+id}));
    });return;
   }
   const mode=p.startsWith('/base')?'base':'candidate';
   res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><body><script src="/'+mode+'/plan-pagos-ui.min.js"></script></body>');
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const origin='http://127.0.0.1:'+server.address().port;browser=await engine.launch();
  const ctx=await browser.newContext();await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  for(const mode of ['base','candidate'])for(const scenario of ['payment','allocation','changed'])for(const lang of ['es','en']){
   const id='SYN-'+mode+'-'+scenario+'-'+lang;
   const payment={opId:'customer-payment:'+id,monto:2,motivo:'Abono'};
   const allocation={opId:'customer-allocation:'+id,paymentOpId:payment.opId,abonoId:null,partes:[{cargoKey:'synthetic:2',monto:2}],monto:2,motivo:'Abono'};
   receipts.set(JSON.stringify([id,payment.opId]),{...payment,movimientoId:'receipt:'+id});
   const page=await ctx.newPage();await page.goto(origin+'/'+mode+'/');
   await page.evaluate(async({id,payment,allocation,scenario,lang,mode})=>{
    const license=('SYNTHETIC-'+id).toUpperCase(),instance='fixture-device';
    localStorage.setItem('f123_owned',JSON.stringify({licenseCode:license,instanceId:instance}));
    window.OCAuth={rolActual:()=> 'dueno'};window.OCTienda={licenciaActual:()=>license};window.OCI18n={locale:()=>lang};
    window.AMG={PlanPagos:{estadoDelPlan:async()=>({hayPlan:false})}};
    const bytes=new TextEncoder().encode('f123-credit-intent-v1:'+license+'\u0000'+instance);
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    const {createPaymentIntentStore}=await import('/'+mode+'/pago-intento-idb.mjs');
    window.store=createPaymentIntentStore({indexedDB,namespace:hash});
    const reverse=x=>Object.fromEntries(Object.keys(x).reverse().map(k=>[k,x[k]]));
    await store.putIfAbsent({clientId:id,kind:'payment',value:payment});
    const lp=reverse(payment);if(scenario==='changed')lp.monto=3;
    localStorage.setItem('f123_customer_payment_intent_v1:'+id,JSON.stringify(lp));
    if(scenario==='allocation'){
     await store.putIfAbsent({clientId:id,kind:'allocation',value:allocation});
     localStorage.setItem('f123_customer_allocation_intent_v1:'+id,JSON.stringify({...reverse(allocation),partes:allocation.partes.map(reverse)}));
    }
    abonarCliente(id,'Synthetic');
   },{id,payment,allocation,scenario,lang,mode});
   if(mode==='base'||scenario==='changed'){
    await page.waitForFunction(()=>document.getElementById('pp-ab-msg')?.textContent.includes('Payment intent conflict'));
    assert.equal(await page.locator('#pp-ab-ok').isDisabled(),true);
    assert.equal(calls.filter(x=>x.id===id).length,0);
    assert.deepEqual(await page.evaluate(id=>store.get({clientId:id,kind:'payment'}),id),payment);
   }else{
    await page.waitForFunction(()=>document.getElementById('pp-ab-ok')&&!document.getElementById('pp-ab-ok').disabled);
    if(scenario==='payment'){
     await page.locator('.pp-chip[data-k="synthetic:2"]').click();
    }
    assert.equal(await page.locator('#pp-ab-monto').inputValue(),'2.00');
    await page.locator('#pp-ab-ok').click();
    await page.waitForFunction(()=>!document.getElementById('pp-modal-abono'));
    const actual=calls.filter(x=>x.id===id);
    assert.equal(actual.length,2);assert.equal(actual[0].kind,'abonar');assert.deepEqual(actual[0].body,payment);
    assert.equal(actual[1].kind,'aplicar');assert.equal(actual[1].body.abonoId,'receipt:'+id);
    assert.deepEqual(actual[1].body.partes,[{cargoKey:'synthetic:2',monto:2}]);
    assert.equal([...applications.keys()].filter(k=>JSON.parse(k)[0]===id).length,1);
    assert.deepEqual(await page.evaluate(async id=>[await store.get({clientId:id,kind:'payment'}),await store.get({clientId:id,kind:'allocation'}),localStorage.getItem('f123_customer_payment_intent_v1:'+id),localStorage.getItem('f123_customer_allocation_intent_v1:'+id)],id),[null,null,null,null]);
   }
   await page.close();
  }
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
});
