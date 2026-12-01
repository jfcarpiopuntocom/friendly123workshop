const assert=require("node:assert/strict"),{execFileSync}=require("node:child_process");
const sha="f24c61076f4618142b2cf208b490521c44c40599",dir=process.argv[2];assert(dir,"product fixture required");
const paths=["docs/index.html","docs/ui2.css","docs/i18n.js","src/app/app-inline-01.js","docs/core/commission-history.js","docs/plan-pagos-ui.js","src/dashboard/dashboard-main.js"];
const original=Object.fromEntries(paths.map(p=>[p,execFileSync("git",["-C",dir,"show",sha+":"+p],{encoding:"utf8",maxBuffer:16*1024*1024})]));
const next=Object.fromEntries(paths.map(f=>[f,require("fs").readFileSync(require("path").join(dir,f),"utf8")]));for(const p of paths.filter(p=>p.endsWith(".js")))new Function(next[p]);
function monthlyTests(original,next,assert){
  const core={exports:{}};new Function("window","module",next["docs/core/commission-history.js"])({},core);
  const c=core.exports;
  const fixture=[["z",0,{}],["p",5,{}],["n",null,{}],["offset",5,{}],["offset",-5,{}],["held",0,{direccionComision:"asociadoPaga"}],["split",0,{reparto:[{monto:5}]}],["review",0,{needsReview:true}],["unknownPending",0,{comisionPendiente:"invalid"}],["explicit",null,{noCommission:true}]].map(([id,commission,o],i)=>({id:"s"+i,productoId:id,productoNombre:id,ubicacionId:id,ubicacionNombre:id,comisionAsociado:commission,precioUnit:10,cantidad:1,comisionPct:0,mes:"2026-11",fechaLocal:"2026-11-30",liquidada:true,...o}));
  for(const group of ["producto","percha"])assert.deepEqual([...c.zeroOnlyCommissionGroups(fixture,group)],["z","explicit"]);
  const ledger=[{comisionSocio:0},{comisionSocio:0,payoutHistory:[{amount:10}]},{comisionSocio:0,payoutBalances:[{due:-3}]},{comisionSocio:0,needsReview:true},{comisionSocio:0,ajustes:[{amount:1}]}];
  assert.deepEqual(ledger.map(c.hasCommissionLedgerEvidence),[false,true,true,true,true]);
  const run=(source,zero)=>{
    const take=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)+a.length));
    const agg=take("function agruparVentasPorProducto(rows","function selectorVistaComisionesHtml");
    const render=take("function resumenComisionPorProductoHtml(prods","/* FICHA DE PRODUCTO (v454)");
    const fn=new Function("window","t","fmtMoney","escHtml","cuadreMesHtml","flechaComisionHtml",agg+render+";let _ocMesComisiones='2026-11',_ocComMonthDetail;const _ocMesEtiqueta=v=>v;return (sales,z)=>({html:resumenComisionPorProductoHtml(agruparVentasPorProducto(sales,true,'2026-11',true),null,z),detail:_ocComMonthDetail});")({OCI18n:{getLang:()=>"en"},tf:(k)=>k},s=>s,v=>"$"+Number(v).toFixed(2),v=>String(v??""),()=>"",()=>"<span>arrow</span>");
    const out=fn(fixture,zero);return {ids:[...out.html.matchAll(/data-product-id="([^"]+)"/g)].map(x=>x[1]),totals:out.detail.totals,products:out.detail.products.length};
  };
  const old=run(original["src/app/app-inline-01.js"]),candidate=run(next["src/app/app-inline-01.js"],c.zeroOnlyCommissionGroups(fixture,"producto"));
  assert(old.ids.includes("z"));assert(!candidate.ids.includes("z"));assert(!candidate.ids.includes("explicit"));
  for(const id of ["p","n","offset","held","split","review","unknownPending"])assert(candidate.ids.includes(id));
  assert.deepEqual(old.totals,candidate.totals);assert.equal(old.products,candidate.products);
  console.log("PASS monthly renderer and ledger evidence",JSON.stringify({old,candidate}));
}
monthlyTests(original,next,assert);
