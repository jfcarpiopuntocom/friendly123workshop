'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process'),{createRequire}=require('node:module');
const product=path.resolve(process.env.PRODUCT_DIR);
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:product,encoding:'utf8'}).trim(),'bb11ca8f84d0064fa8ecea957c9430f37bc45d98');
const {chromium,webkit}=createRequire(path.join(product,'package.json'))('playwright');
const names=['port2-typed-ops-idb-store.mjs','port2-typed-ops-reconciler.mjs','port2-cross-device-failback.mjs','port2-typed-ops-client.mjs','credit-payment-command.mjs'];
const sources=Object.fromEntries(names.map(n=>[n,fs.readFileSync(path.join(product,'src',n))]));
const LICENSE='F123-SYNT-C21FAILBK',INSTANCE='synthetic-device',ROOM='a'.repeat(32)+'-ops';
for(const [name,engine] of Object.entries({chromium,webkit}))test(name+' actual HTTP client/native IDB: uncertain customer payment custody',{timeout:120000},async()=>{
 let server,browser;
 const rows=new Map(),attempts=new Map(),faults=new Map(),tickets=new Set();
 const trace=[];
 let issued=0;
 const json=(res,status,data)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(data));};
 try{
  server=http.createServer((req,res)=>{
   const url=new URL(req.url,'http://127.0.0.1');
   if(Object.hasOwn(sources,url.pathname.slice(1))){res.setHeader('content-type','text/javascript');return res.end(sources[url.pathname.slice(1)]);}
   if(req.method==='POST'&&(url.pathname==='/ticket'||url.pathname==='/ops')){
    let raw='';req.on('data',s=>raw+=s);req.on('end',()=>{
     const d=JSON.parse(raw);
     trace.push({route:url.pathname,opId:d.opId||null,scope:d.scopes||null,tokenPresent:!!req.headers.authorization});
     if(url.pathname==='/ticket'){
      if(d.room!==ROOM||JSON.stringify(d.scopes)!=='["ops:payment"]'||d.credentials.licenseCode!==LICENSE)return json(res,403,{ok:false});
      const token='synthetic'+(++issued)+'.sig';tickets.add(token);return json(res,200,{ok:true,token,expiresAt:Date.now()+30000});
     }
     const token=(req.headers.authorization||'').replace(/^Bearer /,'');
     if(!tickets.delete(token)||req.headers['x-f123-license']!==LICENSE)return json(res,403,{ok:false});
     const id=d.opId;attempts.set(id,(attempts.get(id)||0)+1);
     const fault=faults.get(id);
     if(fault==='auth')return json(res,403,{ok:false});
     if(fault==='conflict')return json(res,409,{ok:false});
     const existing=rows.get(id);
     if(existing&&JSON.stringify(existing)!==JSON.stringify(d))return json(res,409,{ok:false});
     rows.set(id,d);
     if(fault==='lost')return res.destroy();
     if(fault==='503')return json(res,503,{ok:false});
     const receipt={license:d.license,opId:id,kind:d.kind,receiptId:crypto.createHash('sha256').update(JSON.stringify(d)).digest('hex').slice(0,24),acceptedAt:1700000000000,stage:'stored-for-application'};
     if(fault==='bad-receipt')receipt.receiptId='0'.repeat(24);
     return json(res,existing?200:202,{ok:true,duplicate:!!existing,receipt});
    });return;
   }
   res.setHeader('content-type','text/html');res.end('<!doctype html><title>Isolated payment fixture</title>');
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await engine.launch();const ctx=await browser.newContext();
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const setup=async(page,scenario)=>page.evaluate(async({scenario,LICENSE,INSTANCE,ROOM})=>{
   const {createTypedOpsIdbStore}=await import('/port2-typed-ops-idb-store.mjs');
   const {createTypedOpsReconciler}=await import('/port2-typed-ops-reconciler.mjs');
   const {createVerifiedCrossDeviceFailbackCoordinator}=await import('/port2-cross-device-failback.mjs');
   const {dispatchTypedCommercialCommand}=await import('/port2-typed-ops-client.mjs');
   const {creditPaymentCommandFromDurableFact}=await import('/credit-payment-command.mjs');
   const opId='customer-payment:synthetic-'+scenario;
   const command=await creditPaymentCommandFromDurableFact({license:LICENSE,opId,readPersistedFacts:async()=>[{tipo:'cartera_abono',datos:{opId,clienteId:'synthetic-client',monto:2}}]});
   const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(scenario));
   const namespace=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
   const store=createTypedOpsIdbStore({indexedDB,namespace});
   const send=(url,opts)=>{
    const u=new URL(url);
    if(u.hostname==='friendly123-licencias.jfcarpio.workers.dev'&&u.pathname==='/ws/ticket')return fetch('/ticket',opts);
    if(u.hostname==='friendly123-yparty-port2-canary-qa.jfcarpio.workers.dev'&&u.pathname==='/parties/tienda/'+ROOM)return fetch('/ops',opts);
    throw Error('unexpected network target');
   };
   const dispatch=cmd=>dispatchTypedCommercialCommand({room:ROOM,licenseCode:LICENSE,instanceId:INSTANCE,command:cmd,getCredentials:()=>({kind:'owner',licenseCode:LICENSE,instanceId:INSTANCE,pin:'123'}),fetch:send,isVisible:()=>true});
   const reconciler=createTypedOpsReconciler({store,dispatch,isVisible:()=>true,schedule:()=>1,cancelSchedule:()=>{}});
   const coordinator=createVerifiedCrossDeviceFailbackCoordinator({store,reconciler,isVisible:()=>true,openCatalogSession:async()=>({frozenHead:'synthetic-head',close(){},isActive:()=>true})});
   window.fixture={store,reconciler,coordinator,command};
  },{scenario,LICENSE,INSTANCE,ROOM});
  for(const scenario of ['queued','lost','503','auth-after','bad-receipt','conflict']){
   const id='customer-payment:synthetic-'+scenario;
   faults.set(id,scenario==='auth-after'?'queued':scenario);
   let page=await ctx.newPage();await page.goto(origin);await setup(page,scenario);
   const first=await page.evaluate(async()=>{
    const {coordinator,command}=fixture;const active=await coordinator.activate20();
    const result=await coordinator.submitCommercial(command);
    await coordinator.failbackToLegacy('synthetic network outage');
    const legacy=await coordinator.canDispatchOnLegacy(command.opId);
    const fresh=await coordinator.canDispatchOnLegacy('customer-payment:fresh-123456');
    coordinator.destroy();return {active,result,legacy,fresh};
   });
   const diagnostic=JSON.stringify({name,scenario,first,issued,attempts:attempts.get(id)||0,rows:rows.has(id),trace:trace.slice(-8)});
   assert.equal(first.active.ok,true,diagnostic);assert.equal(first.result.committed,false,diagnostic);assert.equal(first.result.fallbackLegacy,false,diagnostic);
   assert.equal(first.legacy,false);assert.equal(first.fresh,true);
   if(scenario==='queued'||scenario==='auth-after')assert.equal(first.result.stage,'queued-not-committed');
   if(scenario==='conflict')assert.equal(first.result.quarantine,true);
   else assert.equal(first.result.reconcileRequired,true);
   await page.close();
   page=await ctx.newPage();await page.goto(origin);await setup(page,scenario);
   faults.set(id,scenario==='auth-after'?'auth':scenario==='conflict'?'conflict':'queued');
   const resumed=await page.evaluate(async()=>{
    const {coordinator,command,store}=fixture;
    const before=await coordinator.canDispatchOnLegacy(command.opId);
    const drained=await coordinator.drainLatchedSameDo();
    const after=await coordinator.canDispatchOnLegacy(command.opId);
    return {before,after,drained,rows:await store.loadAll(),settled:await store.loadCommittedOpIds(),command};
   });
   assert.equal(resumed.before,false);assert.equal(resumed.after,false);
   assert.equal(resumed.rows.length,1);assert.deepEqual(resumed.rows[0].command,resumed.command);assert.deepEqual(resumed.settled,[]);
   assert.equal(resumed.drained.attempted,scenario==='conflict'?0:1);
   if(scenario!=='conflict'){
    assert.equal(resumed.drained.results[0].committed,false);assert.equal(resumed.drained.results[0].fallbackLegacy,false);
    assert.equal(resumed.drained.results[0].stage,scenario==='auth-after'?'paused-auth-required':'queued-not-committed');
    assert.equal(rows.get(id).amountCents,200);assert.equal(rows.get(id).clienteId,'synthetic-client');
   }
   assert.equal(attempts.get(id),scenario==='conflict'?1:2);
   await page.close();
  }
  assert.equal(rows.size,5,'one inbox row per accepted synthetic opId, NOT proof of economic commit');
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
});
// Native browser storage and real fetch over loopback; external network denied.
// Server is a deliberately queued-only synthetic fixture, NOT deployed Worker/DO.
// Closing/reopening a page in one context is a same-device restart, NOT cross-device convergence.
