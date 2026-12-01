'use strict';
// Workshop graft: monthly Dashboard Commissions render; no network or production writes.
// node dashboard-monthly-group-index.cjs PRODUCT_CHECKOUT [--fix]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const old="    var grupos = cmAgrupar(filas, cmVista);\n    grupos.forEach(function (g) {\n      var selected = filas.filter(function (v) { return (cmVista === \"producto\" ? v.productoId || v.productoNombre : v.ubicacionId || v.ubicacionNombre) === g.id; });\n      g.unknown = g.unknown || comisionesConImportePendiente(selected, true);\n      g.pend = cmSaldos(selected).reduce(function (n, r) { return n + Math.max(0, r.due); }, 0);\n      g.credit = cmSaldos(selected).reduce(function (n, r) { return n + Math.max(0, -r.due); }, 0);\n    });",next="    var grupos = cmAgrupar(filas, cmVista);\n    // Index only this render's rows. Preserve the previous strict-equality selection.\n    var byGroup = new Map();\n    filas.forEach(function (v) {\n      var key = cmVista === \"producto\" ? v.productoId || v.productoNombre : v.ubicacionId || v.ubicacionNombre;\n      if (key !== key) return; // NaN never matched the previous === predicate.\n      var selected = byGroup.get(key);\n      if (!selected) byGroup.set(key, selected = []);\n      selected.push(v);\n    });\n    grupos.forEach(function (g) {\n      var selected = byGroup.get(g.id) || [];\n      g.unknown = g.unknown || comisionesConImportePendiente(selected, true);\n      var balances = cmSaldos(selected);\n      g.pend = balances.reduce(function (n, r) { return n + Math.max(0, r.due); }, 0);\n      g.credit = balances.reduce(function (n, r) { return n + Math.max(0, -r.due); }, 0);\n    });";
function suite(src,model,old,next){
 const grab=(a,b)=>{const x=src.indexOf("  function "+a+"("),y=src.indexOf("  function "+b+"(",x+1);if(x<0||y<=x)throw Error(a);return src.slice(x,y)};
 const m={exports:{}};new Function("module",model)(m);
 const funcs=grab("cmSaldos","cmSaldosPeriodo")+grab("comisionesConImportePendiente","cmPendienteVenta")+grab("cmPendienteVenta","cmPendienteDe")+grab("cmAgrupar","cmRanking");
 function run(block,rows,view,datos){
  let measured=block.replace('return (cmVista === "producto"', 'metrics.keys++; return (cmVista === "producto"').replace('var key = cmVista === "producto"','metrics.keys++; var key = cmVista === "producto"');
  return new Function("filas","cmVista","datos","window",funcs+`\nvar metrics={keys:0,balances:0};var actual=cmSaldos;cmSaldos=function(x){metrics.balances++;return actual(x)};\n`+measured+"\nreturn {groups:grupos,metrics};")(rows,view,datos,{OCBusinessReadModel:m.exports});
 }
 let seed=946;const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n};
 const mk=(i,p,r)=>({id:"s"+i,productoId:p,productoNombre:"Product "+p,ubicacionId:r,ubicacionNombre:"Rack "+r,mes:"2026-12",cantidad:1+rand(3),precioUnit:[10,0,5,null][rand(4)],comisionPct:[0,5,null][rand(3)],comisionAsociado:[0,5,-5,null][rand(4)],comisionPendiente:[0,3,-2,null][rand(4)],comisionRetenida:rand(2),noCommission:!!rand(2),devuelta:rand(5)===0,promotoraId:"a"+rand(5),asociadoNombre:"Associate "+rand(5),_obligations:rand(2)?[{payeeId:"a"+rand(5),dueCents:[-500,0,300][rand(3)],paidCents:rand(50),heldCents:rand(50),projectionUnknown:rand(5)===0}]:[]});
 function equal(a,b){assert.deepStrictEqual(a,b)}
 let comparisons=0;
 for(let i=0;i<200;i++){
  let rows=Array.from({length:40},(_,j)=>mk(j,["p"+rand(7),0,1,"1",null][rand(5)],["r"+rand(5),2,"2",null][rand(4)]));
  if(i%5===0)rows.push({...mk(42,"adjust","r1"),ajusteId:"x",cantidad:-2});
  if(i%7===0)rows.push({...mk(43,"missing","r0"),productoId:null,productoNombre:undefined,ubicacionId:null,ubicacionNombre:undefined});
  if(i%11===0)rows.push({...mk(44,"nan","r0"),productoId:null,productoNombre:NaN});
  let orig=JSON.stringify(rows);const data=i%3===0?{}:{ajustesComision:[]};
  for(const view of ["producto","percha"]){let a=run(old,rows,view,data),b=run(next,rows,view,data);equal(a.groups,b.groups);if(a.metrics.keys!==rows.length*a.groups.length||a.metrics.balances!==2*a.groups.length||b.metrics.keys!==rows.length||b.metrics.balances!==b.groups.length)throw Error("work");comparisons++}
  if(JSON.stringify(rows)!==orig)throw Error("input mutated");
 }
 for(const view of ["producto","percha"]){let a=run(old,[],view,{}),b=run(next,[],view,{});equal(a.groups,b.groups);comparisons++}
 let rows=Array.from({length:3000},(_,j)=>mk(j,"p"+j%150,"r"+j%50));let out={comparisons,counts:[]};
 for(const view of ["producto","percha"]){const a=run(old,rows,view,{ajustesComision:[]}),b=run(next,rows,view,{ajustesComision:[]});equal(a.groups,b.groups);assert.equal(a.metrics.keys,rows.length*a.groups.length);assert.equal(b.metrics.keys,rows.length);assert.equal(a.metrics.balances,2*a.groups.length);assert.equal(b.metrics.balances,b.groups.length);out.counts.push({view,rows:rows.length,groups:a.groups.length,before:a.metrics,after:b.metrics});}
 return out;
}
const root=process.argv[2];assert.ok(root,'PRODUCT_CHECKOUT required');const file=path.join(root,'src/dashboard/dashboard-main.js');const model=fs.readFileSync(path.join(root,'docs/core/business-read-model.js'),'utf8');let src=fs.readFileSync(file,'utf8');
assert.equal(Number(src.split(old).length===2)+Number(src.split(next).length===2),1,'exact original or fixed block required');
const report=suite(src,model,old,next);console.log(JSON.stringify(report,null,2));
if(process.argv.includes('--fix')&&src.split(old).length===2){src=src.replace(old,next);fs.writeFileSync(file,src);}
if(src.split(next).length!==2){console.error('RED: monthly view still scans all rows per group and computes balances twice');process.exitCode=1;}else console.log('GREEN: exact block present and all comparison/work gates passed');
