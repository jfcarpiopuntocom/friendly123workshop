'use strict';
// Synthetic fixture, real source renderer and projector. No DOM/browser/IDB claims.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');
const stable=process.env.BASE_DIR,candidate=process.env.CANDIDATE_DIR;
assert(stable&&candidate,'provide BASE_DIR and CANDIDATE_DIR');
function load(root,group,lang){
 const core=require(path.join(root,'docs/core/commission-history.js'));
 const src=fs.readFileSync(path.join(root,'src/app/app-inline-01.js'),'utf8');
 const start=src.indexOf('function resumenComisionesGlobalHtml(sales){'),end=src.indexOf('function filtrarComisionesGlobal(valor){',start);
 assert(start>=0&&end>start);
 const ctx={window:{OCCommissionHistory:core,_ocComHistoryGroup:group,_ocComOmitirFiltros:true},document:{documentElement:{lang},getElementById:()=>null},fmtMoney:v=>'$'+Number(v).toFixed(2),escHtml:v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'),flechaComisionHtml:()=>'<i>arrow</i>'};
 vm.runInNewContext(src.slice(start,end)+';this.render=resumenComisionesGlobalHtml;',ctx);
 return {core,ctx,render:ctx.render};
}
const fixture=[
 {id:'seed',productoId:'seed',productoNombre:'Seed own product',cantidad:2,precioUnit:17,comisionAsociado:0},
 {id:'pos',productoId:'pos',productoNombre:'QA item with commission',cantidad:1,precioUnit:35,comisionAsociado:7},
 {id:'zero',productoId:'zero',productoNombre:'QA item zero commission',cantidad:1,precioUnit:35,comisionAsociado:0}
].map(x=>({...x,fechaLocal:'2026-12-01',ubicacionId:'rack',clienteId:'customer'}));
function tiles(html){return Array.from(html.matchAll(/class="tag-card ventana-estado"[^>]*>\s*<div class="rotulo">[^<]*<\/div><div class="cifra">([^<]*)<\/div>/g),m=>m[1]);}
test('Sol witness: actual renderer hides zero detail but keeps gross $104, commission $7, house $97, 3 sales',()=>{
 const a=load(stable,'total','en'),b=load(candidate,'total','en'),before=JSON.stringify(fixture);
 const red=a.render(fixture),green=b.render(fixture);
 assert.match(red,/QA item zero commission/);assert.match(green,/QA item with commission/);assert.doesNotMatch(green,/QA item zero commission/);
 assert.equal(fixture.reduce((n,x)=>n+x.cantidad*x.precioUnit,0),104);
 assert.deepEqual(tiles(green),['$7.00','$104.00','$97.00','3']);assert.deepEqual(tiles(red),tiles(green));
 assert.equal(JSON.stringify(fixture),before);
});
test('500 histories x 6 groupings x 2 languages: unchanged projection, protected unknown and pending rows, zero omission',()=>{
 const groups=['total','producto','percha','cliente','comisionista','mes'];
 const loaders=groups.flatMap(group=>['en','es'].map(lang=>({group,a:load(stable,group,lang),b:load(candidate,group,lang)})));
 for(let i=1;i<=500;i++){
  const sales=Array.from({length:6},(_,j)=>({id:'s'+j,fechaLocal:'2026-12-01',productoId:'p'+j,productoNombre:'Item '+j,ubicacionId:'r'+j,ubicacionNombre:'Rack '+j,clienteId:'c'+j,clienteNombre:'Customer '+j,promotoraId:'a'+j,asociadoNombre:'Associate '+j,cantidad:1+(i+j)%3,precioUnit:1+(i*j)%100,comisionAsociado:[0,1+(i%30),null,0,5,-5][j],...(j===3?{comisionPendiente:2}:{}),...((j===4||j===5)?{productoId:'mixed',productoNombre:'Mixed',ubicacionId:'mixed',ubicacionNombre:'Mixed rack',clienteId:'mixed',clienteNombre:'Mixed customer',promotoraId:'mixed',asociadoNombre:'Mixed associate'}:{})}));
  const before=JSON.stringify(sales);
  for(const {group,a,b} of loaders){
   const x=a.core.project({sales,group}),y=b.core.project({sales,group});assert.deepEqual(x,y);
   const rows=b.core.visibleCommissionRows(y,sales);assert(!rows.some(r=>r.id==='s0'));for(const id of ['s1','s2','s3','s4','s5'])assert(rows.some(r=>r.id===id),id);
   const html=b.render(sales);assert.deepEqual(tiles(html),tiles(a.render(sales)));
   const visible=b.core.visibleCommissionGroups(y,sales);assert(visible.some(g=>g.id==='mixed')||group==='total'||group==='mes');
  }
  assert.equal(JSON.stringify(sales),before);
 }
});
