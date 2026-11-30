'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync('product/docs/sync-realtime.js','utf8');
let combined=source;for(const o of require('./combined.json')){assert.equal(combined.split(o.old).length,2);combined=combined.replace(o.old,o.next)}
const op=require('./op.json');assert.equal(combined.split(op.old).length,2);
function deferred(){let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}}
function rig(code,hold){
 const gate=deferred(),entered=deferred();
 const h=new Function('gate','entered','hold',`
 let active='A',room='A',_conexionGeneracion=1,claveActual='key-A',allowed=true;
 const sends=[],encrypted=[],ops=[{opId:'original',_salaOrigen:'A'},{opId:'other',_salaOrigen:'B'}];
 const mk=name=>({readyState:1,send:b=>sends.push({socket:name,...b})});let ws=mk('A');
 const WebSocket={OPEN:1},codigoCuadernoActivo=()=>active,leerSala=()=>({codigo:room}),normalizarCodigo=x=>x,puedeConectarLegado=()=>allowed;
 const leerCola=()=>ops,opDeEsteCuaderno=o=>o._salaOrigen===active,_persistirOpBuf=()=>{},reintentarDurable=()=>{};
 const wait=async phase=>{if(hold===phase){entered.resolve();await gate.promise}};
 const puedeEnviarPorLegado=async()=>{await wait('permission');return true};
 const cifrar=async(key,o)=>{encrypted.push({key,id:o.opId});await wait('crypto');return {key,id:o.opId}};
 const setTimeout=fn=>{wait('jitter').then(fn)},buscarOpsFaltantes=()=>ops,uuidCorto=()=> 'request',deviceId=()=> 'device',TIPO_CATCHUP_PEDIDO='catchup',construirVectorConocido=()=>({synthetic:1});
 ${code}
 return {respond:()=>responderCatchup({payload:{},deviceId:'peer'}),request:pedirCatchup,queue:vaciarCola,switchRoom(){active=room='B';claveActual='key-B';_conexionGeneracion++;ws=mk('B')},reconnect(){_conexionGeneracion++;ws=mk('A2')},pause(){allowed=false},state:()=>({sends,encrypted})};
 `)(gate,entered,hold);return {...h,gate,entered};
}
test('RED historical catchup crosses scope during jitter or permission; GREEN stops',async()=>{
 for(const phase of ['jitter','permission'])for(const [code,expected] of [[op.old,2],[op.next,0]]){
 const h=rig(code,phase),run=h.respond();await h.entered.promise;h.switchRoom();h.gate.resolve();await run;assert.equal(h.state().sends.length,expected);if(expected)assert.deepEqual(h.state().sends[0],{socket:'B',key:'key-B',id:'original'});
 }
});
test('RED catchup crypto can send old ciphertext to replacement socket; GREEN stops',async()=>{
 for(const [code,expected] of [[op.old,2],[op.next,0]]){const h=rig(code,'crypto'),run=h.respond();await h.entered.promise;h.switchRoom();h.gate.resolve();await run;assert.equal(h.state().sends.length,expected)}
});
test('catchup requests never go to obsolete socket after encryption',async()=>{
 for(const action of ['switchRoom','reconnect','pause']){const h=rig(op.next,'crypto'),run=h.request();await h.entered.promise;h[action]();h.gate.resolve();await run;assert.equal(h.state().sends.length,0)}
});
test('ordinary request, response and queued replay preserve identity and isolate foreign ops',async()=>{
 const h=rig(op.next);await h.request();await h.respond();await h.queue();assert.deepEqual(h.state().sends,[{socket:'A',key:'key-A',id:'request'},{socket:'A',key:'key-A',id:'original'},{socket:'A',key:'key-A',id:'original'}]);
});
test('shared scope rejects reconnection and pause in all response waits',async()=>{
 for(const phase of ['jitter','permission','crypto'])for(const action of ['reconnect','pause']){const h=rig(op.next,phase),run=h.respond();await h.entered.promise;h[action]();h.gate.resolve();await run;assert.equal(h.state().sends.length,0)}
});
