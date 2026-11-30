'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const original=fs.readFileSync('product/docs/sync-realtime.js','utf8'),ops=require('./ops.json');
let candidate=original;for(const o of ops){assert.equal(candidate.split(o.old).length,2);candidate=candidate.replace(o.old,o.next);}
function cut(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i);return s.slice(i,j)}
function rig(source,peerOnly=false){
 const open=cut(source,'    ws.onopen = () => {','    let _colaMsgs = Promise.resolve();'),retry=cut(source,'  function programarReintento()','  async function vaciarCola()'),page=cut(source,'  function recibirPaginaPull(m) {','  function pullDelRelay()');
 return new Function('peerOnly',`
 let reintentoMs=1000,intentosSeguidos=0,_conexionGeneracion=1,miGeneracion=1,timeoutConexion=null,_ckptTimer=null,_paginasPull=0;
 let fail=false,stored=JSON.stringify({rev:3,seq:0}),marks=0,pulls=0,closes=0,allowed=true;
 const codigoNorm='SYNTHETIC',ws={peerOnly,relayLayer:'synthetic',markRecovered(){marks++},close(){closes++}},_socketDeEstaConexion=ws;
 const delays=[],scheduled=[];
 const Math={random:()=>0.5,round:globalThis.Math.round,min:globalThis.Math.min};
 const localStorage={setItem(k,v){if(fail)throw Error('quota');stored=v},getItem(){return stored}};
 const clavePullRelay=()=> 'synthetic-scope',puedeConectarLegado=()=>allowed,codigoCuadernoActivo=()=>codigoNorm,leerSala=()=>({codigo:codigoNorm}),normalizarCodigo=s=>s;
 const notificarEstado=()=>{},_resetBufCat=()=>{},vaciarCola=()=>{},pedirCatchup=()=>{},pullDelRelay=()=>{pulls++},publicarFichas=()=>{},programarFichas=()=>{},subirCheckpoint=()=>{},releerFotoSiAtascado=()=>{},pedirCatalogo=()=>{};
 const setTimeout=(fn,ms)=>{scheduled.push(fn);delays.push(ms);return scheduled.length},clearTimeout=()=>{},setInterval=()=>1,clearInterval=()=>{},conectar=()=>{};
 ${open}
 ${retry}
 ${page}
 return {open:()=>ws.onopen(),close:()=>{programarReintento();return delays.at(-1)},page:recibirPaginaPull,setFail:v=>{fail=v},state:()=>({reintentoMs,intentosSeguidos,marks,pulls,closes}),stale:()=>{_conexionGeneracion++},pause:()=>{allowed=false}};
 `)(peerOnly);
}
test('W68 RED original handshake resets every retry; GREEN grows and caps',()=>{
 for(const [s,want] of [[original,[1000,1000,1000,1000,1000,1000,1000]],[candidate,[1000,2000,4000,8000,16000,30000,30000]]]){
  const h=rig(s),out=[];for(let i=0;i<7;i++){h.open();out.push(h.close())}assert.deepEqual(out,want);
 }
});
test('successful final cursor resets transport backoff, partial or failed cursor does not',()=>{
 const h=rig(candidate);h.open();h.close();h.open();h.close();assert.equal(h.state().reintentoMs,4000);
 h.page({rev:3,seq:1,more:true});assert.equal(h.state().reintentoMs,4000);
 h.setFail(true);h.page({rev:3,seq:2,more:false});assert.equal(h.state().reintentoMs,4000);assert.equal(h.state().marks,0);
 h.setFail(false);h.page({rev:3,seq:2,more:false});assert.equal(h.state().reintentoMs,1000);assert.equal(h.state().intentosSeguidos,0);assert.equal(h.state().marks,1);assert.equal(h.close(),1000);
});
test('stale page does not reset, stale or paused onopen does not run startup',()=>{
 const h=rig(candidate);h.page({rev:3,seq:20,more:false});h.close();h.open();h.page({rev:3,seq:10,more:false});assert.equal(h.state().reintentoMs,2000);assert.equal(h.state().marks,1);
 for(const fn of ['stale','pause']){const x=rig(candidate);x[fn]();x.open();assert.equal(x.state().pulls,0);assert.equal(x.state().closes,1)}
});
test('peer-only handshake preserves previous behavior',()=>{
 const h=rig(candidate,true);h.open();assert.equal(h.close(),1000);h.open();assert.equal(h.close(),1000);
});
test('1000 generated schedules: only confirmed final page resets non-peer backoff',()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 for(let i=0;i<1000;i++){const h=rig(candidate);let expected=1000,seq=0;for(let j=0;j<15;j++){const action=rnd(4);if(action===0)h.open();if(action===1){assert.equal(h.close(),expected);expected=Math.min(expected*2,30000)}if(action===2){h.setFail(true);h.page({rev:3,seq:++seq,more:false});h.setFail(false)}if(action===3){h.page({rev:3,seq:++seq,more:false});expected=1000}assert.equal(h.state().reintentoMs,expected)}}
});
if(process.env.APPLY_CANDIDATE==='1')fs.writeFileSync('product/docs/sync-realtime.js',candidate);
