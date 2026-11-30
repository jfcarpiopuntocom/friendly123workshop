'use strict';
async function verify(files, baseline) {
 const eq=(a,b,label)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(label+': '+JSON.stringify([a,b]));};
 const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);if(i<0||j<=i)throw Error(a);return s.slice(i,j)};
 const model={},audit={};new Function('globalThis','module',files['docs/core/business-read-model.js'])(model,undefined);new Function('globalThis','module',files['docs/core/sales-audit.js'])(audit,undefined);
 const app=files['src/app/app-inline-01.js'];let evidence={};
 async function cash(src,caseName){
 const now=new Date(),date=now.toISOString(),sale={id:'s',fecha:date,precioUnit:10,cantidad:2,costoUnit:5,info:{formaPago:'efectivo'}},p={id:'p1',tipo:'cartera_abono',ts:now.getTime(),datos:{clienteId:'c',monto:10,opId:'one',motivo:'abono'}};
 let rows=[p],sales=[sale],fail=false,calls=[];
 if(caseName==='duplicate')rows.push({...p,id:'p2',datos:{payload:p.datos}});
 if(caseName==='distinct')rows.push({...p,id:'p2',datos:{...p.datos,opId:'two'}});
 if(caseName==='conflict')rows.push({...p,id:'p2',datos:{...p.datos,monto:11}});
 if(caseName==='restricted')rows.push({...p,id:'p2',datos:{...p.datos,opId:'two',motivo:'[for:synthetic]'}});
 if(caseName==='missing-sales')fail=true;
 if(caseName==='missing-payments')rows=null;
 if(caseName==='empty'){rows=[];sales=[];}
 const ui={innerHTML:''},g={...model,...audit,OCAuth:{rolActual:()=> 'dueno'},AMG:{Hechos:{todos:async t=>{calls.push(t);return rows}}}};
 const reply=(data,ok=true)=>({ok,json:async()=>data});
 const fetch=async url=>url.endsWith('/reporting/corte')?reply({schema:1,ventas:sales,gastos:[],ajustesComision:[]},!fail):url.endsWith('/gastos')?reply({gastos:[]}):reply(sales,!fail);
 const fn=new Function('window','document','localStorage','fetch','API','fmtMoney','escHtml','gastoCatLabel','fechaGastoVisible','argHtml','let _gastoCatFiltro="",_gastosCache;'+cut(src,'async function cargarGastos(){','async function registrarGasto(')+';return cargarGastos;')(g,{getElementById:id=>id==='gastosResumen'?ui:null},{getItem:k=>k==='f123_timezone'?'UTC':'en'},fetch,'/api',n=>'$'+n.toFixed(2),String,String,String,JSON.stringify);
 await fn();return {value:ui.innerHTML.match(/Money received this month \(paid sales \+ payments on account\)<\/div>\s*<div[^>]*>([^<]+)/)?.[1],calls};
 }
 for(const [name,expected] of Object.entries({'normal':'$30.00','duplicate':'$30.00','distinct':'$40.00','conflict':'—','restricted':'$30.00','missing-sales':'—','missing-payments':'—','empty':'$0.00'})){const b=await cash(baseline['src/app/app-inline-01.js'],name),g=await cash(app,name);eq(g.value,expected,name);if(!['missing-sales'].includes(name))eq(g.calls,['cartera_abono'],name+' index');evidence['cash-'+name]={red:b.value,green:g.value,expected};}
 const debt=s=>new Function(cut(s,'function _deudaDe(info)','async function _prepararPendientes(')+';return _deudaDe;')();
 for(const [name,value,expected] of [['absent',{},null],['null',{saldo:null},null],['empty',{saldo:''},null],['false',{saldo:false},null],['nan',{saldo:NaN},null],['provisional',{saldo:0,saldoProvisional:true},null],['zero',{saldo:0},false],['debt',{saldo:-10,integridad:{ok:false}},true]]){let a=debt(baseline['src/app/app-inline-01.js'])(value),b=debt(app)(value);eq(b,expected,name);evidence['debt-'+name]={red:a,green:b,expected};}
 async function balance(src,status,body){const el={innerHTML:'Debt $10.00'};const f=new Function('document','window','API','fetch','console',cut(src,'async function pintarSaldoCartera(', '/* Claude 2026-10-07 — LA DEUDA')+';return pintarSaldoCartera;')({getElementById:()=>el},{},'/api',async()=>({ok:status===200,status,json:async()=>body}),{error(){}});await f('c');return el.innerHTML;}
 for(const [status,body] of [[403,{error:'Denied'}],[500,{error:'Unavailable'}],[200,{saldo:null}],[200,{saldo:''}]]){const red=await balance(baseline['src/app/app-inline-01.js'],status,body),green=await balance(app,status,body);if(!green.includes('Could not check the balance'))throw Error('H09 '+status);evidence['balance-'+status+'-'+JSON.stringify(body)]={red,green};}
 function bcg(src,products,sales,now){let reads=0;const fn=cut(src,'function matrizBCG(uid)','  // Espejo de calcularEstado()');const date=class extends Date{static now(){return now;}};const f=new Function('filtrar','ventasActivas','Date',fn+';return matrizBCG;')(()=>products,()=>{reads++;return sales},date);return{result:f('todas'),reads};}
 const now=Date.UTC(2026,10,29,12),products=Array.from({length:1000},(_,i)=>({id:'p'+i,nombre:'P'+i})),sales=Array.from({length:10000},(_,i)=>({productoId:'p'+(i%1000),fecha:new Date(now-((i%65)*86400000)).toISOString(),precioUnit:(i%13)/3,cantidad:1+(i%3)}));
 sales.push({productoId:'p0',fecha:'invalid',precioUnit:10,cantidad:1},{productoId:'p0',fecha:new Date(now+1).toISOString(),precioUnit:10,cantidad:1},{productoId:'p0',fecha:new Date(now-30*86400000).toISOString(),precioUnit:1.005,cantidad:1});
 const a=bcg(baseline['docs/mock-backend.js'],products,sales,now),b=bcg(files['docs/mock-backend.js'],products,sales,now);eq(b.result,a.result,'BCG parity');eq(a.reads,2000,'baseline passes');eq(b.reads,1,'candidate passes');evidence.H02={baselinePasses:a.reads,candidatePasses:b.reads,rows:sales.length,exactParity:true};
 return evidence;
}
module.exports=verify;
