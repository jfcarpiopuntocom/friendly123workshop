// Execute against the immutable product SHA. No external requests or live data.
const assert=require("node:assert/strict"), {execFileSync}=require("node:child_process");
const make=require("./candidate.cjs");
const sha="f24c61076f4618142b2cf208b490521c44c40599";
const dir=process.argv[2]; assert(dir,"product checkout path required");
const paths=["docs/index.html","docs/ui2.css","docs/i18n.js","src/app/app-inline-01.js","docs/core/commission-history.js","docs/plan-pagos-ui.js"];
const original=Object.fromEntries(paths.map(p=>[p,execFileSync("git",["-C",dir,"show",sha+":"+p],{encoding:"utf8",maxBuffer:16*1024*1024})]));
const patched=make(original);
for(const p of paths.filter(p=>p.endsWith(".js"))) new Function(patched[p]);
const pay="docs/plan-pagos-ui.js";
const extract=s=>s.slice(s.indexOf("  global.ocEnviarAbono = async function"),s.indexOf("  function modalAbonar(clienteId, nombre)"));
async function payment(src,stage){
  let active="A",sent=[],writes=[],deleted=[],stores={A:new Map(),B:new Map()},role="dueno";
  const global={OCI18n:{locale:()=>"en"},crypto:{randomUUID:()=>"never"}};
  const ctx=()=>({tienda:active,rol:role});
  const guard=c=>{if(c&&(c.tienda!==active||c.rol!==role))throw Error("session changed")};
  const store=async(key,d,confirmed,client,kind,obs)=>{if(obs?.ctx)guard(obs.ctx);writes.push([active,kind,d.abonoId||null]);stores[active].set(kind,JSON.parse(JSON.stringify(d)));return ctx()};
  const fetch=async(url,opts)=>{
    const p=JSON.parse(opts.body);sent.push([active,url,p.opId]);
    if(url.endsWith("/abonar")){
      if(stage==="paymentAck")active="B";if(stage==="role")role="admin";
      return {ok:true,json:async()=>({opId:p.opId,movimientoId:"receiptA"})};
    }
    if(stage==="allocationAck")active="B";
    return {ok:true,json:async()=>({opId:p.opId,aplicacionId:"alloc"})};
  };
  const resume=new Function("global","API","fetch","claveAbono","leerReferenciaDurable","guardarReferenciaPagoDurable","_pagoMismaSesion","_pagoAutorizarCobro","_pagoLiberarReferencia",extract(src)+";return reanudarAsignacion;")(global,"/api",fetch,c=>"payment:"+c,async(c,k,o)=>{if(stage==="read"&&k==="payment")active="B";if(o)o.ctx=ctx();return stores[active].get(k)},store,guard,()=>{},async(k,c,kind,op)=>{deleted.push([active,kind]);stores[active].delete(kind)});
  let error=null;
  try{await resume("fixture",{paymentOpId:"customer-payment:fixed",opId:"customer-allocation:fixed",abonoId:null,partes:[{cargoKey:"cargo:one",monto:10}],monto:10,motivo:"Abono"})}catch(e){error=e.message}
  return{sent,writes,deleted,error,stores};
}
function projection(source){const module={exports:{}};new Function("window","module",source)({},module);return module.exports}
function load(source,core,group,lang){
  const window={_ocComHistoryGroup:group,_ocComOmitirFiltros:true};
  const module={exports:{}};new Function("window","module",core)(window,module);
  const doc={documentElement:{lang},getElementById:()=>null};
  const src=source.slice(source.indexOf("function resumenComisionesGlobalHtml(sales){"),source.indexOf("function filtrarComisionesGlobal(valor){"));
  const f=new Function("window","document","fmtMoney","escHtml","flechaComisionHtml",src+";return resumenComisionesGlobalHtml;")(window,doc,v=>"$"+Number(v).toFixed(2),s=>String(s??""),()=>"<i>arrow</i>");
  return {f,window};
}
(async()=>{
  for(const stage of ["paymentAck","read","allocationAck","role","none"]){
    const red=await payment(original[pay],stage),green=await payment(patched[pay],stage);
    assert.equal(red.error,null,stage+" original control");
    if(stage==="none"){assert.equal(green.error,null);assert.equal(green.sent.length,2);assert.equal(green.deleted.length,2)}
    else {
      assert.equal(green.error,"session changed");assert(!green.sent.some(x=>x[0]==="B"));assert(!green.writes.some(x=>x[0]==="B"));assert.equal(green.deleted.length,0);
      assert(green.stores.A.has("allocation"));
      if(stage==="read")assert.equal(green.sent.length,0);
      if(stage==="allocationAck")assert.equal(green.stores.A.get("allocation").abonoId,"receiptA");
      if(stage==="paymentAck")assert.equal(green.sent.length,1);
      if(stage==="role")assert.equal(green.sent.length,1);
      if(stage!=="role")assert([...red.sent,...red.writes,...red.deleted].some(x=>x[0]==="B"));
    }
    console.log("PASS session diagnostic",stage);
  }
  const fixture=Array.from({length:150},(_,i)=>({id:"receipt"+i,productoId:"p"+i,productoNombre:"p"+i,ubicacionId:"r"+i,ubicacionNombre:"r"+i,clienteId:"c"+i,clienteNombre:"c"+i,fechaLocal:"2026-11-30",cantidad:1,precioUnit:200-i,comisionAsociado:i%2===0?0:5,liquidada:true}));
  for(const group of ["producto","percha","cliente"]){
    let a=load(original[paths[3]],original[paths[4]],group,"en"),b=load(patched[paths[3]],patched[paths[4]],group,"es");
    a.f(fixture);const html=b.f(fixture),state=b.window._ocComGroupState[group],next=state.renderSlice(state.view.groups.slice(state.mounted));
    assert.equal(a.window._ocComGroupsTotal,150);assert.equal(state.total,75);assert.equal(state.mounted,60);
    assert.equal((html.match(/data-comm-history-group/g)||[]).length,60);assert.equal((next.match(/data-comm-history-group/g)||[]).length,15);
    assert(state.view.groups.every(g=>Number(g.id.slice(1))%2===1));
    assert.deepEqual(a.window._ocComHistoryView.totals,b.window._ocComHistoryView.totals);
    console.log("PASS filter before pagination",group);
  }
  const special=[["zero",0,590],["paid",5,20],["unknown",null,10],["net",5,10],["net",-5,10],["held",0,10]].map(([id,c,p],i)=>({id:"sale-"+i,productoId:id,productoNombre:id,ubicacionId:id,ubicacionNombre:id,clienteId:id,clienteNombre:id,fechaLocal:"2026-11-30",cantidad:1,precioUnit:p,comisionAsociado:c,liquidada:true,...(id==="held"?{direccionComision:"asociadoPaga",netoCasa:10}:{})}));
  const core=projection(patched[paths[4]]),old=projection(original[paths[4]]);
  for(const group of ["producto","percha","cliente","total"]){
    const v=core.project({sales:special,group});assert.deepEqual(v,old.project({sales:special,group}));
    const visible=core.visibleCommissionGroups(v,special).map(g=>g.id);
    if(group==="total")assert.deepEqual(visible,["total"]);else {
      assert(!visible.includes("zero"));for(const id of ["paid","unknown","net","held"])assert(visible.includes(id),id);
      assert(!core.render({sales:special,group}).includes(">zero</strong>"));
      assert(old.render({sales:special,group}).includes(">zero</strong>"));
    }
    console.log("PASS app/dashboard shared projection",group);
  }
  assert(patched["docs/index.html"].includes('id="sold-products-fold" data-belen-fold open'));
  assert(patched["docs/i18n.js"].includes('"sold.productsFold": "Productos"'));
  console.log("PASS source syntax and candidate diagnostics; not a release test.");
})().catch(e=>{console.error(e);process.exitCode=1});
