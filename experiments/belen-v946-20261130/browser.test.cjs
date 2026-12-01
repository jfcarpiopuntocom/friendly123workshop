// Browser-level QA on exact immutable product sources; synthetic server only.
const assert=require("node:assert/strict"),{execFileSync}=require("node:child_process");
const {chromium,webkit}=require("playwright"), make=require("./candidate.cjs");
const dir=process.argv[2],sha="f24c61076f4618142b2cf208b490521c44c40599";
assert(dir,"product checkout path required");
const read=p=>execFileSync("git",["-C",dir,"show",sha+":"+p],{encoding:"utf8",maxBuffer:16*1024*1024});
const paths=["docs/index.html","docs/ui2.css","docs/i18n.js","src/app/app-inline-01.js","docs/core/commission-history.js","docs/plan-pagos-ui.js"];
const old=Object.fromEntries(paths.map(p=>[p,read(p)])),next=make(old),store=read("docs/pago-intento-idb.mjs");
assert.equal(execFileSync("git",["-C",dir,"rev-parse",sha+":docs/pago-intento-idb.mjs"],{encoding:"utf8"}).trim(),"3725a3e23b29c88839ab2cd8c72c3f1a0d28baa3");
async function fold(browser,width){
  const page=await browser.newPage({viewport:{width,height:800}});
  const h=next[paths[0]],start=h.indexOf('<details id="sold-products-fold"'),end=h.indexOf("</details>",start)+10;
  assert(start>=0&&end>start);
  const actual=h.slice(start,end).replace("</div>\n    </details>",'<button data-vender-tile="synthetic">Product</button></div>\n    </details>');
  const app=next[paths[3]];
  assert(app.includes("<details data-belen-fold data-comm-directory-fold"));
  assert(app.includes("<details data-belen-fold data-comm-ranking-fold"));
  await page.setContent('<html class="ui2"><style>'+next[paths[1]]+'</style>'+actual+'<details data-belen-fold data-comm-directory-fold open><summary><h3>Sales associates and consignors</h3></summary><div>Directory body</div></details><details data-belen-fold data-comm-ranking-fold open><summary><h3>Ranking</h3></summary><div>Ranking body</div></details></html>');
  for(const selector of ["#sold-products-fold","[data-comm-directory-fold]","[data-comm-ranking-fold]"]){
    const d=page.locator(selector),s=d.locator("summary"),body=d.locator(":scope > :nth-child(2)");
    const readMarker=()=>s.evaluate(el=>{const cs=getComputedStyle(el,"::before");return{transform:cs.transform,color:cs.borderRightColor,content:cs.content}});
    assert(await body.isVisible());
    const open=await readMarker();assert.equal(open.color,"rgb(0, 0, 0)");assert.notEqual(open.content,"none");
    await s.click();assert.equal(await d.evaluate(e=>e.open),false);assert.equal(await body.isVisible(),false);
    const closed=await readMarker();assert.notEqual(open.transform,closed.transform);
    await s.focus();await page.keyboard.press("Enter");assert.equal(await d.evaluate(e=>e.open),true);
    assert(await body.isVisible());
  }
  await page.close();console.log("PASS fold fixture",width);
}
function paymentSource(source){
  const a=source.indexOf("  function guardarReferenciaPago(clave,"),b=source.indexOf("  function modalAbonar(clienteId, nombre)");
  assert(a>=0&&b>a);
  const snippet=source.slice(a,b),anchor='var modulo = await import("./pago-intento-idb.mjs");';
  assert.equal(snippet.split(anchor).length,2);
  // Only redirect module loading to the exact native-IDB module already imported by the fixture.
  return snippet.replace(anchor,"var modulo = global.__qaStoreModule;");
}
async function pay(browser,source,stage){
  const context=await browser.newContext();
  await context.route("**/*",route=>{
    const u=route.request().url();
    if(u==="https://qa.invalid/")return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Isolated QA</title>"});
    if(u==="https://qa.invalid/pago-intento-idb.mjs")return route.fulfill({contentType:"application/javascript",body:store});
    return route.abort();
  });
  const page=await context.newPage();await page.goto("https://qa.invalid/");
  const result=await page.evaluate(async({snippet,stage})=>{
    const mod=await import("/pago-intento-idb.mjs");
    let active="A",role="dueno",calls=[],failure=true;
    const ledger=new Map(),allocations=new Map();
    localStorage.setItem("f123_owned",JSON.stringify({licenseCode:"A",instanceId:"fixture-device"}));
    const g={indexedDB,crypto,OCI18n:{locale:()=>"en"},OCAuth:{rolActual:()=>role},OCTienda:{licenciaActual:()=>active},__qaStoreModule:mod};
    const fetch=async(url,opts)=>{
      const p=JSON.parse(opts.body);calls.push([active,url,p.opId]);
      if(url.endsWith("/abonar")){
        const key=active+":"+p.opId;
        if(!ledger.has(key))ledger.set(key,{opId:p.opId,movimientoId:"receipt-"+active,monto:p.monto});
        if(stage==="paymentAck"&&failure){active="B";failure=false;}
        return{ok:true,json:async()=>ledger.get(key)};
      }
      const key=active+":"+p.opId;
      if(!allocations.has(key))allocations.set(key,{opId:p.opId,aplicacionId:"allocation-"+active});
      return{ok:true,json:async()=>allocations.get(key)};
    };
    const api=new Function("global","API","fetch",snippet+";return {resume:reanudarAsignacion,read:leerReferenciaDurable};")(g,"/api",fetch);
    const dato={paymentOpId:"customer-payment:fixture",opId:"customer-allocation:fixture",abonoId:null,partes:[{cargoKey:"cargo:first",monto:5},{cargoKey:"cargo:second",monto:5}],monto:10,motivo:"Abono"};
    let error=null;try{await api.resume("synthetic",dato)}catch(e){error=e.message;}
    const firstCalls=calls.slice();
    let bPayment=await api.read("synthetic","payment"),bAllocation=await api.read("synthetic","allocation");
    active="A";const pending=await api.read("synthetic","allocation");
    if(error&&pending)await api.resume("synthetic",pending);
    return{error,firstCalls,calls,bPayment,bAllocation,pending,remaining:await api.read("synthetic","allocation"),ledger:[...ledger.keys()],allocations:[...allocations.keys()]};
  },{snippet:paymentSource(source),stage});
  await context.close();return result;
}
(async()=>{
 for(const [name,engine] of [["chromium",chromium],["webkit",webkit]]){
   const browser=await engine.launch({headless:true});
   try{
     for(const width of [390,1280])await fold(browser,width);
     const red=await pay(browser,old[paths[5]],"paymentAck");
     assert(red.firstCalls.some(x=>x[0]==="B"&&x[1].endsWith("/aplicar")),"Original cross-session allocation not reproduced");
     const green=await pay(browser,next[paths[5]],"paymentAck");
     assert(green.error);assert(!green.firstCalls.some(x=>x[0]==="B"));assert.equal(green.bPayment,null);assert.equal(green.bAllocation,null);
     assert.equal(green.pending.paymentOpId,"customer-payment:fixture");assert.equal(green.remaining,null);
     assert.deepEqual(green.ledger,["A:customer-payment:fixture"]);assert.deepEqual(green.allocations,["A:customer-allocation:fixture"]);
     console.log("PASS native IDB recovery, mocked business HTTP",name);
   }finally{await browser.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
