'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync('product/docs/sync-realtime.js','utf8'),op=require('./op.json');assert.equal(src.split(op.old).length,2);
function deferred(){let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}}
function rig(source,{holdPermission=false,holdCrypto=false}={}){
 const permission=deferred(),crypto=deferred(),enteredPermission=deferred(),enteredCrypto=deferred();
 const h=new Function('permission','crypto','enteredPermission','enteredCrypto','holdPermission','holdCrypto',`
 let active='A',room='A',_conexionGeneracion=1,claveActual='key-A',allowed=true,retries=0;const sends=[],persist=[],encrypted=[];
 const mkSocket=name=>({name,readyState:1,send:b=>sends.push({socket:name,...b})});let ws=mkSocket('A1');
 const WebSocket={OPEN:1},codigoCuadernoActivo=()=>active,leerSala=()=>({codigo:room}),normalizarCodigo=x=>x,puedeConectarLegado=()=>allowed;
 const queue=[{opId:'op-original',_salaOrigen:'A',payload:{delta:-1}}],leerCola=()=>queue,opDeEsteCuaderno=o=>o._salaOrigen===active;
 const puedeEnviarPorLegado=async()=>{enteredPermission.resolve();return holdPermission?permission.promise:true};
 const cifrar=async(key,o)=>{encrypted.push({key,id:o.opId});enteredCrypto.resolve();if(holdCrypto)await crypto.promise;return {key,id:o.opId}};
 const _persistirOpBuf=(o,b)=>persist.push({socket:ws.name,key:b.key,id:o.opId}),reintentarDurable=()=>retries++;
 ${source}
 return {run:vaciarCola,switchRoom(){active=room='B';claveActual='key-B';_conexionGeneracion++;ws=mkSocket('B1')},reconnect(){_conexionGeneracion++;ws=mkSocket('A2')},pause(){allowed=false},rotateKey(){claveActual='key-A-new'},state:()=>({sends,persist,encrypted,retries,queue})};
 `)(permission,crypto,enteredPermission,enteredCrypto,holdPermission,holdCrypto);
 return {...h,permission,crypto,enteredPermission,enteredCrypto};
}
test('RED old source sends original operation after scope changes during crypto; GREEN sends nothing',async()=>{
 for(const [source,expected] of [[op.old,1],[op.next,0]]){const h=rig(source,{holdCrypto:true}),run=h.run();await h.enteredCrypto.promise;h.switchRoom();h.crypto.resolve();await run;assert.equal(h.state().sends.length,expected);assert.equal(h.state().persist.length,expected);assert.equal(h.state().queue.length,1);if(expected)assert.deepEqual(h.state().sends[0],{socket:'B1',key:'key-A',id:'op-original'})}
});
test('RED old source encrypts previous-room operation under NEW key after permission await; GREEN prevents encryption',async()=>{
 for(const [source,expected] of [[op.old,1],[op.next,0]]){const h=rig(source,{holdPermission:true}),run=h.run();await h.enteredPermission.promise;h.switchRoom();h.permission.resolve(true);await run;assert.equal(h.state().sends.length,expected);assert.equal(h.state().encrypted.length,expected);assert.equal(h.state().queue.length,1);if(expected)assert.deepEqual(h.state().sends[0],{socket:'B1',key:'key-B',id:'op-original'})}
});
test('same notebook reconnect, pause and key change fence both awaits',async()=>{
 for(const action of ['reconnect','pause','rotateKey'])for(const phase of ['Permission','Crypto']){const h=rig(op.next,{['hold'+phase]:true}),run=h.run();await h['entered'+phase].promise;h[action]();h[phase.toLowerCase()].resolve(true);await run;assert.equal(h.state().sends.length,0,action+phase);assert.equal(h.state().persist.length,0);assert.equal(h.state().queue.length,1)}
});
test('normal replay preserves original opId and queue until ACK',async()=>{
 const h=rig(op.next);await h.run();assert.deepEqual(h.state().sends,[{socket:'A1',key:'key-A',id:'op-original'}]);assert.deepEqual(h.state().persist,h.state().sends);assert.equal(h.state().queue.length,1);assert.equal(h.state().retries,1);
});
test('permission denied never encrypts or emits',async()=>{
 const h=rig(op.next,{holdPermission:true}),run=h.run();await h.enteredPermission.promise;h.permission.resolve(false);await run;assert.equal(h.state().encrypted.length,0);assert.equal(h.state().sends.length,0);assert.equal(h.state().queue.length,1);
});
