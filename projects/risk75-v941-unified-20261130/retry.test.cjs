'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const original=fs.readFileSync('product/docs/sync-realtime.js','utf8'),op=require('./op.json');
assert.equal(original.split(op.old).length,2);
const candidate=original.replace(op.old,op.next);
function cut(s){const a=s.indexOf('  function programarReintento()'),b=s.indexOf('  async function vaciarCola()',a);assert.ok(a>=0&&b>a);return s.slice(a,b)}
function rig(source){
 return new Function('source',`let _conexionGeneracion=1,room='SYNTHETIC',active='SYNTHETIC',allowed=true,intentosSeguidos=0,reintentoMs=1000,calls=0;const timers=[];const leerSala=()=>room?{codigo:room}:null,puedeConectarLegado=()=>allowed,normalizarCodigo=s=>String(s).toUpperCase(),codigoCuadernoActivo=()=>active,notificarEstado=()=>{},setTimeout=(fn,ms)=>timers.push({fn,ms}),conectar=()=>{calls++;_conexionGeneracion++};const Math={random:()=>0.5,round:globalThis.Math.round,min:globalThis.Math.min};return eval(source+';({schedule:programarReintento,run:i=>timers[i].fn(),direct:conectar,state:()=>({calls,generation:_conexionGeneracion,delays:timers.map(t=>t.ms),retry:reintentoMs}),switchRoom:()=>{room=active="OTHER"},switchNotebook:()=>{active="OTHER"},pause:()=>{allowed=false},off:()=>{room=null}})')`)(cut(source))
}
test('RED original timer initiates a second connection after intervening recovery; GREEN ignores it',()=>{
 for(const [source,expected] of [[original,2],[candidate,1]]){const r=rig(source);r.schedule();r.direct();r.run(0);assert.equal(r.state().calls,expected)}
});
test('duplicate pending timers from one generation trigger only one connection',()=>{const r=rig(candidate);r.schedule();r.schedule();r.run(0);r.run(1);assert.equal(r.state().calls,1)});
test('room switch, notebook mismatch, pause or disabled sync never run obsolete timer',()=>{for(const method of ['switchRoom','switchNotebook','pause','off']){const r=rig(candidate);r.schedule();r[method]();r.run(0);assert.equal(r.state().calls,0,method)}});
test('ordinary failed connections still retry with exponential backoff capped at 30 seconds',()=>{const r=rig(candidate);for(let i=0;i<12;i++){r.schedule();r.run(i)}assert.equal(r.state().calls,12);assert.deepEqual(r.state().delays,[1000,2000,4000,8000,16000,30000,30000,30000,30000,30000,30000,30000])});
test('2000 deterministic interleavings of two timers with intervening generation change',()=>{for(let i=0;i<2000;i++){const r=rig(candidate);r.schedule();r.schedule();if(i%3===0)r.direct();const j=i%2;r.run(j);r.run(1-j);assert.equal(r.state().calls,1,'seed '+i)}});
if(process.env.APPLY_CANDIDATE==='1'){fs.writeFileSync('product/docs/sync-realtime.js',candidate)}
