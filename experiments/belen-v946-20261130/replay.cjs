// Test-only. Requires local checkout of product; no network, no production data.
// node experiments/belen-v946-20261130/replay.cjs /path/to/friendly-123
const assert = require("node:assert/strict");
const {execFileSync}=require("node:child_process");
const base="f24c61076f4618142b2cf208b490521c44c40599";
const dir=process.argv[2]; if(!dir) throw Error("Provide local product checkout containing "+base);
const get=path=>execFileSync("git",["-C",dir,"show",base+":"+path],{encoding:"utf8",maxBuffer:16*1024*1024});
const source=get("src/app/app-inline-01.js"),core=get("docs/core/commission-history.js"),payments=get("docs/plan-pagos-ui.js");
function extract(src,start,end){const a=src.indexOf(start),b=src.indexOf(end,a+start.length);assert(a>=0&&b>a);return src.slice(a,b);}
const render=extract(source,"function resumenComisionesGlobalHtml(sales){","function filtrarComisionesGlobal(valor){");
const marker="  window._ocComHistoryRowsPorGrupo=byGroup;";
const patch="  if(group!==\"total\") {\n    const commissionRelevant=new Set();\n    for(const row of view.rows) if(row.commission!==0) commissionRelevant.add(row.group);\n    view.groups=view.groups.filter(g=>{\n      const m=metaByGroup.get(g.id);\n      return g.unknownCommission>0 || commissionRelevant.has(g.id) || !byGroup.has(g.id)\n        || !!(m&&(m.pendCents!==0||m.casaEnAsociadoCents!==0||m.revisarDir));\n    });\n  }\n";
assert.equal(render.split(marker).length,2);
const fixture=[["zero",0,590],["paid",5,20],["unknown",null,10],["net",5,10],["net",-5,10],["held",0,10]].map(([id,c,p],i)=>({id:"sale-"+i,productoId:id,productoNombre:id,fechaLocal:"2026-11-30",cantidad:1,precioUnit:p,comisionAsociado:c,liquidada:true,...(id==="held"?{direccionComision:"asociadoPaga",netoCasa:10}:{})}));
function execute(src,group,lang){
  const window={_ocComHistoryGroup:group,_ocComOmitirFiltros:true},module={exports:{}};
  new Function("window","module",core)(window,module);
  const doc={documentElement:{lang},getElementById:()=>null};
  const f=new Function("window","document","fmtMoney","escHtml","flechaComisionHtml",src+"; return resumenComisionesGlobalHtml;")(window,doc,v=>"$"+Number(v).toFixed(2),s=>String(s??""),()=>"<i>arrow</i>");
  const html=f(fixture);
  return {ids:[...html.matchAll(/data-comm-group="([^"]+)"/g)].map(x=>x[1]),totals:window._ocComHistoryView.totals,rows:window._ocComHistoryView.rows.length,rawCount:(html.match(/data-comm-raw-row/g)||[]).length};
}
const before=execute(render,"producto","en"),candidate=render.replace(marker,patch+marker);
assert(before.ids.includes("zero"),"Reproduce original zero-commission card");
for(const lang of ["en","es"]){
  const after=execute(candidate,"producto",lang);
  assert(!after.ids.includes("zero"));for(const id of ["paid","unknown","net","held"])assert(after.ids.includes(id),id);
  assert.deepEqual(after.totals,before.totals);assert.equal(after.rows,before.rows);
  console.log("GREEN diagnostic",lang,JSON.stringify(after));
}
const raw=execute(candidate,"total","en");assert.equal(raw.rawCount,fixture.length);assert.deepEqual(raw.totals,before.totals);
const pay=extract(payments,"  global.ocEnviarAbono = async function","  function modalAbonar(clienteId, nombre)");
async function recover(mode){
  const durable=new Map(),ledger=new Map(),allocations=new Map();let attempts=[],fail=true;
  const global={OCI18n:{locale:()=>"en"},crypto:{randomUUID:()=>"should-not-use"}};
  const api=async(url,opt)=>{
    const p=JSON.parse(opt.body);attempts.push([url,p.opId]);
    if(url.endsWith("/abonar")){
      if(mode==="reject"&&fail){fail=false;return {ok:false,status:503,json:async()=>({error:"not committed"})}}
      if(!ledger.has(p.opId))ledger.set(p.opId,{opId:p.opId,movimientoId:"receipt-1",monto:p.monto});
      if(mode==="acklost"&&fail){fail=false;throw Error("lost ack")}
      return {ok:true,json:async()=>ledger.get(p.opId)};
    }
    if(mode==="allocation"&&fail){fail=false;return {ok:false,status:503,json:async()=>({error:"allocation failed"})}}
    if(!allocations.has(p.opId))allocations.set(p.opId,{opId:p.opId,aplicacionId:"allocation-1",partes:p.partes});
    return {ok:true,json:async()=>allocations.get(p.opId)};
  };
  const resume=new Function("global","API","fetch","claveAbono","leerReferenciaDurable","guardarReferenciaPagoDurable","_pagoMismaSesion","_pagoAutorizarCobro","_pagoLiberarReferencia",pay+";return reanudarAsignacion;")(global,"/api",api,id=>"payment:"+id,async(id,k)=>durable.get(k),async(key,p,confirmed,id,k)=>{durable.set(k,JSON.parse(JSON.stringify(p)));return{}},()=>{},()=>{},async(key,id,k,op)=>{if(durable.get(k)?.opId===op)durable.delete(k)});
  const dato={paymentOpId:"customer-payment:fixed",opId:"customer-allocation:fixed",abonoId:null,partes:[{cargoKey:"cargo:a",monto:5},{cargoKey:"cargo:b",monto:5}],monto:10,motivo:"Abono"};
  await assert.rejects(resume("test",dato));
  const pending=JSON.parse(JSON.stringify(durable.get("allocation")));
  assert.equal(pending.paymentOpId,dato.paymentOpId);assert.equal(pending.opId,dato.opId);
  await resume("test",pending);
  assert.equal(ledger.size,1);assert.equal(allocations.size,1);assert.equal(ledger.get(dato.paymentOpId).monto,10);
  assert.deepEqual(allocations.get(dato.opId).partes,dato.partes);assert.equal(durable.size,0);
  assert(attempts.every(([url,id])=>id===(url.endsWith("/abonar")?dato.paymentOpId:dato.opId)));
  assert.equal(attempts.filter(([url])=>url.endsWith("/abonar")).length,mode==="allocation"?1:2);
  console.log("PASS synthetic recovery",mode,JSON.stringify(attempts));
}
(async()=>{for(const mode of ["reject","acklost","allocation"])await recover(mode);console.log("PASS isolated diagnostic; no browser, native IDB, real backend or release certification.");})().catch(e=>{console.error(e);process.exitCode=1;});
