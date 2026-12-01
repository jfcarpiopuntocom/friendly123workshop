// Defense-in-depth candidate, isolated route test. Outer auth gates not executed.
const assert=require("node:assert/strict"),{execFileSync}=require("node:child_process");
const sha="f24c61076f4618142b2cf208b490521c44c40599",dir=process.argv[2];
function roleGuard(source){
  const anchor='      if (mCliAplicar && opts && opts.method === "POST") {';
  if(source.split(anchor).length!==2)throw Error("allocation route anchor changed");
  return source.replace(anchor,anchor+'\n        const rolAsignar = _rolLocal();\n        if (rolAsignar !== "dueno" && rolAsignar !== "admin" && rolAsignar !== "empleado") {\n          return J({ error: "This role is not authorized to record customer credit or payments." }, 403);\n        }');
}
async function verify(files,assert,log){
  const run=async (source,role)=>{
    const facts=[],movimientos=[],ventas=[],clientes=[{id:"fixture",nombre:"Synthetic"}];let seq=0;
    const window={AMG:{},OCAuth:{rolActual:()=>role,usuarioActual:()=>({nombre:"Synthetic"})}};
    window.AMG.Hechos={todos:async()=>facts.slice(),registrar:async(tipo,datos,opts)=>{const prior=opts?.repetido?.(facts);if(prior)return prior;const h={id:"h"+(++seq),tipo,datos,ts:seq*3000,reloj:{fixture:seq}};facts.push(h);return h},verificarCadenas:async()=>({ok:true})};
    new Function("window",files["docs/cartera.js"])(window);
    const C=window.AMG.Cartera;
    await C.registrarMovimiento("fixture","cargo",10,"synthetic debt",{opId:"debt-fixture"});
    const ab=await C.registrarMovimiento("fixture","abono",10,"synthetic payment",{opId:"customer-payment:fixture-001"});
    const debt=(await C.saldoDeCliente("fixture",ventas)).movimientos.find(x=>x.tipo==="cargo");
    const i=source.indexOf("      const mCliAplicar = path.match("),j=source.indexOf("      // POST /api/clientes/:id/despedir",i);assert(i>=0&&j>i);
    const routes=source.slice(i,j);
    const dispatch=new Function("window","clientes","ventas","movimientos","mov","J","_rolLocal","_vistaCarteraConVinculos","uuid","return async function(path,opts,body){"+routes+";throw Error('unexpected route');};")(window,clientes,ventas,movimientos,(tipo,detalle)=>movimientos.push({tipo,detalle}),(data,status=200)=>({status,ok:status<400,json:async()=>data}),()=>role,async(id,info)=>info,()=>"fixture-uuid");
    const response=await dispatch("/api/clientes/fixture/aplicar",{method:"POST"},{abonoId:ab.id,partes:[{cargoKey:debt.cargoKey,monto:10}],opId:"customer-allocation:fixture-001"});
    return {status:response.status,allocations:facts.filter(h=>h.tipo==="cartera_aplicacion").length,audit:movimientos.length};
  };
  const original=files["docs/mock-backend.js"],candidate=roleGuard(original);new Function(candidate);
  for(const role of ["dueno","admin","empleado","contador","artista","demo",""]){
    const red=await run(original,role),green=await run(candidate,role),allowed=["dueno","admin","empleado"].includes(role);
    assert.equal(red.status,200);assert.equal(green.status,allowed?200:403);assert.equal(green.allocations,allowed?1:0);assert.equal(green.audit,allowed?1:0);
    log({role:role||"(empty)",original:red,candidate:green});
  }
}
if(require.main===module){assert(dir,"local product checkout required");const paths=["docs/cartera.js","docs/mock-backend.js"];const files=Object.fromEntries(paths.map(p=>[p,execFileSync("git",["-C",dir,"show",sha+":"+p],{encoding:"utf8",maxBuffer:16*1024*1024})]));verify(files,assert,x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1});}
module.exports=roleGuard;
