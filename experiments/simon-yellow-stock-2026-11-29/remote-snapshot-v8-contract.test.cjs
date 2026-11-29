// Workshop only: run after overlays v2-v8, against product baseline 9d1f33e3.
// Composition checked in memory twice, exact source replacements per round 38/2/4/7/7/13/2.
// This executes the real extracted producer and receiver projection, with synthetic fetch.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.argv[2];if(!root)throw Error('Pass workshop checkout');
function read(p){return fs.readFileSync(path.join(root,p),'utf8')}
function extract(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i,'Missing source anchors');return s.slice(i,j)}
async function verify(){
 const producer=extract(read('docs/sync-realtime.js'),'  async function armarFoto()','\n  /* Corta una tabla');
 const consumer=extract(read('src/dashboard/dashboard-main.js'),'  function proyectarSimonRemoto(p)','  function ventaEsDeCliente');
 const mod={exports:{}};new Function('module','globalThis',read('docs/core/business-read-model.js'))(mod,{});
 const window={OCBusinessReadModel:mod.exports};
 const project=new Function('window',consumer+'\nreturn proyectarSimonRemoto;')(window);
 const products=[{id:'near',stockActual:6,umbralRojo:2,umbralAmarillo:5,estado:'verde',precio:100,costo:99},{id:'far',stockActual:20,umbralRojo:2,umbralAmarillo:5,estado:'amarillo',precio:100,costo:1},{id:'expired',stockActual:20,umbralRojo:2,umbralAmarillo:5,estado:'rojo',perecible:true,fechaCaducidad:'2026-11-01'},{id:'unknown',stockActual:null,estado:'amarillo'},{id:'old',stockActual:10,estado:'amarillo'}];
 const calls=[];const fetch=async url=>{calls.push(url);const v=url==='/api/productos?ubicacionId=todas'?products:url==='/api/reporting/corte'?{schema:1,revision:4,ventas:[],gastos:[],ajustesComision:[]}:[];return {ok:true,json:async()=>v};};
 const fn=new Function('fetch','window','localStorage',producer+'\nreturn armarFoto;')(fetch,window,{getItem:()=>null});
 const snap=await fn();assert.equal(snap.productos,products);assert.equal(snap.cobertura.productos,true);assert.equal(calls.filter(x=>x.includes('/productos')).length,1);
 const wire=JSON.parse(JSON.stringify(snap)),out=wire.productos.map(project);
 assert.deepEqual(out.map(x=>x.estado),['amarillo','verde','rojo','','']);assert.equal(out[0].precio,100);assert.equal(out[0].costo,99);assert.equal(wire.productos[0].estado,'verde');assert.equal(snap.cobertura.revisionFinanciera,4);
 return {states:out.map(x=>x.estado),productRequests:1,financialRevision:4};
}
(async()=>{const a=await verify(),b=await verify();assert.deepEqual(a,b);console.log(JSON.stringify(a));})().catch(e=>{console.error(e);process.exitCode=1;});
