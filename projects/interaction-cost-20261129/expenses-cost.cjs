'use strict';
const fs=require('node:fs'),path=require('node:path');
function cut(s,a,b){let i=s.indexOf(a),j=s.indexOf(b,i+1);if(i<0||j<=i)throw Error("source boundary "+a);return s.slice(i,j)}
async function journey(sources,n,{indexed=true,role="dueno",fail=false}={}){
 const [app,ledger,model,audit]=sources, w={};new Function("globalThis","module",model)(w,undefined);new Function("globalThis","module",audit)(w,undefined);
 const ts=Date.now(),zone="UTC",now=new Date(ts).toISOString(),old=new Date(ts);old.setUTCDate(1);old.setUTCMonth(old.getUTCMonth()-1);
 const rows=Array.from({length:n},(_,i)=>({id:"sale-"+i,tipo:"venta",ts:ts-i,datos:{monto:100}}));
 rows.push({id:"a",tipo:"cartera_abono",ts,datos:{monto:10}},{id:"b",tipo:"cartera_abono",ts,datos:{payload:{monto:5}}},{id:"c",tipo:"cartera_abono",ts,datos:{monto:90,motivo:"[for:synthetic]"}},{id:"d",tipo:"cartera_abono",ts,datos:{monto:80,motivo:"[exp:synthetic]"}},{id:"e",tipo:"cartera_abono",ts:old.getTime(),datos:{monto:70}});
 const metrics={full:0,index:0,rows:0,requests:[],renders:0};const req=items=>{const r={result:items};Promise.resolve().then(()=>fail?(r.error=Error("fixture read failure"),r.onerror()):r.onsuccess());return r;};
 const store={indexNames:{contains:k=>indexed&&k==="tipo"},getAll(){metrics.full++;metrics.rows+=rows.length;return req(rows)},index(k){if(k!=="tipo")throw Error("unexpected index");return{getAll(t){metrics.index++;const m=rows.filter(x=>x.tipo===t);metrics.rows+=m.length;return req(m)}}}};
 const H=new Function("abrirDB","STORE",cut(ledger,"function todos(","function contar(")+";return todos;")(()=>Promise.resolve({transaction:(_,mode)=>{if(mode!=="readonly")throw Error("write transaction");return{objectStore:()=>store}}}),"hechos");
 const nodes={};for(const id of ["listaGastos","gastosResumen","gastoFecha","gastosPorCategoria"]){let html="";nodes[id]={value:"",textContent:"",querySelectorAll:()=>[],get innerHTML(){return html},set innerHTML(v){html=v;metrics.renders++}}}
 const sales=[{id:"cash",fecha:now,cantidad:2,precioUnit:10,info:{formaPago:"efectivo"}},{id:"debt",fecha:now,cantidad:1,precioUnit:50,info:{formaPago:"fiado"}},{id:"free",fecha:now,cantidad:1,precioUnit:40,info:{formaPago:"cortesia"}}],gastos=[{id:"expense",fecha:now,concepto:"Synthetic rent",categoria:"rent",monto:7}];
 Object.assign(w,{OCAuth:{rolActual:()=>role},AMG:{Hechos:{todos:H}},OCExpenseReceipt:{destinations(){metrics.destinations=true}}});
 const fetch=async url=>{metrics.requests.push(url);const data={"/api/reporting/corte":{schema:1,ventas:sales,gastos,ajustesComision:[]},"/api/gastos":{gastos},"/api/ventas/todas":sales,"/api/ubicaciones":[]}[url];if(data===undefined)throw Error("unexpected "+url);return{ok:true,json:async()=>data}};
 const f=new Function("window","document","localStorage","fetch","API","fmtMoney","escHtml","gastoCatLabel","fechaGastoVisible","argHtml","_gastoCatFiltro","_gastosCache",cut(app,"async function cargarGastos(){","async function registrarGasto(){")+";return cargarGastos;")(w,{getElementById:id=>nodes[id]||null},{getItem:k=>k==="f123_timezone"?zone:"en"},fetch,"/api",x=>"$"+Number(x).toFixed(2),String,String,String,JSON.stringify,"",null);
 const start=Date.now();const result=await f();const html=nodes.gastosResumen.innerHTML,match=html.match(/Money received this month \(paid sales \+ payments on account\)<\/div>\s*<div[^>]*>([^<]+)/);
 const out={n,indexed,role,fail,...metrics,money:match?match[1]:null,expenseVisible:nodes.listaGastos.innerHTML.includes("Synthetic rent"),returnedTrue:result===true,elapsedMs:Date.now()-start};
 if(!out.expenseVisible||((role==="dueno"||role==="admin"||role==="contador")&&out.money!==(fail?"—":"$35.00"))||["empleado","encargado"].includes(role)&&out.money!==null)throw Error("financial fixture mismatch "+JSON.stringify(out));return out;
}
const suites={source:["src/app/app-inline-01.js","docs/hechos.js","docs/core/business-read-model.js","docs/core/sales-audit.js"],runtime:["docs/app-inline-01.min.js","docs/hechos.min.js","docs/core/business-read-model.min.js","docs/core/sales-audit.js"]};
(async()=>{const roots=process.argv.slice(2);if(roots.length!==2)throw Error('usage: node expenses-cost.cjs BASELINE_CHECKOUT CANDIDATE_CHECKOUT');const out=[];
for(const [suite,paths] of Object.entries(suites))for(const [i,root] of roots.entries()){
 const s=paths.map(p=>fs.readFileSync(path.join(root,p),'utf8'));
 for(const n of [0,100,1000,10000,20000,50000]){
  const r=await journey(s,n);
  if(i===0?(r.full!==1||r.rows!==n+5):(r.full!==0||r.index!==1||r.rows!==5))throw Error('cost expectation '+JSON.stringify(r));
  out.push({suite,candidate:i===1,...r});
 }
 for(const c of [{indexed:false},{fail:true},{role:'empleado'},{role:'admin'},{role:'contador'}]){
  const r=await journey(s,100,c);
  if(c.indexed===false?(r.full!==1||r.index!==0||r.rows!==105):i===0?(r.full!==1||r.rows!==105):(r.full!==0||r.index!==1||r.rows!==5))throw Error('edge cost expectation '+JSON.stringify(r));
  out.push({suite,candidate:i===1,...r});
 }
}
console.log(JSON.stringify(out,null,2));})().catch(e=>{console.error(e);process.exitCode=1});
