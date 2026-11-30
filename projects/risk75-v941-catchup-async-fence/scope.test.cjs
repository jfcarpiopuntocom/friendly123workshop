'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const file='product/docs/sync-realtime.js',source=fs.readFileSync(file,'utf8'),[op]=require('./ops.json');
assert.equal(source.split(op.old).length,2);
const candidate=source.replace(op.old,op.next);
function cut(a,b){const i=source.indexOf(a),j=source.indexOf(b,i+a.length);assert.ok(i>=0&&j>i);return source.slice(i,j)}
const guard=cut('  function alcanceEnvioLegado()','  async function vaciarCola()');
const catchup=cut('  async function pedirCatchup()','  /* ==========================================================================');
function rig(version,phase,change){
 return new Function('phase','change',`
 let active='A',room='A',_conexionGeneracion=1,claveActual='key-A',paused=false;
 const sent=[],encrypted=[],mk=name=>({name,readyState:1,send:b=>sent.push({socket:name,...b})});let ws=mk('A1');
 const WebSocket={OPEN:1},codigoCuadernoActivo=()=>active,leerSala=()=>({codigo:room}),normalizarCodigo=x=>x,puedeConectarLegado=()=>!paused;
 const opDeEsteCuaderno=o=>o._salaOrigen===active,uuidCorto=()=>'request-id',deviceId=()=>'device-A',TIPO_CATCHUP_PEDIDO='catchup';
 const construirVectorConocido=()=>({'device-A':10}),buscarOpsFaltantes=()=>[{opId:'op-A',_salaOrigen:'A',payload:{quantity:1}}];
 const mutate=()=>{if(change==='room'){active=room='B';claveActual='key-B';ws=mk('B1');_conexionGeneracion++}if(change==='reconnect'){ws=mk('A2');_conexionGeneracion++}if(change==='pause')paused=true;if(change==='rotate')claveActual='key-A2';if(change==='mismatch')room='B'};
 const setTimeout=fn=>{if(phase==='jitter')mutate();fn()};
 const puedeEnviarPorLegado=async()=>{if(phase==='permission')mutate();return phase!=='denied'};
 const cifrar=async(key,op)=>{encrypted.push({key,id:op.opId});if(phase==='crypto')mutate();if(phase==='reject')throw Error('crypto');return {key,id:op.opId,payload:op.payload,para:op.para}};
 ${guard}
 ${catchup}
 const api={${op[version]}};
 return {request:pedirCatchup,response:()=>responderCatchup({deviceId:'peer',payload:{}}),message:()=>api.enviarMensaje('__snapshot_trozo__',{synthetic:true},'peer'),sent,encrypted,mutate};
 `)(phase,change)
}
async function drive(v,method,phase,change,initial=false){const h=rig(v,phase,change);if(initial)h.mutate();const ret=await h[method]();await Promise.resolve();await Promise.resolve();return {h,ret}}
test('RED original watchdog sends to new socket after room switch; GREEN existing guard rejects',async()=>{
 for(const [v,n] of [['old',1],['next',0]]){const {h,ret}=await drive(v,'message','crypto','room');assert.equal(ret,true);assert.equal(h.sent.length,n);if(n)assert.deepEqual(h.sent[0],{socket:'B1',key:'key-A',id:'request-id',payload:{synthetic:true},para:'peer'})}
});
test('existing cumulative catchup guards remain intact across all three waits',async()=>{
 for(const phase of ['jitter','permission','crypto']){const {h}=await drive('next','response',phase,'room');assert.equal(h.sent.length,0,phase)}
 assert.equal((await drive('next','request','crypto','room')).h.sent.length,0);
});
test('reconnect, pause, key rotation and mismatch fence watchdog',async()=>{for(const change of ['reconnect','pause','rotate','mismatch'])assert.equal((await drive('next','message','crypto',change)).h.sent.length,0,change)});
test('normal sends preserve recipient, payload and original operation ID',async()=>{for(const method of ['request','message','response']){const {h,ret}=await drive('next',method,'none','none');assert.equal(h.sent.length,1);assert.equal(h.sent[0].socket,'A1');assert.equal(h.sent[0].key,'key-A');if(method==='response'){assert.equal(h.sent[0].id,'op-A');assert.deepEqual(h.sent[0].payload,{quantity:1})}if(method==='message'){assert.equal(ret,true);assert.equal(h.sent[0].para,'peer')}}});
test('pre-existing mismatch and rejected crypto do not emit',async()=>{const {h,ret}=await drive('next','message','none','mismatch',true);assert.equal(ret,false);assert.equal(h.encrypted.length,0);assert.equal((await drive('next','message','reject','none')).h.sent.length,0)});
if(process.env.APPLY_CANDIDATE==='1')fs.writeFileSync(file,candidate);
