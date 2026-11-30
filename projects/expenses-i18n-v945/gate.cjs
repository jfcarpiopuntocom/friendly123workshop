'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const spec=require('./ops.json');
const root=process.argv[2];if(!root)throw Error('Usage: node gate.cjs /path/to/clean-product-checkout [--apply]');
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
assert.equal(git('rev-parse','HEAD'),spec.base,'exact product SHA');
const original={};for(const [p,sha] of Object.entries(spec.blobs)){assert.equal(git('hash-object',p),sha,p+' blob');original[p]=fs.readFileSync(path.join(root,p),'utf8')}
const modified={...original};for(const o of spec.ops){assert.equal(modified[o.path].split(o.old).length,2,o.path+' unique anchor');modified[o.path]=modified[o.path].replace(o.old,o.next)}
for(const p of Object.keys(modified).filter(p=>p.endsWith('.js')))new Function(modified[p]);
async function runExpenseGate(files,spec,assert){
 const html=files["docs/index.html"],i18n=files["docs/i18n.js"],src=files["src/app/app-inline-01.js"];
 const elements=new Map();function el(id){if(!elements.has(id))elements.set(id,{id,value:"",textContent:"",innerHTML:"",dataset:{},style:{},querySelectorAll(){return []},addEventListener(){},focus(){this.focused=true},contains(){return false}});return elements.get(id)}
 const doc={documentElement:{},activeElement:null,querySelectorAll(sel){return sel==="[data-i18n]"?[...elements.values()].filter(e=>e.dataset.i18n).map(e=>Object.assign(e,{getAttribute(k){return k==="data-i18n"?this.dataset.i18n:null}})):[]},querySelector(){return null},addEventListener(){},getElementById:el};
 const storage=new Map([["f123_lang","es"],["f123_timezone","America/Guayaquil"]]);const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))};
 const events=[];const win={dispatchEvent(e){events.push(e.type)}};
 new Function("window","document","localStorage","navigator","CustomEvent",i18n)(win,doc,localStorage,{language:"es"},function(type){this.type=type});
 const t=win.t,tf=win.tf,lang=win.OCI18n;
 const now=new Date().toISOString(),day=x=>String(x??"").slice(0,10);
 let data=[{id:"fixture",concepto:"Customer-entered description",monto:12.5,categoria:"rent",factura:"INV-73",fecha:now,metodoPago:"cash"}],readFail=false,role="dueno",writes=0,alerts=[],confirms=[];
 win.OCAuth={rolActual:()=>role,usuarioActual:()=>({id:"test"})};
 win.OCSalesAudit={dayOf:v=>day(v.fecha)};win.AMG={Hechos:{todos:async()=>[]}};
 win.OCBusinessReadModel={day,number:x=>Number(x),sum:a=>a.reduce((s,v)=>s+v,0),monthly:()=>({expensesCents:1250,netCents:3500,marginLessExpensesCents:2250}),businessResult:()=>({houseAfterExpensesCents:2250,commissionPayableCents:0,commissionReceivableCents:0})};
 const fetch=async(url,opts)=>{if(opts?.method&&opts.method!=="GET"){writes++;return {ok:true,json:async()=>({})}}if(url.endsWith("/reporting/corte"))return {ok:false};if(url.includes("/ventas/todas"))return {ok:true,json:async()=>[]};if(url.endsWith("/gastos"))return {ok:!readFail,json:async()=>({gastos:data})};throw Error("Unexpected "+url)};
 const a=src.indexOf("let _gastoCatFiltro ="),b=src.indexOf("/* Edición inline de servings",a),c=src.indexOf("async function editarGasto(id)"),e=src.indexOf("// Matriz RFM de comisionistas",c);assert(a>=0&&b>a&&c>b&&e>c,"function boundaries");
 const code=src.slice(a,b)+"\n"+src.slice(c,e)+"\nreturn {cargarGastos,registrarGasto,editarGasto,anularGasto,setFilter:v=>{_gastoCatFiltro=v},getFilter:()=>_gastoCatFiltro};";
 const esc=x=>String(x??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
 const api=new Function("window","document","localStorage","fetch","API","t","tf","fmtMoney","escHtml","argHtml","ocAlert","ocConfirm","clearTimeout","setTimeout","_gastosCache",code)(win,doc,localStorage,fetch,"/api",t,tf,x=>"$"+Number(x).toFixed(2),esc,x=>esc(JSON.stringify(x)),async x=>alerts.push(x),async x=>{confirms.push(x);return false},()=>{},()=>1,[]);
 const summary=el("gastosResumen"),list=el("listaGastos"),msg=el("gastoMsg");
 lang.setLang("es");await api.cargarGastos();assert(summary.innerHTML.includes("Gastos de este mes"),"Spanish expense summary");assert(!summary.innerHTML.includes("Expenses this month"),"no English monthly label");
 for(const [k,v] of Object.entries(spec.keys)){lang.setLang("en");assert(t("exp."+k)===v[0],"EN dictionary "+k);lang.setLang("es");assert(t("exp."+k)===v[1],"ES dictionary "+k)}
 const section=html.slice(html.indexOf('<section id="vista-gastos"'),html.indexOf('<!-- VISTA: AVANZADO -->'));
 for(const k of ["exp.tagline","exp.conceptPlaceholder","exp.category","exp.amount","exp.add"])assert(section.includes(k),"static binding "+k);

 for(const l of ["en","es","en","es"]){lang.setLang(l);await api.cargarGastos();assert(summary.innerHTML.includes(t("exp.month")),"month "+l);assert(summary.innerHTML.includes(t("exp.salesMonth")),"sales "+l);assert(summary.innerHTML.includes(t("exp.net")),"net "+l);assert(list.innerHTML.includes("Customer-entered description"),"user description");assert(list.innerHTML.includes("INV-73"),"invoice value");assert(list.innerHTML.includes(t("exp.invoice")),"invoice label "+l);assert(list.innerHTML.includes(t("exp.edit")),"edit label "+l);assert(list.innerHTML.includes("$12.50"),"amount unchanged");}
 api.setFilter("rent");await api.cargarGastos();assert(el("gastosPorCategoria").innerHTML.includes("Todas"),"filter translated");assert(api.getFilter()==="rent","filter preserved");api.setFilter("other");await api.cargarGastos();assert(list.innerHTML.includes("No hay gastos en Otros."),"filtered empty");api.setFilter("");
 await api.cargarGastos();await api.editarGasto("fixture");assert(el("gasto-fila-fixture").innerHTML.includes("Guardar")&&el("gasto-fila-fixture").innerHTML.includes("Cancelar"),"edit labels");
 await api.anularGasto("fixture");assert(confirms.at(-1)===t("exp.deleteConfirm"),"localized confirmation");
 el("gastoConcepto").value="";el("gastoMonto").value="9";await api.registrarGasto();assert(msg.textContent===t("exp.descriptionRequired"),"validation Spanish");lang.setLang("en");assert(msg.textContent===t("exp.descriptionRequired"),"validation follows language switch");assert(el("gastoMonto").value==="9","draft amount preserved");
 el("gastoConcepto").value="Draft";el("gastoMonto").value="0";await api.registrarGasto();assert(msg.textContent===t("exp.amountRequired"),"amount validation");
 role="clerk";lang.setLang("es");await api.cargarGastos();assert(!summary.innerHTML.includes(t("exp.salesMonth")),"clerk gating");assert(!list.innerHTML.includes(t("exp.edit")),"clerk edit gating");
 data=[];await api.cargarGastos();assert(list.innerHTML.includes(t("exp.empty")),"empty state");readFail=true;await api.cargarGastos();assert(summary.textContent===t("exp.unavailable"),"failure summary");assert(list.innerHTML.includes(t("exp.loadError")),"failure list");assert(writes===0,"no business writes during read/validation");
}
(async()=>{let n=0;const check=(v,m)=>{assert.ok(v,m);n++};await assert.rejects(()=>runExpenseGate(original,spec,check),/Spanish expense summary/);n=0;await runExpenseGate(modified,spec,check);console.log('RED baseline; GREEN '+n+' assertions; '+spec.ops.length+' exact anchors');if(process.argv.includes('--apply'))for(const [p,data] of Object.entries(modified))fs.writeFileSync(path.join(root,p),data)})().catch(e=>{console.error(e);process.exitCode=1});
