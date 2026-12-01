// Supplemental candidate: keep a known notebook context on legacy storage. No production writes.
const assert=require("node:assert/strict"),{execFileSync}=require("node:child_process");
const make=require("./candidate.cjs"),sha="f24c61076f4618142b2cf208b490521c44c40599";
function fallbackFence(source){
  function edit(a,b){if(source.split(a).length!==2)throw Error("anchor changed: "+a.slice(0,80));source=source.replace(a,b);}
  edit('    if (!global.indexedDB || !global.crypto || !global.crypto.subtle) return null;\n    var activo = _pagoIdentidad();\n    if (!activo) return null; // historical/local-only installs retain their old path',
    '    var activo = _pagoIdentidad();\n    if (!activo) {\n      if (localStorage.getItem("f123_tienda_activa")) throw new Error("Payment intent conflict: active notebook identity unavailable.");\n      return null; // historical/local-only installs retain their old path\n    }\n    if (!global.indexedDB || !global.crypto || !global.crypto.subtle) {\n      if (activo.legacyAmbiguo) throw new Error("Payment intent conflict: durable storage required for a joined notebook.");\n      return {tienda:activo.identidad,rol:activo.rol,legacyAmbiguo:false,store:null};\n    }');
  edit('    _pagoMismaSesion(ctx);\n    var idb;', '    _pagoMismaSesion(ctx);\n    if (!ctx.store) { if(observacion)observacion.ctx=ctx; return legacy; }\n    var idb;');
  edit('      if (legacy && !_pagoCompatibles(legacy, dato))\n        throw new Error("Payment intent conflict: referencia local diferente.");\n      var existente', '      if (legacy && !_pagoCompatibles(legacy, dato))\n        throw new Error("Payment intent conflict: referencia local diferente.");\n      if (!ctx.store) {\n        if (legacy && legacy.abonoId && legacy.abonoId!==dato.abonoId) throw new Error("Payment intent conflict: confirmed receipt cannot be replaced.");\n        guardarReferenciaPago(clave,dato,cobroConfirmado); return ctx;\n      }\n      var existente');
  edit('        await ctx.store.removeIfOp({kind: tipo, clientId: clienteId, expectedOpId: opId});','        if (ctx.store) await ctx.store.removeIfOp({kind: tipo, clientId: clienteId, expectedOpId: opId});');
  // A direct payment must not finish its UI/cleanup under a different identity.
  edit('    if (!(opciones && opciones.conservarIntencion))\n      await _pagoLiberarReferencia','    _pagoMismaSesion(contextoPago);\n    if (!(opciones && opciones.conservarIntencion))\n      await _pagoLiberarReferencia');
  return source;
}
async function verify(original,previous,candidate,assert,log){
  const extract=s=>{const a=s.indexOf("  function guardarReferenciaPago(clave,"),b=s.indexOf("  function modalAbonar(clienteId, nombre)");assert(a>=0&&b>a);return s.slice(a,b);};
  const run=async(source,stage)=>{
    let active=stage==="joined"?"B":"A",role="dueno",calls=[],store=new Map(),error=null;
    if(stage!=="historical"&&stage!=="missingJoined")store.set("f123_owned",JSON.stringify({licenseCode:"A",instanceId:"fixture-device"}));
    if(stage==="missingJoined")store.set("f123_tienda_activa","fixture-joined");
    const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
    const global={OCI18n:{locale:()=>"en"},OCAuth:{rolActual:()=>role},OCTienda:{licenciaActual:()=>active},crypto:{randomUUID:()=>"fixture-0001"}};
    const fetch=async(url,opt)=>{const body=JSON.parse(opt.body);calls.push({active,url,opId:body.opId});
      if(url.endsWith("/abonar")){
        if(stage==="switchAck"||stage==="directSwitch")active="B";
        return{ok:true,json:async()=>({opId:body.opId,movimientoId:"receipt-A"})};
      }
      return{ok:true,json:async()=>({opId:body.opId,aplicacionId:"alloc-A"})};
    };
    const resume=new Function("global","API","fetch","localStorage",extract(source)+";return reanudarAsignacion;")(global,"/api",fetch,storage);
    const data={paymentOpId:"customer-payment:fixture-0001",opId:"customer-allocation:fixture-0001",abonoId:null,partes:[{cargoKey:"cargo:synthetic",monto:10}],monto:10,motivo:"Abono"};
    try{if(stage==="directSwitch")await global.ocEnviarAbono("fixture",10,"Abono");else await resume("fixture",data);}catch(e){error=e.message}
    return {calls,error,pending:[...store.entries()].filter(([k])=>k.includes("intent_v1"))};
  };
  for(const stage of ["same","switchAck","directSwitch","joined","missingJoined","historical"]){
    const red=await run(original,stage),prev=await run(previous,stage),green=await run(candidate,stage);
    if(stage==="same"||stage==="historical"){assert.equal(green.error,null);assert.equal(green.calls.length,2);assert.equal(green.pending.length,0);}
    else if(stage==="switchAck"||stage==="directSwitch"){assert(green.error);assert.equal(green.calls.length,1);assert.equal(green.calls[0].active,"A");assert(green.pending.length>0);assert.equal(prev.error,null);}
    else {assert(green.error);assert.equal(green.calls.length,0);assert.equal(green.pending.length,0);assert.equal(prev.error,null);}
    log({stage,original:{error:red.error,calls:red.calls.length},previous:{error:prev.error,calls:prev.calls.length},candidate:{error:green.error,calls:green.calls.length,pending:green.pending.length}});
  }
}
if(require.main===module){const dir=process.argv[2];assert(dir,"product checkout required");const paths=["docs/index.html","docs/ui2.css","docs/i18n.js","src/app/app-inline-01.js","docs/core/commission-history.js","docs/plan-pagos-ui.js"];const files=Object.fromEntries(paths.map(p=>[p,execFileSync("git",["-C",dir,"show",sha+":"+p],{encoding:"utf8",maxBuffer:16*1024*1024})]));const previous=make(files)["docs/plan-pagos-ui.js"],next=fallbackFence(previous);new Function(next);verify(files["docs/plan-pagos-ui.js"],previous,next,assert,x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1});}
module.exports=fallbackFence;
