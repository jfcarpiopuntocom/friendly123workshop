'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path');
const root=process.env.PRODUCT_DIR;assert(root);
const s=fs.readFileSync(path.join(root,'docs/plan-pagos-ui.js'),'utf8');
const cartera=fs.readFileSync(path.join(root,'docs/cartera.js'),'utf8');
function cut(a,b){const i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i);return s.slice(i,j);}
const base=cut('  global.ocEnviarAbono = async function','  /* A confirmed payment')+cut('  async function confirmarAsignacion','  function modalAbonar');
const anchor='dato.monto, dato.motivo || "Abono",';assert.equal(base.split(anchor).length,2);
const candidate=base.replace(anchor,'dato.monto, dato.motivo == null ? "Abono" : dato.motivo,');
for(const [mode,src] of [['base',base],['candidate',candidate]])for(const amount of [0.01,2,10,35,99.99])for(const motivo of ['','Abono','Pago parcial','á / café'])for(const committed of [false,true]){
 test(JSON.stringify({mode,amount,motivo,committed}),async()=>{
  const facts=[];
  // Real economic functions; storage and transport adapters deliberately simulated.
  const global={OCI18n:{locale:()=>'en'},AMG:{Hechos:{
   todos:async()=>facts.slice(),
   registrar:async(tipo,datos,opt)=>{const old=opt?.repetido?.(facts);if(old)return old;const f={id:'f'+(facts.length+1),tipo,datos:{...datos},ts:1000+facts.length*3000};facts.push(f);return f;},
   verificarCadenas:async()=>true
  }}};
  new Function('window',cartera)(global);
  const C=global.AMG.Cartera,charge=await C.registrarMovimiento('synthetic','cargo',amount,'Synthetic debt',{});
  const original={opId:'customer-payment:synthetic',monto:amount,motivo};
  if(committed)await C.registrarMovimiento('synthetic','abono',amount,motivo,{opId:original.opId});
  const allocation={opId:'customer-allocation:synthetic',paymentOpId:original.opId,abonoId:null,monto:amount,motivo,partes:[{cargoKey:'cargo:'+charge.id,monto:amount}]};
  let p=original,a={...allocation},post=0,apply=0;
  const run=new Function('global','API','_pagoAutorizarCobro','_pagoMismaSesion','claveAbono','claveAsignacion','leerReferenciaDurable','guardarReferenciaPagoDurable','_pagoLiberarReferencia','fetch',src+'\nreturn reanudarAsignacion;')(
   global,'/api',()=>{},()=>{},()=>'p',()=>'a',async(id,kind)=>kind==='payment'?p:a,
   async(key,d)=>{if(key==='p')p={...d};else a={...d};return {};},
   async(key)=>{if(key==='p')p=null;else a=null;},
   async(url,opt)=>{const b=JSON.parse(opt.body);if(url.endsWith('/abonar')){
    post++;const f=await C.registrarMovimiento('synthetic','abono',b.monto,b.motivo,{opId:b.opId});return {ok:true,json:async()=>({opId:b.opId,movimientoId:f.id})};
   }apply++;const f=await C.aplicarAbono('synthetic',b.abonoId,b.partes,[],b.opId);return {ok:true,json:async()=>({opId:b.opId,aplicacionId:f.id})};});
  if(mode==='base'&&motivo===''){
   await assert.rejects(run('synthetic',{...allocation},{}),/earlier payment needs confirmation/);
   assert.equal(post,0);assert.equal(apply,0);
   assert.equal(facts.filter(x=>x.tipo==='cartera_abono').length,Number(committed));
   assert.equal(a.paymentOpId,original.opId);assert.equal(p.motivo,'');
   return;
  }
  await run('synthetic',{...allocation},{});
  assert.equal(post,1);assert.equal(apply,1);
  assert.equal(facts.filter(x=>x.tipo==='cartera_abono').length,1);
  const projection=await C.saldoDeCliente('synthetic',[]);
  assert.equal(projection.saldo,0);
  assert.equal(projection.movimientos.find(x=>x.tipo==='cargo')?.estado,'pagado');
  assert.equal(p,null);assert.equal(a,null);
 });
}
