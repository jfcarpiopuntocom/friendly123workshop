'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const before=fs.readFileSync('product/docs/sync-realtime.js','utf8'),ops=require('./ops.json');let after=before;
for(const o of ops){assert.equal(after.split(o.old).length,2);after=after.replace(o.old,o.next)}
function cut(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i);return s.slice(i,j)}
function rig(source){
 const state=cut(source,'  let _conexionGeneracion = 0;','  function puedeConectarLegado()');
 const retry=cut(source,'  function programarReintento()','  function alcanceEnvioLegado()');
 const auto=cut(source,'  function sincronizarSesionLegada()','  window.addEventListener("online", sincronizarSesionLegada);');
 return new Function(`let reintentoMs=1000,intentosSeguidos=0,allowed=true,room='A',active='A',calls=0;let ws={readyState:3};const timers=[];
 const leerSala=()=>room?{codigo:room}:null,normalizarCodigo=x=>String(x).toUpperCase(),codigoCuadernoActivo=()=>active,puedeConectarLegado=()=>allowed,WebSocket={OPEN:1,CONNECTING:0},notificarEstado=()=>{},cerrarWsExistente=()=>{ws=null};
 const Math={random:()=>0.5,round:globalThis.Math.round,min:globalThis.Math.min};
 const setTimeout=(fn,ms)=>timers.push({fn,ms});const conectar=()=>{calls++;_conexionGeneracion++;ws={readyState:0}};
 ${state}${retry}${auto}
 return {schedule:programarReintento,wake:sincronizarSesionLegada,fire:i=>timers[i].fn(),manual:()=>{reintentoMs=1000;intentosSeguidos=0;conectar()},closed:()=>{ws={readyState:3}},connecting:()=>{ws={readyState:0}},open:()=>{ws={readyState:1}},switchRoom:()=>{room=active='B';_conexionGeneracion++;ws=null},pause:()=>{allowed=false},resume:()=>{allowed=true},state:()=>({calls,delays:timers.map(t=>t.ms),reintentoMs,intentosSeguidos})};`)();
}
test('RED automatic wake bypasses scheduled retry; GREEN preserves delay and generation',()=>{
 for(const [source,expected] of [[before,1],[after,0]]){const r=rig(source);r.schedule();r.wake();assert.equal(r.state().calls,expected);assert.equal(r.state().reintentoMs,expected?1000:2000);r.fire(0);assert.equal(r.state().calls,1)}
});
test('duplicate close notifications schedule one retry and grow backoff once',()=>{const r=rig(after);for(let i=0;i<100;i++)r.schedule();assert.deepEqual(r.state().delays,[1000]);assert.equal(r.state().intentosSeguidos,1);r.fire(0);r.closed();r.schedule();assert.deepEqual(r.state().delays,[1000,2000])});
test('automatic events do not close an in-progress or open socket',()=>{const r=rig(after);r.connecting();r.wake();r.open();r.wake();assert.equal(r.state().calls,0)});
test('manual reconnect still overrides backoff and old timer is inert',()=>{const r=rig(after);r.schedule();r.manual();assert.equal(r.state().calls,1);r.fire(0);assert.equal(r.state().calls,1);assert.equal(r.state().reintentoMs,1000)});
test('scope change does not inherit a stale timer; old timer cannot erase new one',()=>{const r=rig(after);r.schedule();r.switchRoom();r.schedule();r.fire(0);r.wake();assert.equal(r.state().calls,0);r.fire(1);assert.equal(r.state().calls,1)});
test('resume after hidden state preserves ordinary recovery without firing obsolete timer',()=>{const r=rig(after);r.schedule();r.pause();r.wake();r.resume();r.wake();assert.equal(r.state().calls,1);r.fire(0);assert.equal(r.state().calls,1)});
test('1000 generated automatic event bursts never multiply pending retries',()=>{let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};for(let i=0;i<1000;i++){const r=rig(after);r.schedule();for(let j=0;j<50;j++)if(rnd(2))r.schedule();else r.wake();assert.equal(r.state().calls,0);assert.deepEqual(r.state().delays,[1000]);r.fire(0);assert.equal(r.state().calls,1)}});
if(process.env.APPLY_CANDIDATE==='1')fs.writeFileSync('product/docs/sync-realtime.js',after);
