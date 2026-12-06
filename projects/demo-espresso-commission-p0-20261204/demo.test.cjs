'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test'),{execFileSync}=require('node:child_process'),{createRequire}=require('node:module');
const root=path.resolve(process.env.PRODUCT_DIR);
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),'9d8851f5d4f283af03d5c6e6e5bf79331badeafb');
const file=path.join(root,'docs/mock-backend.js'),raw=execFileSync('git',['show','HEAD:docs/mock-backend.js'],{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024});
function once(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,b);}
let candidate=once(raw,'if (!u || !u.tipo || u.tipo === "propio" || v.modoComision === "counter") return;',
'if (!u || !u.tipo) return;\n        if (u.tipo === "propio" || v.modoComision === "counter") { v.noCommission = true; return; }');
const helper=`  // Only exact generated zero-commission demo sales, in an unactivated demo.
  // This index is captured before any saved state loads; never use current deals.
  const _demoZeroSeed = new Map(ventas.filter(v => v.noCommission === true && !v.split).map(v =>
    [v.id, [v.productoId, v.ubicacionId, v.cantidad, v.precioUnit, v.clienteId || null, v.modoComision || null]]));
  function _demoZeroForReport(v) {
    if (!_esAparatoDemo() || v.split || v.noCommission === true || v.devuelta || v.anulada || v.borrado ||
        v.promotoraId || v.asistenteId || v.direccionComision === "asociadoPaga") return false;
    const expected = _demoZeroSeed.get(v.id);
    return !!expected && JSON.stringify(expected) === JSON.stringify([v.productoId, v.ubicacionId, v.cantidad, v.precioUnit, v.clienteId || null, v.modoComision || null]);
  }
`;
candidate=once(candidate,'  const gastosMensuales =',helper+'  const gastosMensuales =');
candidate=once(candidate,'const _prRt = _rt && _rt.payeeId ? _perPorId.get(_rt.payeeId) : null;','const _prRt = _rt && _rt.payeeId ? _perPorId.get(_rt.payeeId) : null;\n        if (!_rt && String(v.id).startsWith("vs-") && _demoZeroForReport(v)) v = Object.assign({}, v, {noCommission:true});');
if(process.argv[2]==='--apply'){fs.writeFileSync(file,candidate);process.exit(0);}
const {chromium,webkit}=createRequire(path.join(root,'package.json'))('playwright');
const {pathToFileURL}=require('node:url');
for(const [engineName,engine] of Object.entries({chromium,webkit}))test(engineName+' real app: fresh demo, existing demo, same mobile/desktop projection',{timeout:120000},async()=>{
 const browser=await engine.launch();
 try{
  const states=[];
  for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
   const page=await browser.newPage({viewport});
   await page.route(/^https?:/,r=>r.abort());
   await page.goto(pathToFileURL(path.join(root,'docs/index.html')).href,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.OCCommissionHistory&&window.OCAuth&&typeof resumenComisionesGlobalHtml==='function');
   const data=await page.evaluate(async()=>{
    OCAuth.rolActual=()=> 'dueno';
    const rows=await (await fetch('/api/ventas/todas')).json();
    const espressos=rows.filter(x=>x.sku==='BAR-ESP-022');
    const H=OCCommissionHistory;
    const ui=[];
    window._ocComOmitirFiltros=true;
    window._ocComFiltros={};window._ocComDesde="";window._ocComHasta="";
    for(const lang of ['en','es']){
     document.documentElement.lang=lang;window._ocComHistoryGroup='total';
     const mount=document.createElement('div');mount.innerHTML=resumenComisionesGlobalHtml(rows);
     const summary=mount.querySelector('details[data-comm-history-group] > summary');
     ui.push({lang,summary:summary?.textContent||'',espressoRaw:[...mount.querySelectorAll('[data-comm-raw-row]')].filter(n=>n.textContent.includes('BAR-ESP-022')).length,review:!!mount.querySelector('[data-comm-history-review]')});
    }
    return {espresso:espressos.map(x=>({id:x.id,zero:x.noCommission,commission:x.comisionAsociado})),totals:H.project({sales:rows,group:'total'}).totals,espressoReviews:H.project({sales:rows}).reviews.filter(x=>x.product==='Espresso'),ui};
   });
   assert.ok(data.espresso.length>0);
   if(process.env.EXPECT_BASE==='1'){assert.ok(data.espressoReviews.length>0);assert.ok(data.espresso.every(x=>!x.zero&&x.commission===null));}
   else {assert.equal(data.espressoReviews.length,0);assert.ok(data.espresso.every(x=>x.zero&&x.commission===0));}
   for(const result of data.ui){
    assert.ok(result.summary.length>0);
    if(process.env.EXPECT_BASE==='1'){assert.match(result.summary,/Needs review|Por verificar/);assert.ok(result.espressoRaw>0);assert.equal(result.review,true);}
    else {assert.doesNotMatch(result.summary,/Needs review|Por verificar/);assert.equal(result.espressoRaw,0);assert.equal(result.review,false);}
   }
   if(process.env.EXPECT_BASE!=='1')assert.equal(data.totals.unknownCommission,0);
   console.log(engineName,viewport.width,JSON.stringify({totals:data.totals,espresso:data.espresso.length,ui:data.ui}));
   states.push(data);await page.close();
  }
  assert.deepEqual(states[0],states[1]);
 }finally{await browser.close();}
});
test('exact seed helper: existing demo only, immutable and strict fingerprint',()=>{
 const i=candidate.indexOf('  const _demoZeroSeed ='),j=candidate.indexOf('  const gastosMensuales =',i);
 const seed={id:'vs-p22-0-0',productoId:'p22',ubicacionId:'bar',cantidad:1,precioUnit:2.5,clienteId:null,noCommission:true,split:null};
 let demo=true;const f=new Function('ventas','_esAparatoDemo',candidate.slice(i,j)+'\nreturn _demoZeroForReport;')([seed],()=>demo);
 const legacy={...seed,noCommission:false};const before=JSON.stringify(legacy);
 assert.equal(f(legacy),true);assert.equal(JSON.stringify(legacy),before);
 for(const ch of [{precioUnit:3},{cantidad:2},{productoId:'p23'},{ubicacionId:'other'},{id:'vs-not-seed'},{promotoraId:'a'},{split:{montoComisionSocio:1}},{devuelta:true},{direccionComision:'asociadoPaga'}])assert.equal(f({...legacy,...ch}),false);
 demo=false;assert.equal(f(legacy),false);
});
