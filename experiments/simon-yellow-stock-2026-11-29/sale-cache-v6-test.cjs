// Isolated cache source regression; mutations simulated, no browser or business write.
const before="  let cacheUltimaVenta = { n: -1, map: null };\n  function ultimaVentaMapa() {\n    if (cacheUltimaVenta.n !== ventas.length) {\n      const map = {};\n      for (const v of ventasActivas()) { if (!map[v.productoId] || v.fecha > map[v.productoId]) map[v.productoId] = v.fecha; }\n      cacheUltimaVenta = { n: ventas.length, map };\n    }\n    return cacheUltimaVenta.map;\n  }\n";
const after="  let cacheUltimaVenta = { n: -1, map: null };\n  function invalidarUltimaVentaMapa() { cacheUltimaVenta = { n: -1, map: null }; }\n  function ultimaVentaMapa() {\n    const licensed = _esNegocioConLicencia();\n    if (cacheUltimaVenta.n !== ventas.length || cacheUltimaVenta.rev !== _localRev || cacheUltimaVenta.licensed !== licensed) {\n      const map = Object.create(null);\n      for (const v of ventasActivas()) { if (!map[v.productoId] || v.fecha > map[v.productoId]) map[v.productoId] = v.fecha; }\n      cacheUltimaVenta = { n: ventas.length, rev: _localRev, licensed, map };\n    }\n    return cacheUltimaVenta.map;\n  }\n";
function runtime(code){
return new Function('let scans=0,licensed=false,_localRev=0; const ventas=[{productoId:"p",fecha:"2026-08-01"},{productoId:"p",fecha:"2026-11-28",demo:true}]; function _esNegocioConLicencia(){return licensed;} function ventasActivas(){scans++;return ventas.filter(v=>!v.anulada&&!(licensed&&v.demo));}\n'+code+'\nreturn { map:ultimaVentaMapa, invalidate:typeof invalidarUltimaVentaMapa==="function"?invalidarUltimaVentaMapa:()=>{}, list:ventas, scans:()=>scans, setLicensed:v=>licensed=v, bump:()=>_localRev++ };')();}
const scenarios=[
["void",r=>{r.list[1].anulada=true;r.invalidate();},"2026-08-01"],
["cancel",r=>{r.list[1].anulada=true;r.invalidate();},"2026-08-01"],
["remote revision",r=>{r.invalidate();Object.assign(r.list[1],{fecha:"2026-07-01"});},"2026-08-01"],
["remote product reassignment",r=>{r.invalidate();Object.assign(r.list[1],{productoId:"q"});},"2026-08-01"],
["license visibility",r=>r.setLicensed(true),"2026-08-01"],
["confirmed revision",r=>{r.list[1].fecha="2026-07-01";r.bump();},"2026-08-01"],
["new sale",r=>r.list.push({productoId:"p",fecha:"2026-11-29"}),"2026-11-29"],
["unchanged",r=>{},"2026-11-28"]
];
function run(code){const failures=[];let checks=0;for(const [name,mutate,expected] of scenarios){const r=runtime(code);if(r.map().p!=="2026-11-28")throw Error("fixture");mutate(r);checks++;if(r.map().p!==expected)failures.push(name);const n=r.scans();for(let i=0;i<1000;i++)r.map();checks++;if(r.scans()!==n)failures.push(name+" repeated scan");}
for(const name of ["void rollback","cancel rollback"]){const r=runtime(code);r.map();r.list[1].anulada=true;r.invalidate();checks++;if(r.map().p!=="2026-08-01")failures.push(name+" tentative");r.list[1].anulada=false;r.invalidate();checks++;if(r.map().p!=="2026-11-28")failures.push(name+" restored");}
return {checks,failures};}
const result={before:run(before),after:run(after)};if(result.before.failures.length===0||result.after.failures.length)throw Error(JSON.stringify(result));
console.log(JSON.stringify(result));
