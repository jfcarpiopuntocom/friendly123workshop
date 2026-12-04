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
