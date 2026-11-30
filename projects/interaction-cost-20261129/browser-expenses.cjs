'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(process.argv[2]||'');
const expected=process.argv[3];
if(!process.argv[2]||!['red','green'].includes(expected))throw Error('usage: node browser-expenses.cjs PRODUCT_CHECKOUT red|green');
const {chromium,webkit}=require(path.join(root,'node_modules/playwright'));
const {startServer,openDevice,enterAs}=require(path.join(root,'test/helpers/e2e-app.cjs'));
const sizes=(process.env.SIZES||'0,1000,20000,50000').split(',').map(Number);
const dwell=30000;
async function run(engine,name,n){
 let browser,srv,ctx;
 try{
  const s=await startServer();srv=s.srv;
  browser=await engine.launch({headless:true});
  const d=await openDevice(browser,s.base,{width:390,height:844});ctx=d.ctx;const page=d.page;
  await ctx.routeWebSocket(/.*/,socket=>socket.close({code:1008,reason:'Synthetic fixture: no sockets'}));
  await enterAs(page,'dueno','en');
  await page.waitForFunction(()=>typeof cargarGastos==='function'&&window.AMG?.Hechos&&window.OCBusinessReadModel&&window.OCSalesAudit);
  // Fixture storage, never a customer notebook. The native IDB implementation is exercised;
  // synthetic rows have no cryptographic chain and are NOT evidence for chain integrity.
  const seeded=await page.evaluate(async n=>{
   await AMG.Hechos.contar();
   const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('f123_hechos_db',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onupgradeneeded=()=>r.transaction.abort()});
   const ts=Date.now(),old=new Date(ts);old.setDate(1);old.setMonth(old.getMonth()-1);
   await new Promise((resolve,reject)=>{const tx=db.transaction('hechos','readwrite'),st=tx.objectStore('hechos');tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('seed abort'));tx.onerror=()=>reject(tx.error);
    for(let i=0;i<n;i++)st.put({id:'synthetic-scale-'+i,tipo:'venta',ts:ts-i,datos:{monto:100}});
    for(const [id,monto,motivo,t] of [['a',10,'',ts],['b',5,'',ts],['c',90,'[for:synthetic]',ts],['d',80,'[exp:synthetic]',ts],['e',70,'',old.getTime()]])st.put({id:'synthetic-pay-'+id,tipo:'cartera_abono',ts:t,datos:{monto,motivo}});
   });
   db.close();return AMG.Hechos.contar();
  },n);
  assert.ok(seeded>=n+5,'all synthetic records persisted');
  // Seed an expense through the real local API and require a visible unique value.
  await page.evaluate(async()=>{const r=await fetch('/api/gastos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({concepto:'Synthetic journey rent',monto:7,categoria:'rent',fecha:new Date().toISOString(),metodoPago:'cash'})});if(!r.ok)throw Error('expense fixture rejected: '+r.status)});
  const nav=[],errors=[],crashes=[];page.on('framenavigated',f=>{if(f===page.mainFrame())nav.push(f.url())});page.on('pageerror',e=>errors.push(e.message));page.on('crash',()=>crashes.push('renderer crash'));
  const initial=page.url();
  await page.evaluate(()=>{
   const metrics=window.__journey={reads:[],calls:[],resources:[],longTasks:[],mutations:0,events:[],started:0,finished:0,active:0,maxActive:0};
   const store=IDBObjectStore.prototype,index=IDBIndex.prototype;
   for(const [kind,p] of [['store',store],['index',index]]){const original=p.getAll;p.getAll=function(...args){const req=original.apply(this,args);if(metrics.started&&((kind==='store'&&this.name==='hechos')||(kind==='index'&&this.objectStore.name==='hechos'))){const row={kind,key:args[0]===undefined?null:String(args[0]),name:this.name,count:null,stack:String(new Error().stack||'')};metrics.reads.push(row);req.addEventListener('success',()=>{row.count=req.result.length});}return req;};}
   const actual=AMG.Hechos.todos;AMG.Hechos.todos=function(...args){if(metrics.started)metrics.calls.push({args,stack:String(new Error().stack||'')});return actual.apply(this,args)};
   const observer=new MutationObserver(records=>{if(metrics.started)metrics.mutations+=records.length});observer.observe(document.getElementById('vista-gastos'),{subtree:true,childList:true,characterData:true,attributes:true});
   if(window.PerformanceObserver&&PerformanceObserver.supportedEntryTypes?.includes('longtask')){new PerformanceObserver(list=>{if(metrics.started)metrics.longTasks.push(...list.getEntries().map(e=>({start:e.startTime,duration:e.duration})));}).observe({type:'longtask'});}
   for(const type of ['pagehide','pageshow','visibilitychange','beforeunload'])window.addEventListener(type,()=>metrics.events.push({type,time:performance.now()}));
   const original=window.cargarGastos;
   window.cargarGastos=async function(...args){if(metrics.started){metrics.active++;metrics.maxActive=Math.max(metrics.active,metrics.maxActive);}try{return await original.apply(this,args)}finally{if(metrics.started){metrics.active--;metrics.finished=performance.now();}}};
   document.addEventListener('click',event=>{if(event.target.closest('nav button[data-vista="gastos"]')&&!metrics.started)metrics.started=performance.now()},true);
  });
  // Trusted physical-style browser input: no direct cargarGastos call and no force.
  await page.locator('nav button[data-vista="gastos"]').click();
  await page.waitForFunction(()=>window.__journey?.finished>0&&window.__journey.active===0&&document.getElementById('vista-gastos').classList.contains('activa')&&document.getElementById('listaGastos').textContent.includes('Synthetic journey rent'),null,{timeout:30000});
  await page.waitForTimeout(dwell);
  const result=await page.evaluate(()=>{
   const m=window.__journey,summary=document.getElementById('gastosResumen');return {...m,summary:summary.textContent,visible:document.getElementById('vista-gastos').getBoundingClientRect().height>0,activeView:document.querySelector('nav button.activo')?.dataset.vista,domNodes:document.getElementById('vista-gastos').querySelectorAll('*').length,resources:performance.getEntriesByType('resource').filter(e=>e.startTime>=m.started).map(e=>({name:e.name,transferSize:e.transferSize,duration:e.duration})),heap:performance.memory?.usedJSHeapSize??null};
  });
  console.log(JSON.stringify({engine:name,n,expected,seeded,initial,final:page.url(),nav,errors,crashes,result}));
  assert.equal(page.url(),initial);assert.deepEqual(nav,[]);assert.deepEqual(crashes,[]);assert.deepEqual(errors,[]);
  assert.equal(result.activeView,'gastos');assert.equal(result.visible,true);assert.match(result.summary,/Money received this month/);
  // Scope explicit call and real IDB requests separately; concurrent global reads are evidence,
  // not attributed to Expenses without their call stacks.
  const expenseCalls=result.calls.filter(c=>/cargarGastos/.test(c.stack));
  assert.ok(expenseCalls.length>0,'Expenses call observed (instrumentation must not pass vacuously)');
  if(expected==='green') {assert.ok(expenseCalls.every(c=>c.args[0]==='cartera_abono'));assert.ok(result.reads.some(r=>r.kind==='index'&&r.key==='cartera_abono'&&r.count>=5));}
  else {assert.ok(expenseCalls.some(c=>c.args.length===0));assert.ok(result.reads.some(r=>r.kind==='store'&&r.count>=n+5));}
 }finally{await ctx?.close();await browser?.close();if(srv)await new Promise(resolve=>srv.close(resolve));}
}
(async()=>{for(const [name,engine] of [['chromium',chromium],['webkit',webkit]])for(const n of sizes)await run(engine,name,n);})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
