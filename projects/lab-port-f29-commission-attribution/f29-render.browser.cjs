const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const source=path.join(process.argv[2],'docs/core/commission-history.js');
(async()=>{for(const [name,engine] of Object.entries({chromium,webkit})){
 const browser=await engine.launch({headless:true,timeout:14000});
 try{
  const page=await browser.newPage();
  await page.setContent('<main id="report"></main>');await page.addScriptTag({path:source});
  for(const lang of ['es','en']){
   const v=await page.evaluate(lang=>{
    const H=window.OCCommissionHistory;
    const base={id:'synthetic',fecha:'2026-11-01',cantidad:1,precioUnit:35,comisionAsociado:10,asociadoNombre:'A',asistenteNombre:'B',reparto:[{monto:7},{monto:3}]};
    const flipped={...base,reparto:base.reparto.slice().reverse()};
    const explicit={...base,reparto:[{rol:'vendedor',monto:7},{rol:'asistente',monto:3}]};
    const snapshot=(sales,filtros={})=>{const input={sales,filtros,group:'comisionista',associateDetails:true,lang};const host=document.getElementById('report');host.innerHTML=H.render(input);return {model:H.project(input).totals,cards:[...host.querySelectorAll('[data-comm-history-group]')].map(x=>[x.querySelector('strong').textContent,x.textContent]),alert:host.querySelector('[role="alert"]')?.textContent,amount:host.querySelector('.cm-grid > div > div').textContent};};
    return {a:snapshot([base,flipped]),b:snapshot([flipped,base]),filtered:snapshot([base,flipped],{comisionista:['A']}),explicit:snapshot([explicit,{...explicit,reparto:explicit.reparto.slice().reverse()}])};
   },lang);
   assert.deepEqual(v.a,v.b);
   assert.equal(v.a.model.commission,10);
   assert.match(v.a.amount,/^\$10[,.]00$/);
   assert.equal(v.a.cards.length,1);
   assert.match(v.a.alert,lang==='es'?/discrepan sobre el reparto/:/disagree on commission allocation/);
   assert.equal(v.filtered.model.unknownCommission,1);
   assert.equal(v.filtered.amount,lang==='es'?'Por verificar':'Needs review');
   assert.equal(v.explicit.alert,undefined);
   assert.deepEqual(v.explicit.cards.map(x=>x[0]).sort(),['A','B']);
   assert.match(v.explicit.cards.find(x=>x[0]==='A')[1],/\$7[,.]00/);
   assert.match(v.explicit.cards.find(x=>x[0]==='B')[1],/\$3[,.]00/);
  }
  console.log(name,'same total, ambiguous filtered allocation, and explicit roles verified in both languages');
 }finally{await browser.close();}
}})().catch(e=>{console.error(e);process.exitCode=1;});
