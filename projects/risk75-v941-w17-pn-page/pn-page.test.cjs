'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const base=fs.readFileSync('product/docs/sync-realtime.js','utf8');
let candidate=base;
for(const o of [...require('../risk75-v941-sync-final/ops.json'),...require('../risk75-v941-ack-notebook/ops.json')]){assert.equal(candidate.split(o.old).length,2);candidate=candidate.replace(o.old,o.next);}
function cut(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i);return s.slice(i,j)}
function deferred(){let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j});return{promise,resolve,reject}}
function rig(source){
 const receiver=cut(source,'    let _colaMsgs = Promise.resolve();','    // The current app notebook answers');
 const page=cut(source,'  function recibirPaginaPull(m) {','  function pullDelRelay()');
 const gate=deferred(),entered=deferred();
 const h=new Function('gate','entered',`
 const miGeneracion=1,_conexionGeneracion=1,codigoNorm='A',salaIdActual='synthetic',claveActual='fixture',estadoActual='conectado';
 let cursor={rev:3,seq:10},marks=0,pulls=0,events=0,applied=0,_paginasPull=0,reintentoMs=2000,intentosSeguidos=1;
 const log=[],ws={markRecovered(){marks++}},_socketDeEstaConexion=ws;
 const localStorage={getItem(){return JSON.stringify(cursor)},setItem(k,v){cursor=JSON.parse(v)}};
 const clavePullRelay=()=> 'synthetic',pullDelRelay=()=>pulls++,setTimeout=()=>{throw Error('unexpected timer')},codigoCuadernoActivo=()=>codigoNorm;
 const descifrar=async(_,data)=>data,deviceId=()=> 'receiver',opDeEsteCuaderno=op=>op._salaOrigen==='A',registrarEnLog=op=>log.push(op.opId),mergeLamport=()=>{};
 const window={OCYjs:{esLicenciaPruebaJfc:true},OCSync:{aplicarOpRemota:async()=>{entered.resolve();const r=await gate.promise;if(r&&r.ok&&!r.repetida)applied++;return r}},dispatchEvent:()=>events++};
 const CustomEvent=function(){};
 const [TIPO_PIN,TIPO_FOTO_PEDIDA,TIPO_CATCHUP_PEDIDO,TIPO_CATALOGO_PEDIDO,TIPO_CATALOGO_TROZO,TIPO_ORDEN,TIPO_CHECKPOINT,TIPO_FICHAS,TIPO_FOTO_TROZO,TIPO_RESPUESTA,TIPO_LATIDO,TIPO_SNAPSHOT_PEDIDO,TIPO_SNAPSHOT_TROZO]=Array.from({length:13},(_,i)=>'control-'+i);
 ${page}
 ${receiver}
 return {send:data=>ws.onmessage({data,relaySource:'pull'}),drain:()=>_colaMsgs,state:()=>({cursor,marks,pulls,events,applied,log:log.slice()})};
 `)(gate,entered);
 return {...h,gate,entered};
}
const fact={opId:'synthetic-pn',_salaOrigen:'A',deviceId:'sender',tipo:'ajuste',payload:{stockPNHecho:{synthetic:true}}};
const marker=JSON.stringify({k:'pull-page',v:2,rev:3,seq:11,more:false,n:1});
test('W17: FIFO waits for in-flight stock CAS before marking a page',async()=>{
 for(const s of [base,candidate]){const h=rig(s);h.send(fact);h.send(marker);await h.entered.promise;assert.deepEqual(h.state().cursor,{rev:3,seq:10});assert.equal(h.state().marks,0);h.gate.resolve({ok:true});await h.drain();assert.deepEqual(h.state(),{cursor:{rev:3,seq:11},marks:1,pulls:0,events:1,applied:1,log:['synthetic-pn']})}
});
test('KNOWN RED W17: both v941 and combined marker guard advance after CAS returns ok:false',async()=>{
 for(const s of [base,candidate]){const h=rig(s);h.send(fact);h.send(marker);await h.entered.promise;h.gate.resolve({ok:false,error:'stock-not-durable'});await h.drain();assert.deepEqual(h.state(),{cursor:{rev:3,seq:11},marks:1,pulls:0,events:0,applied:0,log:[]})}
});
test('KNOWN RED W17: rejected CAS also advances cursor and chains next page',async()=>{
 for(const s of [base,candidate]){const h=rig(s);h.send(fact);h.send(JSON.stringify({k:'pull-page',v:2,rev:3,seq:11,more:true,n:1}));await h.entered.promise;h.gate.reject(Error('synthetic IDB abort'));await h.drain();assert.deepEqual(h.state(),{cursor:{rev:3,seq:11},marks:0,pulls:1,events:0,applied:0,log:[]})}
});
test('control: durable duplicate does not generate new effect, but may cover cursor',async()=>{
 const h=rig(candidate);h.send(fact);h.send(marker);await h.entered.promise;h.gate.resolve({ok:true,repetida:true});await h.drain();assert.deepEqual(h.state(),{cursor:{rev:3,seq:11},marks:1,pulls:0,events:0,applied:0,log:['synthetic-pn']});
});
