'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const file='product/docs/sync-realtime.js',original=fs.readFileSync(file,'utf8'),ops=require('./ops.json');
let candidate=original;for(const o of ops){assert.equal(candidate.split(o.old).length,2);candidate=candidate.replace(o.old,o.next)}
function rig(version,phase,change){
 const src=ops[0][version],msg=ops[1][version];
 return new Function('phase','change',`
 let active='A',room='A',_conexionGeneracion=1,claveActual='key-A',paused=false;
 const sent=[],encrypted=[],mk=name=>({name,readyState:1,send:b=>sent.push({socket:name,...b})});let ws=mk('A1');
 const WebSocket={OPEN:1},codigoCuadernoActivo=()=>active,leerSala=()=>({codigo:room}),normalizarCodigo=x=>x,puedeConectarLegado=()=>!paused;
 const opDeEsteCuaderno=o=>o._salaOrigen===active,uuidCorto=()=>'request-id',deviceId=()=>'device-A',TIPO_CATCHUP_PEDIDO='catchup';
 const construirVectorConocido=()=>({'device-A':10}),buscarOpsFaltantes=()=>[{opId:'op-A',_salaOrigen:'A',payload:{quantity:1}}];
 const mutate=()=>{if(change==='room'){active=room='B';claveActual='key-B';ws=mk('B1');_conexionGeneracion++}if(change==='reconnect'){ws=mk('A2');_conexionGeneracion++}if(change==='pause')paused=true;if(change==='rotate')claveActual='key-A2'};
 const setTimeout=fn=>{if(phase==='jitter')mutate();fn()};
 const puedeEnviarPorLegado=async()=>{if(phase==='permission')mutate();return phase!=='denied'};
 const cifrar=async(key,op)=>{encrypted.push({key,id:op.opId});if(phase==='crypto')mutate();if(phase==='reject')throw Error('crypto');return {key,id:op.opId,payload:op.payload,para:op.para}};
 ${src}
 const api={${msg}};
 return {request:pedirCatchup,response:()=>responderCatchup({deviceId:'peer',payload:{}}),message:()=>api.enviarMensaje('__snapshot_trozo__',{synthetic:true},'peer'),sent,encrypted};
 `)(phase,change)
}
async function drive(v,method,phase,change){const h=rig(v,phase,change);const ret=await h[method]();await Promise.resolve();await Promise.resolve();return {h,ret}}
test('RED to GREEN: reply is fenced across jitter, permission and crypto',async()=>{for(const phase of ['jitter','permission','crypto'])for(const [v,n] of [['old',1],['next',0]]){const {h}=await drive(v,'response',phase,'room');assert.equal(h.sent.length,n,phase+v);if(n){assert.equal(h.sent[0].id,'op-A');assert.equal(h.sent[0].socket,phase==='crypto'?'A1':'B1');assert.equal(h.sent[0].key,phase==='crypto'?'key-A':'key-B')}}});
test('RED to GREEN: request and watchdog message cannot cross crypto scope',async()=>{for(const method of ['request','message'])for(const [v,n] of [['old',1],['next',0]]){const {h}=await drive(v,method,'crypto','room');assert.equal(h.sent.length,n,method+v)}});
test('reconnect, pause and key rotation fence all sends',async()=>{for(const method of ['request','message','response'])for(const change of ['reconnect','pause','rotate']){const {h}=await drive('next',method,'crypto',change);assert.equal(h.sent.length,0,method+change)}});
test('normal sends preserve recipient, payload and original operation ID',async()=>{for(const method of ['request','message','response']){const {h,ret}=await drive('next',method,'none','none');assert.equal(h.sent.length,1);assert.equal(h.sent[0].socket,'A1');assert.equal(h.sent[0].key,'key-A');if(method==='response'){assert.equal(h.sent[0].id,'op-A');assert.deepEqual(h.sent[0].payload,{quantity:1})}if(method==='message'){assert.equal(ret,true);assert.equal(h.sent[0].para,'peer')}}});
test('permission denied and rejected crypto do not emit',async()=>{assert.equal((await drive('next','response','denied','none')).h.encrypted.length,0);for(const method of ['request','message','response'])assert.equal((await drive('next',method,'reject','none')).h.sent.length,0)});
if(process.env.APPLY_CANDIDATE==='1')fs.writeFileSync(file,candidate);
