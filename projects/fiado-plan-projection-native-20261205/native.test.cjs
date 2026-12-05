'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createRequire}=require('node:module'),{execFileSync}=require('node:child_process');
const product=path.resolve(process.env.PRODUCT_DIR),lab=path.resolve(process.env.LAB_DIR);
const sha=execFileSync('git',['rev-parse','HEAD'],{cwd:product,encoding:'utf8'}).trim();
assert.equal(sha,'988e444bfad1b6875b79d930fee63653bea36c8b');
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:lab,encoding:'utf8'}).trim(),'9ed34c75d6f5ad7ee174f30b4ec15e369bc4069f');
const {chromium,webkit}=createRequire(path.join(product,'package.json'))('playwright');
const read=f=>fs.readFileSync(path.join(product,'docs',f),'utf8');
const experiment=fs.readFileSync(path.join(lab,'projects/fiado-plan-projection-parity-20261205/projection.test.cjs'),'utf8');
const i=experiment.indexOf('function candidateFor('),j=experiment.indexOf('const candidate=candidateFor(plan);',i);
assert(i>=0&&j>i);
const transform=new Function('assert',experiment.slice(i,j)+'\nreturn candidateFor;')(assert);
const raw=read('plan-pagos.js'),candidate=transform(raw);
const sources=[read('hechos.js'),read('cartera.js')];
const origin='https://ledger.synthetic.test';
for(const [engineName,engine] of Object.entries({chromium,webkit}))test(engineName+' A/B/A independent native ledgers: payment plan parity',{timeout:120000},async()=>{
 let browser;
 try{
  browser=await engine.launch();
  for(const mode of ['base','candidate']){
   const contexts=await Promise.all([browser.newContext(),browser.newContext()]);
   const open=async k=>{
    const ctx=contexts[k],p=await ctx.newPage();
    await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Isolated synthetic ledger</title>'}):r.abort());
    await p.goto(origin);
    await p.evaluate(k=>{
     localStorage.setItem('f123_hechos_migrado_v1','1');
     localStorage.setItem('f123_owned',JSON.stringify({licenseCode:'F123-SYNTHETIC-PLAN',instanceId:'synthetic-device-'+k}));
    },k);
    for(const src of [...sources,mode==='base'?raw:candidate])await p.addScriptTag({content:src});
    return p;
   };
   let a=await open(0),b=await open(1);
   const facts=p=>p.evaluate(()=>AMG.Hechos.todos());
   const transfer=async(from,to)=>{
    const hs=await facts(from);
    return to.evaluate(async hs=>{let n=0;for(const h of hs)if(await AMG.Hechos.importarRemoto(h))n++;return n;},hs);
   };
   const view=p=>p.evaluate(async()=>{
    const H=AMG.Hechos,C=AMG.Cartera,P=AMG.PlanPagos;
    const hs=await H.todos(),r=await C.saldoDeCliente('c1'),status=await P.estadoDelPlan('c1',Date.now()+86400000);
    return {saldo:r.saldo,paid:status.abonadoDesdeElPlan,integrity:r.integridad.ok,receipts:hs.filter(h=>h.tipo==='cartera_abono').map(h=>h.id).sort(),total:hs.length};
   });
   await a.evaluate(async()=>{
    await AMG.Cartera.registrarMovimiento('c1','cargo',35,'Fixture debt',{opId:'synthetic-debt-35'});
    await AMG.PlanPagos.crearPlan('c1',{montoTotal:35,numCuotas:1,primerVencimiento:Date.now(),frecuencia:'mensual'});
   });
   assert.equal(await transfer(a,b),2);
   const pay=(p,opId,monto)=>p.evaluate(({opId,monto})=>AMG.Cartera.registrarMovimiento('c1','abono',monto,'Fixture payment',{opId}),{opId,monto});
   // Same synthetic external reference is delivered to two offline callers;
   // each local ledger commits independently before synchronization.
   const [pa,pb]=await Promise.all([pay(a,'customer-payment:same-0001',10),pay(b,'customer-payment:same-0001',10)]);
   assert.notEqual(pa.id,pb.id);
   assert.equal((await view(a)).saldo,-25);assert.equal((await view(b)).saldo,-25);
   assert.equal(await transfer(a,b),1);assert.equal(await transfer(b,a),1);
   assert.equal(await transfer(a,b),0);assert.equal(await transfer(b,a),0);
   for(const p of [a,b]){
    const x=await view(p);assert.equal(x.saldo,-25);assert.equal(x.paid,mode==='base'?20:10);
    assert.equal(x.receipts.length,2);assert.equal(x.integrity,true);
   }
   // Equal-value independent payments MUST NOT collapse.
   await Promise.all([pay(a,'customer-payment:legit-0001',5),pay(b,'customer-payment:legit-0002',5)]);
   await transfer(a,b);await transfer(b,a);assert.equal(await transfer(a,b),0);
   const before=await view(a);assert.equal(before.saldo,-15);assert.equal(before.paid,mode==='base'?30:20);
   assert.equal(before.receipts.length,4);assert.equal(before.integrity,true);assert.deepEqual(await view(b),before);
   await a.close();await b.close();a=await open(0);b=await open(1);
   assert.deepEqual(await view(a),before);assert.deepEqual(await view(b),before);
   assert.equal(await transfer(a,b),0);assert.equal(await transfer(b,a),0);
   for(const ctx of contexts)await ctx.close();
  }
 }finally{if(browser)await browser.close();}
});
// Same-origin contexts have independent native IndexedDB. Explicit exact Hechos import
// is a controlled transport fixture, not an end-to-end Yjs/network/physical-device test.
