'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const original=fs.readFileSync('product/docs/sync-realtime.js','utf8'),ops=require('./ops.json');
let candidate=original;for(const o of ops){assert.equal(candidate.split(o.old).length,2);candidate=candidate.replace(o.old,o.next)}
function cut(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i);return s.slice(i,j)}
function op(lic,id='same'){return {opId:id,_salaOrigen:lic,payload:{delta:-1}}}
function rig(source,{active='A',owner='A',joined=false,initial=[],writeFail=false}={}){
 const ack=cut(source,'          if (msg && msg.k === "persist-result") {','          if (msg && msg.k === "pull-page"');
 const enqueue=cut(source,'  function encolar(op) {','  // --- API publica para la UI');
 const scope=cut(source,'  function opDeEsteCuaderno(op) {','  // --- Cripto');
 return new Function('active','owner','joined','initial','writeFail',`
 let queue=initial.slice(),writes=0,notifications=0,retries=0;const ws={peerOnly:false},ev={peerAccepted:true},_fichasEnVuelo={},_ckptEnVuelo=null,estadoActual='conectado',window={};
 const normalizarCodigo=s=>String(s||'').trim().toUpperCase(),codigoCuadernoActivo=()=>active;
 const localStorage={getItem:k=>k==='f123_tienda_activa'?(joined?'joined':null):k==='f123_owned'?JSON.stringify({licenseCode:owner}):null};
 const leerCola=()=>queue.slice(),guardarCola=q=>{writes++;if(writeFail)return false;queue=q.slice();return true},notificarEstado=()=>notifications++,reintentarDurable=()=>retries++;
 ${scope}
 ${enqueue}
 function receive(msg){${ack}}
 return {enqueue:encolar,ack:receive,activate:(a,j)=>{active=a;joined=j},fail:v=>{writeFail=v},peer:(p,accepted)=>{ws.peerOnly=p;ev.peerAccepted=accepted},state:()=>({queue,writes,notifications,retries})};
 `)(active,owner,joined,initial,writeFail)
}
const ack=(r,id='same',ok=true)=>r.ack({k:'persist-result',kind:'op',id,ok});
test('RED same-ID ACK deletes other notebook; GREEN retains it',()=>{
 for(const [s,n] of [[original,0],[candidate,1]]){const r=rig(s,{initial:[op('A'),op('B')]});ack(r);assert.equal(r.state().queue.length,n);if(n)assert.deepEqual(r.state().queue,[op('B')])}
});
test('RED enqueue silently suppresses same ID in another notebook; GREEN preserves both and idempotent retry',()=>{
 for(const [s,n] of [[original,1],[candidate,2]]){const r=rig(s,{active:'B',joined:true,initial:[op('A')]});assert.equal(r.enqueue(op('B')),true);assert.equal(r.enqueue(op(' b ')),true);assert.equal(r.state().queue.length,n)}
});
test('same-scope ACK replay is harmless; failed ACK and unaccepted peer ACK leave queue',()=>{
 const r=rig(candidate,{initial:[op('A'),op('B')]});ack(r,'same',false);r.peer(true,false);ack(r);assert.equal(r.state().queue.length,2);r.peer(true,true);ack(r);ack(r);assert.deepEqual(r.state().queue,[op('B')]);assert.equal(r.state().writes,1);
});
test('failed persistence retains both intentions; later exact ACK removes only own',()=>{
 const r=rig(candidate,{initial:[op('A'),op('B')],writeFail:true});ack(r);assert.equal(r.state().notifications,0);assert.equal(r.state().queue.length,2);r.fail(false);ack(r);assert.deepEqual(r.state().queue,[op('B')]);
});
test('unscoped legacy row may be recognized only in original owner, not joined notebook',()=>{
 const legacy={opId:'same',payload:{delta:-1}},r=rig(candidate,{active:'B',joined:true,initial:[legacy,op('B')]});ack(r);assert.deepEqual(r.state().queue,[legacy]);r.activate('A',false);ack(r);assert.deepEqual(r.state().queue,[]);
});
test('2000 generated two-notebook histories preserve other pending keys and no duplicate scoped rows',()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 for(let i=0;i<2000;i++){const r=rig(candidate),model=new Map();for(let j=0;j<20;j++){const lic=rnd(2)?'A':'B',id='id'+rnd(5),key=JSON.stringify([lic,id]);r.activate(lic,lic!=='A');if(rnd(2)){r.enqueue(op(lic,id));model.set(key,op(lic,id))}else {const ok=!!rnd(2);ack(r,id,ok);if(ok)model.delete(key)}assert.deepEqual(r.state().queue,Array.from(model.values()),'history '+i+' step '+j)}}
});
