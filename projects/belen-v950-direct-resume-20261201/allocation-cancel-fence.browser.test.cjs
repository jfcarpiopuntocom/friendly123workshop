'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{chromium,webkit}=require('playwright');
const {amendStore}=require('./allocation-cancel-fence.cjs');
const root=process.env.PRODUCT_DIR;assert(root,'PRODUCT_DIR required');
const original=fs.readFileSync(path.join(root,'docs/pago-intento-idb.mjs'),'utf8'),fixed=amendStore(original);
for(const [engine,launcher] of Object.entries({chromium,webkit}))test(engine+' actual IndexedDB allocation cancellation fence',{timeout:90000},async()=>{
 let server,browser,context;
 try{
 server=http.createServer((req,res)=>{
   if(req.url==='/old.mjs'||req.url==='/new.mjs'){res.setHeader('Content-Type','application/javascript');res.end(req.url==='/old.mjs'?original:fixed);return;}
   res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8">');
 });
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await launcher.launch();context=await browser.newContext();await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const a=await context.newPage(),b=await context.newPage();await a.goto(origin);await b.goto(origin);
 for(const mode of ['old','new']){
  const ns=(mode==='old'?'a':'b').repeat(64);
  for(const p of [a,b])await p.evaluate(async({mode,ns})=>{
   window.store=(await import('/'+mode+'.mjs')).createPaymentIntentStore({indexedDB,namespace:ns});
   window.allocation=id=>({opId:'alloc-'+id,paymentOpId:'pay-'+id,abonoId:null,monto:10,motivo:'Abono',partes:[{cargoKey:'cargo',monto:10}]});
   window.seed=id=>store.putIfAbsent({kind:'allocation',clientId:id,value:allocation(id),expectedGeneration:0});
   window.reserve=id=>store.putIfAbsent({kind:'payment',clientId:id,value:{opId:'pay-'+id,monto:10,motivo:'Abono'},requiredAllocationOpId:'alloc-'+id});
   window.cancel=id=>store.removeIfOp({kind:'allocation',clientId:id,expectedOpId:'alloc-'+id,unsentAllocationOnly:true});
   window.snapshot=async id=>({allocation:await store.observe({kind:'allocation',clientId:id}),payment:await store.observe({kind:'payment',clientId:id})});
   window.outcome=async fn=>{try{await fn();return true}catch(e){return false}};
  },{mode,ns});
  const states=[];
  // Both parties see the original unsent allocation; their commits are ordered explicitly.
  await a.evaluate(()=>seed('cancel-first'));
  assert.equal(await a.evaluate(()=>cancel('cancel-first')),true);
  const late=await b.evaluate(()=>outcome(()=>reserve('cancel-first')));
  assert.equal(late,mode==='old');
  let s=await a.evaluate(()=>snapshot('cancel-first'));
  assert.equal(s.allocation.value,null);assert.equal(s.allocation.generation,1);assert.equal(!!s.payment.value,mode==='old');
  states.push({case:'cancel-first',latePayment:late,orphan:!!s.payment.value});
  await a.evaluate(()=>seed('reserve-first'));await b.evaluate(()=>reserve('reserve-first'));
  const deleted=await a.evaluate(()=>outcome(()=>cancel('reserve-first')));
  assert.equal(deleted,mode==='old');s=await a.evaluate(()=>snapshot('reserve-first'));
  assert.equal(!!s.allocation.value,mode==='new');assert.equal(s.payment.value.opId,'pay-reserve-first');
  states.push({case:'reserve-first',deleted,orphan:!s.allocation.value});
  // Receipt is a distinct monotonic state even if the payment journal has no row.
  await a.evaluate(async()=>{await seed('confirmed');await store.replaceIfOp({kind:'allocation',clientId:'confirmed',expectedOpId:'alloc-confirmed',value:{...allocation('confirmed'),abonoId:'receipt'}})});
  const confirmedDeleted=await b.evaluate(()=>outcome(()=>cancel('confirmed')));
  assert.equal(confirmedDeleted,mode==='old');s=await a.evaluate(()=>snapshot('confirmed'));assert.equal(s.allocation.value?.abonoId,mode==='new'?'receipt':undefined);
  states.push({case:'confirmed',deleted:confirmedDeleted});
  // Normal cancellation before any payment remains available.
  await a.evaluate(()=>seed('normal'));assert.equal(await b.evaluate(()=>cancel('normal')),true);
  s=await a.evaluate(()=>snapshot('normal'));assert.equal(s.allocation.value,null);assert.equal(s.payment.value,null);assert.equal(s.allocation.generation,1);
  // A cancelled allocation cannot be recreated by an old observed generation.
  const stale=await b.evaluate(mode=>outcome(()=>store.putIfAbsent({kind:'allocation',clientId:'normal',value:allocation('normal'),expectedGeneration:mode==='new'?0:undefined})),mode);
  assert.equal(stale,mode==='old');
  // Unrelated customer reservations do not veto a legitimate cancellation.
  await a.evaluate(async()=>{await seed('independent');await seed('other');await reserve('other')});
  assert.equal(await b.evaluate(()=>cancel('independent')),true);
  assert.equal((await a.evaluate(()=>snapshot('other'))).payment.value.opId,'pay-other');
  // Transaction ordering is nondeterministic, but the invariant is not.
  let both=0;
  for(let i=0;i<20;i++){
   const id='race-'+i;await a.evaluate(id=>seed(id),id);
   const [c,p]=await Promise.all([a.evaluate(id=>outcome(()=>cancel(id)),id),b.evaluate(id=>outcome(()=>reserve(id)),id)]);
   if(c&&p)both++;
   s=await a.evaluate(id=>snapshot(id),id);
   if(mode==='new'){assert.notEqual(c,p);assert.equal(!!s.allocation.value,!!s.payment.value);assert.equal(!!s.payment.value,p);}
  }
  assert.equal(both,mode==='old'?20:0);
  console.log('ALLOCATION-FENCE',JSON.stringify({engine,mode,states,races:20,bothCommitted:both,staleRecreated:stale}));
 }
 }finally{if(context)await context.close();if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
});
