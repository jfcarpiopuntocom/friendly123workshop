'use strict';
const fs=require('node:fs'),path=require('node:path');
function inspectNavigation(src){
 const extract=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);if(i<0||j<=i)throw Error("boundary "+a);return src.slice(i,j)};
 const code=extract("function refrescarVistaActiva(){","// --- Logo header");
 const map={hoy:["cargarHoy"],inventario:["cargarInventario","cargarBCG"],etiquetas:["cargarEtiquetas"],avanzado:["cargarAvanzado"],comisiones:["cargarComisiones"],clientes:["cargarClientes"],gastos:["cargarGastos"],escanear:["poblarSelectClientes","poblarSelectEventos","cargarGridVender"],perchas:["VPerchas.cargar"]};
 const names=[...new Set(Object.values(map).flat().filter(n=>!n.includes(".")))],out=[];
 for(const [view,expected] of Object.entries(map)){let calls=[],resolution=[],pending=[];
  const stub=n=>()=>{calls.push(n);const p=Promise.resolve(n);pending.push(p);return p};
  const f=new Function("vistaActivaId","window","Promise","console",...names,code+"\nreturn refrescarVistaActiva;")(()=>view,{VPerchas:{cargar:stub("VPerchas.cargar")}}, {resolve:x=>{resolution.push(x);return Promise.resolve(x)}},{error:()=>{}},...names.map(stub));
  const ret=f();if(JSON.stringify(calls)!==JSON.stringify(expected))throw Error("dispatch mismatch "+view);
  out.push({view,loaders:calls,asyncOperations:pending.length,operationsJoinedByDispatcher:pending.filter(p=>resolution.includes(p)).length,returnsAwaitable:!!ret&&typeof ret.then==="function"});
 }
 const render=extract("async function cargarVista(id, fn) {","  function vistasActivas()");
 let renders=[];
 return (async()=>{for(const value of [undefined,true,false]){const node={classList:{contains:()=>true}};class Observer{observe(){}takeRecords(){return[{}]}disconnect(){}}
  const f=new Function("document","MutationObserver",render+";return cargarVista;")({getElementById:()=>node},Observer);
  renders.push({loaderReturn:value===undefined?"undefined":value,observedMutation:true,reportedSuccess:await f("vista-gastos",async()=>value)});
 }
 if(renders[0].reportedSuccess!==false||renders[1].reportedSuccess!==true||renders[2].reportedSuccess!==false)throw Error("render contract changed");return{dispatch:out,renderContract:renders};})();
}
(async()=>{if(!process.argv[2])throw Error('usage: node nav-dispatch-cost.cjs PRODUCT_CHECKOUT');console.log(JSON.stringify(await inspectNavigation(fs.readFileSync(path.join(process.argv[2],'src/app/app-inline-01.js'),'utf8')),null,2));})().catch(e=>{console.error(e);process.exitCode=1});
