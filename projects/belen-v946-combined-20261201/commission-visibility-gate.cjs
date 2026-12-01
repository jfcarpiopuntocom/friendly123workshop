'use strict';
// Workshop only. Base product f24c61076f4618142b2cf208b490521c44c40599, combined candidate 51c5f163a51b922bee154fa8e54564e5217afd38.
// Usage: node commission-visibility-gate.cjs CHECKOUT [--fix]
// First apply original candidate.patch to an isolated product checkout.
// Without --fix this is a read-only gate. With --fix it modifies ONLY the source
// commission-history.js; regenerate served assets/manifests and re-seal separately.
// No network, customer data, release, or production writes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function replaceOnce(s,old,next){if(s.split(old).length!==2)throw Error("anchor not unique: "+old);return s.replace(old,next)}
const old1="return g.unknownCommission>0||relevant.has(g.id)||!seenGroups.has(g.id);",new1="return g.unknownCommission>0||(view.group!==\"comisionista\"&&g.unknownGross>0)||g.id===\"__f123_cliente_por_verificar__\"||g.id===\"__f123_comisionista_por_verificar__\"||relevant.has(g.id)||!seenGroups.has(g.id);",old2="(body||'<p style=\"font-size:15px;\">'+(es?\"No hay ventas en las fechas elegidas.\":\"No sales in the selected dates.\")+'</p>')",new2="(body||'<p style=\"font-size:15px;\">'+(view.groups.length?(es?\"No hay grupos con comisiones para mostrar.\":\"No commission groups to display.\"):t.conflicts?(es?\"No hay grupos verificados para mostrar.\":\"No verified groups to display.\"):(es?\"No hay ventas en las fechas elegidas.\":\"No sales in the selected dates.\"))+'</p>')";
function fix(s){return replaceOnce(replaceOnce(s,old1,new1),old2,new2)}
function tests(api){
 const s={id:"v1",fechaLocal:"2026-11-30",productoId:"p",productoNombre:"Test product",ubicacionId:"rack",cantidad:1,precioUnit:10,comisionAsociado:0};
 const cases=[
 ["zero explicit remains hidden",()=>api.visibleCommissionGroups(api.project({sales:[s],group:"producto"}),[s]).length===0],
 ["zero is not no sales EN",()=>{let h=api.render({sales:[s],group:"producto"});return h.includes("No commission groups to display.")&&!h.includes("No sales in the selected dates.")}],
 ["zero is not no sales ES",()=>{let h=api.render({sales:[s],group:"producto",lang:"es"});return h.includes("No hay grupos con comisiones para mostrar.")&&!h.includes("No hay ventas en las fechas elegidas.")}],
 ["unknown gross preserved",()=>{let sales=[{...s,precioUnit:null}],v=api.project({sales,group:"producto"});return v.totals.unknownGross===1&&api.visibleCommissionGroups(v,sales).length===1}],
 ["client attribution conflict preserved",()=>{let sales=[{...s,clienteId:"a"},{...s,clienteId:"b"}],v=api.project({sales,group:"cliente"});return v.totals.customerConflicts===1&&api.visibleCommissionGroups(v,sales).some(g=>g.id==="__f123_cliente_por_verificar__")}],
 ["associate attribution conflict preserved",()=>{let sales=[{...s,asociadoNombre:"A",reparto:[{rol:"vendedor",monto:0}]},{...s,asociadoNombre:"B",reparto:[{rol:"vendedor",monto:0}]}],v=api.project({sales,group:"comisionista"});return v.totals.associateConflicts===1&&api.visibleCommissionGroups(v,sales).some(g=>g.id==="__f123_comisionista_por_verificar__")}],
 ["zero explicit split stays hidden",()=>{let sales=[{...s,reparto:[{rol:"vendedor",payeeId:"a",monto:0}]}],v=api.project({sales,group:"comisionista"});return api.visibleCommissionGroups(v,sales).length===0}],
 ["nonzero offset remains visible",()=>{let sales=[{...s,comisionAsociado:5},{...s,id:"v2",comisionAsociado:-5}],v=api.project({sales,group:"producto"});return v.totals.commission===0&&api.visibleCommissionGroups(v,sales).length===1}],
 ["actual empty remains empty",()=>api.render({sales:[],group:"producto"}).includes("No sales in the selected dates.")],
 ["conflicted receipt is not no sales",()=>{let h=api.render({sales:[s,{...s,precioUnit:11}],group:"producto"});return h.includes("No verified groups to display.")&&!h.includes("No sales in the selected dates.")}],
 ["total unchanged",()=>{let v=api.project({sales:[s],group:"total"});return v.totals.gross===10&&v.totals.count===1&&api.visibleCommissionGroups(v,[s]).length===1}],
 ["unknown commission remains visible",()=>{let sales=[{...s,comisionAsociado:null}],v=api.project({sales,group:"producto"});return v.totals.unknownCommission===1&&api.visibleCommissionGroups(v,sales).length===1}]
 ];
 return cases.map(([name,run])=>{try{return {name,pass:!!run()}}catch(e){return {name,pass:false,error:String(e)}}});
}
const dir=process.argv[2];assert.ok(dir,'CHECKOUT required');
const file=path.join(path.resolve(dir),'docs/core/commission-history.js');
if(process.argv.includes('--fix'))fs.writeFileSync(file,fix(fs.readFileSync(file,'utf8')));
const results=tests(require(file));for(const r of results)console.log((r.pass?'PASS ':'FAIL ')+r.name+(r.error?' '+r.error:''));
console.log(JSON.stringify({pass:results.filter(r=>r.pass).length,total:results.length}));
if(results.some(r=>!r.pass))process.exitCode=1;
