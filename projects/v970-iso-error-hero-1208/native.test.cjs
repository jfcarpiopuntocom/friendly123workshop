'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.PRODUCT_DIR),{chromium,webkit}=require(path.join(root,'node_modules/playwright'));
const js=fs.readFileSync(path.join(root,'src/app/app-inline-01.js'),'utf8');
const a=js.indexOf('async function cargarHoy(){'),anchor='hero.className = "hero-semaforo tag-card " + data.semaforoGeneral;',b=js.indexOf(anchor,a);
assert.ok(a>=0&&b>a);
const exact=js.slice(a,b+anchor.length)+'\n}';
const css=['01','02','03'].map(n=>fs.readFileSync(path.join(root,'docs/app-style-'+n+'.min.css'),'utf8')).join('\n');
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]])test(name+' served CSS: 503 neutral readable state and success transition',async()=>{
  const browser=await engine.launch({headless:true});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    await page.route('**/*',r=>r.abort());
    await page.setContent('<main><div id="heroSemaforo" class="hero-semaforo tag-card verde"><h2 id="heroTitulo">Success</h2><p id="heroSubtitulo">Old value</p></div>'+['resEntra','resSale','resGanancia','resInventario','resVentasCount','resTicketProm','listaAlertas','ocAvisosHoyTitulo','ocAvisosHoy','ocRestockHoy','estrellaHoy'].map(id=>'<div id="'+id+'">$999</div>').join('')+'</main>');
    await page.addStyleTag({content:css});
    await page.addScriptTag({content:'var API="",ubicacionActual="synthetic";function t(k){return k;} var fail=true;window.fetch=async()=>fail?{ok:false,status:503}:{ok:true,json:async()=>({semaforoGeneral:"verde"})};\n'+exact});
    const out=await page.evaluate(async()=>{
      await cargarHoy();
      const hero=document.getElementById('heroSemaforo'),h=document.getElementById('heroTitulo'),p=document.getElementById('heroSubtitulo');
      function lum(s){const rgb=s.match(/\d+(?:\.\d+)?/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];}
      const bg=getComputedStyle(hero).backgroundColor;
      function ratio(el){const fg=getComputedStyle(el).color;const x=lum(bg),y=lum(fg);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
      const report={cls:hero.className,title:h.textContent,subtitle:p.textContent,ratios:[ratio(h),ratio(p)],kpis:['resEntra','resSale','resGanancia','resInventario','resVentasCount','resTicketProm'].map(id=>document.getElementById(id).textContent)};
      fail=false;await cargarHoy();report.successClass=hero.className;return report;
    });
    assert.match(out.cls,/\bhoy-unavailable\b/);assert.equal(out.title,'hoy.err');assert.equal(out.subtitle,'hoy.err');assert.ok(out.ratios.every(r=>r>=4.5),JSON.stringify(out));assert.deepEqual(out.kpis,Array(6).fill('—'));assert.equal(out.successClass,'hero-semaforo tag-card verde');
  }finally{await browser.close();}
});
