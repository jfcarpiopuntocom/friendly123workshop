// Exact v946 UI, HTTP route handlers and customer ledger. Synthetic in-memory Hechos adapter; no real data or network.
const assert=require("node:assert/strict"),{execFileSync}=require("node:child_process");
const sha="f24c61076f4618142b2cf208b490521c44c40599",dir=process.argv[2];assert(dir,"local product checkout required");
const paths=["docs/plan-pagos-ui.js","docs/cartera.js","docs/mock-backend.js"];
const files=Object.fromEntries(paths.map(p=>[p,execFileSync("git",["-C",dir,"show",sha+":"+p],{encoding:"utf8",maxBuffer:16*1024*1024})]));
async function exercise(files,assert,log){
  const slice=(s,a,b)=>{let i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,"source anchors");return s.slice(i,j)};
  const ui=slice(files["docs/plan-pagos-ui.js"],"  global.ocEnviarAbono = async function","  function modalAbonar(clienteId, nombre)");
  const routes=slice(files["docs/mock-backend.js"],"      const mCliAplicar = path.match(","      // POST /api/clientes/:id/despedir");
  for(const stage of ["reject-before-commit","lost-payment-ack","reject-allocation","lost-allocation-ack","none"]){
    const facts=[],movimientos=[],emits=[],requests=[],durable=new Map(),ventas=[],clientes=[{id:"fixture",nombre:"Synthetic customer"}];
    let serial=0,fail=stage!=="none";
    const window={AMG:{},OCAuth:{rolActual:()=>"dueno",usuarioActual:()=>({nombre:"Fixture"})},OCSyncEmit:(...x)=>emits.push(x),OCI18n:{locale:()=>"en"}};
    window.AMG.Hechos={todos:async()=>facts.slice(),registrar:async(tipo,datos,opts)=>{const existing=opts?.repetido?.(facts);if(existing)return existing;const h={id:"h"+(++serial),tipo,datos:JSON.parse(JSON.stringify(datos)),ts:serial*3000,reloj:{fixture:serial}};facts.push(h);return h},verificarCadenas:async()=>({ok:true})};
    new Function("window",files["docs/cartera.js"])(window);
    const C=window.AMG.Cartera;
    for(const [i,monto] of [5,5,25].entries())await C.registrarMovimiento("fixture","cargo",monto,"debt-"+i,{opId:"debt-"+i});
    const before=await C.saldoDeCliente("fixture",ventas);assert.equal(before.saldo,-35);
    const parts=before.movimientos.filter(m=>m.tipo==="cargo"&&m.monto===5).map(m=>({cargoKey:m.cargoKey,monto:5}));
    assert.equal(new Set(parts.map(p=>p.cargoKey)).size,2);
    const dispatch=new Function("window","clientes","ventas","movimientos","mov","J","_rolLocal","_vistaCarteraConVinculos","uuid","return async function(path,opts,body){"+routes+";throw Error('unexpected route');};")(window,clientes,ventas,movimientos,(tipo,detalle)=>movimientos.push({tipo,detalle}),(data,status=200)=>({ok:status<400,status,json:async()=>data}),()=>"dueno",async(id,info)=>info,()=>"fixture-uuid");
    const fetch=async(url,opts)=>{
      const body=JSON.parse(opts.body);requests.push([url,body.opId]);
      const payment=url.endsWith("/abonar");
      if(fail&&((payment&&stage==="reject-before-commit")||(!payment&&stage==="reject-allocation"))){fail=false;return{ok:false,status:503,json:async()=>({error:"injected pre-commit rejection"})}}
      const response=await dispatch(url,opts,body);
      if(fail&&((payment&&stage==="lost-payment-ack")||(!payment&&stage==="lost-allocation-ack"))){assert(response.ok,"route must commit before ACK loss");fail=false;throw Error("injected ACK loss")}
      return response;
    };
    const context={tienda:"fixture",rol:"dueno"};
    const resume=new Function("global","API","fetch","claveAbono","leerReferenciaDurable","guardarReferenciaPagoDurable","_pagoMismaSesion","_pagoAutorizarCobro","_pagoLiberarReferencia",ui+";return reanudarAsignacion;")(window,"/api",fetch,id=>"payment:"+id,async(id,k,obs)=>{if(obs)obs.ctx=context;return durable.get(k)},async(key,p,confirmed,id,k)=>{durable.set(k,JSON.parse(JSON.stringify(p)));return context},()=>{},()=>{},async(key,id,k,op)=>{if(durable.get(k)?.opId===op)durable.delete(k)});
    const dato={paymentOpId:"customer-payment:fixture-001",opId:"customer-allocation:fixture-001",abonoId:null,partes:parts,monto:10,motivo:"Abono"};
    let firstError=null;try{await resume("fixture",dato)}catch(e){firstError=e.message}
    if(stage!=="none"){
      assert(firstError,"expected fault");const pending=durable.get("allocation");assert(pending,"intent lost");assert.equal(pending.paymentOpId,dato.paymentOpId);
      await resume("fixture",JSON.parse(JSON.stringify(pending)));
    }else assert.equal(firstError,null);
    const after=await C.saldoDeCliente("fixture",ventas);
    assert.equal(after.saldo,-25);assert.equal(after.conflictosAplicacion,0);assert.equal(after.conflictosIdentidadExperimental,0);
    assert.equal(facts.filter(f=>f.tipo==="cartera_abono").length,1);assert.equal(facts.filter(f=>f.tipo==="cartera_aplicacion").length,1);
    assert.equal(movimientos.filter(m=>m.tipo==="cartera-abono").length,1);assert.equal(emits.length,1);assert.equal(emits[0][1].amountCents,1000);
    assert.equal(movimientos.filter(m=>m.tipo==="cartera-aplicacion").length,1);assert.equal(durable.size,0);assert.equal(ventas.length,0);
    const selected=after.movimientos.filter(m=>parts.some(p=>p.cargoKey===m.cargoKey));assert.equal(selected.length,2);assert(selected.every(m=>m.pendiente===0&&m.estado==="pagado"));
    assert.equal(after.movimientos.find(m=>m.tipo==="cargo"&&m.monto===25).pendiente,25);
    assert.equal(after.movimientos.find(m=>m.tipo==="abono").sinAsignar,0);
    const ab=facts.find(f=>f.tipo==="cartera_abono");const conflict=await dispatch("/api/clientes/fixture/abonar",{method:"POST"},{monto:11,motivo:"Abono",opId:dato.paymentOpId});assert.equal(conflict.status,409);
    const invalid=await dispatch("/api/clientes/fixture/aplicar",{method:"POST"},{abonoId:ab.id,partes:[{cargoId:"wrong-contract",monto:1}],opId:"customer-allocation:invalid"});assert.equal(invalid.status,400);
    assert.equal(facts.length,5);
    log({stage,firstError,saldo:after.saldo,payments:1,allocations:1,cashAudit:1,syncEmits:1,requests:requests.length,invalidContract:invalid.status,conflict:conflict.status});
  }
}
exercise(files,assert,x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1});
