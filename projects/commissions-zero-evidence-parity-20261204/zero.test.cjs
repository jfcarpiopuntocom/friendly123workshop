'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const {execFileSync}=require('node:child_process'),{createRequire}=require('node:module');
const root=path.resolve(process.env.PRODUCT_DIR);
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),'3f4fded6821d013560d8a178318ab253fe3c6256');
const file=path.join(root,'docs/core/commission-history.js'),raw=fs.readFileSync(file,'utf8');
function once(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,b);}
function recordedZero(v){
  // Only recorded evidence, never current product/rack settings or counter label.
  if(!v.id||v.noCommission===true||v.comisionAsociado!=null||
    v.split&&v.split.montoComisionSocio!=null||
    v.direccionComision!=="casaPaga"||v.direccionProducto==="asociadoPaga"||
    v.devuelta||v.liquidada||v.comisionPagada||v.comisionAjusteRetroIncluido||v.ajusteId||
    v.needsReview||v.moneyReview&&v.moneyReview.length||
    v._obligations&&v._obligations.length||
    v.reparto!=null&&(!Array.isArray(v.reparto)||v.reparto.length)||
    v.split&&v.split.reparto!=null&&(!Array.isArray(v.split.reparto)||v.split.reparto.length)||
    v.comisionPendiente!=null&&v.comisionPendiente!==0||
    v.comisionRetenida!=null&&v.comisionRetenida!==0||
    v.comisionPct!==0||v.split&&v.split.comisionPct!=null&&v.split.comisionPct!==0||
    typeof v.cantidad!=="number"||!Number.isFinite(v.cantidad)||v.cantidad<=0||
    typeof v.precioUnit!=="number"||!Number.isFinite(v.precioUnit)||v.precioUnit<0||
    typeof v.netoCasa!=="number"||!Number.isFinite(v.netoCasa)||
    v.split&&v.split.montoNetoDueno!=null&&v.split.montoNetoDueno!==v.netoCasa)return false;
  var gross=cents(v.cantidad*v.precioUnit),house=cents(v.netoCasa);
  return gross!==null&&gross>0&&house===gross;
}
let candidate=once(raw,'  function economicSignature(v,zone){',recordedZero.toString()+'\n  function economicSignature(v,zone){');
candidate=once(candidate,'!!v.noCommission,!!v.anulada','!!v.noCommission,recordedZero(v),!!v.anulada');
candidate=once(candidate,'var commission=cents(commissionRaw);','if(commissionRaw===null&&recordedZero(v))commissionRaw=0;\n      var commission=cents(commissionRaw);');
candidate=once(candidate,'if(amount===null&&v.noCommission===true)amount=0;','if(amount===null&&(v.noCommission===true||recordedZero(v)))amount=0;');
function load(s){const m={exports:{}};new Function('module','window',s)(m,{});return m.exports;}
const B=load(raw),C=load(candidate);
const espresso={id:'synthetic-espresso',fechaLocal:'2026-11-18',productoId:'espresso',productoNombre:'Espresso',sku:'BAR-ESP-022',ubicacionId:'bar',ubicacionNombre:'Bar & Café',cantidad:1,precioUnit:2.5,comisionPct:0,netoCasa:2.5,reparto:[],direccionComision:'casaPaga'};
const positive={...espresso,id:'synthetic-positive',productoId:'other',productoNombre:'Other',precioUnit:10,comisionPct:25,netoCasa:7.5,comisionAsociado:2.5,reparto:[{promotoraId:'artist',monto:2.5}]};
const unknown={...espresso,id:'synthetic-unknown',productoId:'unknown',productoNombre:'Unknown receipt',comisionPct:null,netoCasa:null,modoComision:'counter'};
const uncertain=[{comisionPct:null},{comisionPct:false},{comisionPct:'0'},{netoCasa:null},{netoCasa:2.49},{comisionPendiente:1},{comisionRetenida:1},{direccionProducto:'asociadoPaga'},{direccionComision:'asociadoPaga'},{devuelta:true},{liquidada:true},{comisionPagada:true},{comisionAjusteRetroIncluido:true},{ajusteId:'adj'},{needsReview:true},{moneyReview:['conflict']},{_obligations:[{dueCents:50}]},{reparto:[{promotoraId:'a',monto:0}]},{precioUnit:null},{cantidad:0},{split:{comisionPct:20,montoNetoDueno:2.5}}];
test('RED GREEN: explicitly recorded zero/full house net; no historical reconstruction',()=>{
 assert.equal(B.project({sales:[espresso]}).totals.unknownCommission,1);
 const snapshot=JSON.stringify(espresso),v=C.project({sales:[espresso],group:'total'});
 assert.equal(v.totals.unknownCommission,0);assert.equal(v.totals.commission,0);assert.equal(v.totals.gross,2.5);assert.equal(v.reviews.length,0);
 assert.equal(JSON.stringify(espresso),snapshot);
 const p=C.project({sales:[espresso],group:'producto'});
 assert.equal(C.visibleCommissionGroups(p,[espresso]).length,0);
 assert.deepEqual([...C.zeroOnlyCommissionGroups([espresso],'producto')],['espresso']);
});
test('no evidence, current catalog and counter label never become zero; real exceptions stay review',()=>{
 for(const change of uncertain){
  const row={...espresso,...change};const result=C.project({sales:[row]});
  assert.equal(result.totals.unknownCommission,1,JSON.stringify(change));
 }
 assert.equal(C.project({sales:[unknown]}).totals.unknownCommission,1);
 assert.equal(C.project({sales:[{...unknown,pctAsociadoProducto:0,ubicacionTipo:'propio'}]}).totals.unknownCommission,1);
 assert.equal(C.project({sales:[positive]}).totals.commission,2.5);
 assert.equal(C.project({sales:[{...espresso,noCommission:true}]}).totals.unknownCommission,0);
});
test('duplicate order does not decide whether commission is known',()=>{
 const conflicting={...espresso,comisionPct:null};
 for(const sales of [[espresso,conflicting],[conflicting,espresso]]){
  const v=C.project({sales});assert.equal(v.totals.conflicts,1);assert.equal(v.totals.unknownCommission,1);
 }
 for(const sales of [[espresso,{...espresso}],[{...espresso},espresso]])assert.equal(C.project({sales}).totals.count,1);
});
const app=fs.readFileSync(path.join(root,'src/app/app-inline-01.js'),'utf8');
const i=app.indexOf('function resumenComisionesGlobalHtml('),j=app.indexOf('async function cargarComisiones(){',i);
assert(i>=0&&j>i);
const appBlock=app.slice(i,j);
const {chromium,webkit}=createRequire(path.join(root,'package.json'))('playwright');
for(const [name,engine] of Object.entries({chromium,webkit}))test(name+' same app/core at desktop and phone widths, ES/EN, groups and receipt details',{timeout:120000},async()=>{
 const browser=await engine.launch();
 try{
  for(const lang of ['en','es']){
   const states=[];
   for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
    const page=await browser.newPage({viewport});
    await page.addScriptTag({content:candidate});
    await page.addScriptTag({content:'function escHtml(v){return String(v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;");} function fmtMoney(v){return "$"+v.toFixed(2);} function flechaComisionHtml(){return "";}\n'+appBlock});
    const out=await page.evaluate(({lang,espresso,positive,unknown})=>{
      document.documentElement.lang=lang;window.OCAuth={rolActual:()=> 'dueno'};
      window._ocComHistoryGroup='total';const rows=[espresso,positive];
      document.body.innerHTML=resumenComisionesGlobalHtml(rows);
      const text=document.body.innerText;
      const counts=[...document.querySelectorAll('[data-comm-history-group]')].map(x=>x.querySelector('summary').innerText);
      const raw=[...document.querySelectorAll('[data-comm-raw-row]')].map(x=>x.textContent);
      const h=OCCommissionHistory.project({sales:rows,group:'total',lang});
      const dashboard=OCCommissionHistory.render({sales:rows,lang});
      window._ocComHistoryGroup='producto';document.body.innerHTML=resumenComisionesGlobalHtml(rows);
      const groups=[...document.querySelectorAll('[data-comm-history-group]')].map(x=>x.dataset.commGroup);
      window._ocComHistoryGroup='total';document.body.innerHTML=resumenComisionesGlobalHtml([...rows,unknown]);
      return {text,counts,raw,totals:h.totals,dashboard,groups,review:!!document.querySelector('[data-comm-history-review]'),unknown:document.body.innerText.includes(lang==='en'?'Needs review':'Por verificar')};
    },{lang,espresso,positive,unknown});
    assert.equal(out.totals.commission,2.5);assert.equal(out.totals.unknownCommission,0);
    assert.doesNotMatch(out.text,/Needs review|Por verificar/);assert.match(out.dashboard,/\$2[.,]50/);
    assert.deepEqual(out.groups,['other']);assert.equal(out.review,true);assert.equal(out.unknown,true);
    assert.equal(out.raw.length,1); // confirmed zero hidden from commission detail, retained in gross/count
    states.push(out);await page.close();
   }
   assert.deepEqual(states[0],states[1]);
  }
 }finally{await browser.close();}
});
