'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const root=path.resolve(process.env.PRODUCT_DIR);
const {chromium,webkit}=createRequire(path.join(root,'package.json'))('playwright');
const origin='https://allocation-identity.synthetic.test';
const hechos=fs.readFileSync(path.join(root,'docs/hechos.js'),'utf8'),cartera=fs.readFileSync(path.join(root,'docs/cartera.min.js'),'utf8');
const opId='customer-allocation:synthetic-replay-1';
for(const [name,engine] of Object.entries({chromium,webkit}))test(name+' real minified Cartera and independent native IDB replay',{timeout:120000},async()=>{
 let browser;
 try{
  browser=await engine.launch();
  const a=await browser.newContext(),b=await browser.newContext();
  async function open(ctx,device){
   const p=await ctx.newPage();
   await p.route('**/*',r=>r.request().url()===origin+'/'?r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Isolated fixture</title>'}):r.abort());
   await p.goto(origin);
   await p.evaluate(device=>{
    localStorage.setItem('f123_hechos_migrado_v1','1');
    localStorage.setItem('f123_owned',JSON.stringify({licenseCode:'F123-SYNTHETIC-ALLOC',instanceId:'synthetic-device-'+device}));
    window.OCAuth={rolActual:()=> 'dueno',usuarioActual:()=>({id:'u1',nombre:'Owner'})};
    window.OCTienda={cuadernoId:()=> 'nb-syn',licenciaActual:()=> 'F123-SYNTHETIC-ALLOC'};
    window.OCCurrentUser={id:'u1',nombre:'Owner'};
   },device);
   await p.addScriptTag({content:hechos});await p.addScriptTag({content:cartera});return p;
  }
  let A=await open(a,'A'),B=await open(b,'B');
  const seed=await A.evaluate(async()=>{
   await AMG.Cartera.registrarMovimiento('c','cargo',5,'First',{opId:'synthetic-charge-a'});
   await AMG.Cartera.registrarMovimiento('c','cargo',5,'Second',{opId:'synthetic-charge-b'});
   await AMG.Cartera.registrarMovimiento('c','abono',10,'Payment',{opId:'synthetic-payment'});
   return AMG.Hechos.todos();
  });
  assert.equal(seed.length,3);
  await B.evaluate(async hs=>{for(const h of hs)await AMG.Hechos.importarRemoto(h);},seed);
  const command=await A.evaluate(async()=>{
   const r=await AMG.Cartera.saldoDeCliente('c');
   const cargos=r.movimientos.filter(m=>m.tipo==='cargo');
   return {receipt:r.movimientos.find(m=>m.tipo==='abono').id,parts:cargos.map(m=>({cargoKey:m.cargoKey,monto:5}))};
  });
  assert.equal(command.parts.length,2);
  const submit=(p,reverse)=>p.evaluate(async({command,reverse,opId})=>{
   const parts=reverse?command.parts.slice().reverse().map(p=>({monto:p.monto,cargoKey:p.cargoKey})):command.parts;
   return AMG.Cartera.aplicarAbono('c',command.receipt,parts,[],opId);
  },{command,reverse,opId});
  const receipts=await Promise.all([submit(A,false),submit(B,true)]);
  assert.ok(receipts[0]?.id&&receipts[1]?.id);
  assert.notEqual(receipts[0].id,receipts[1].id);
  const [factsA,factsB]=await Promise.all([A.evaluate(()=>AMG.Hechos.todos()),B.evaluate(()=>AMG.Hechos.todos())]);
  assert.equal(factsA.length,4);assert.equal(factsB.length,4);
  await A.evaluate(async hs=>{for(const h of hs)await AMG.Hechos.importarRemoto(h);},factsB);
  await B.evaluate(async hs=>{for(const h of hs)await AMG.Hechos.importarRemoto(h);},factsA);
  async function verify(p){
   const r=await p.evaluate(async()=>{
    const f=await AMG.Hechos.todos(),r=await AMG.Cartera.saldoDeCliente('c');
    return {count:f.length,integrity:r.integridad.ok,saldo:r.saldo,conflicts:r.conflictosAplicacion,accepted:r.aplicacionesAceptadas,rows:r.movimientos.map(m=>({tipo:m.tipo,aplicado:m.aplicado,pendiente:m.pendiente,sinAsignar:m.sinAsignar}))};
   });
   assert.equal(r.count,5);assert.equal(r.integrity,true);assert.equal(r.saldo,0);assert.equal(r.conflicts,0);
   assert.deepEqual(r.accepted.slice().sort(),receipts.map(x=>String(x.id)).sort());
   assert.deepEqual(r.rows.filter(x=>x.tipo==='cargo').map(x=>x.aplicado),[5,5]);
   assert.deepEqual(r.rows.filter(x=>x.tipo==='cargo').map(x=>x.pendiente),[0,0]);
   assert.equal(r.rows.find(x=>x.tipo==='abono').sinAsignar,0);
  }
  await verify(A);await verify(B);
  await A.close();A=await open(a,'A');await verify(A);
  const retry=await submit(A,true);assert.ok(receipts.some(r=>r.id===retry.id));
  await verify(A);
  const changed=await A.evaluate(async({command,opId})=>{
   try{await AMG.Cartera.aplicarAbono('c',command.receipt,[{...command.parts[0],monto:4},command.parts[1]],[],opId);return false;}catch(e){return e.status===409;}
  },{command,opId});
  assert.equal(changed,true);await verify(A);
 }finally{if(browser)await browser.close();}
});
// Explicit signed-fact transfer, NOT live network or physical device acceptance.
