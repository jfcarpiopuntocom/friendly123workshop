'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const old=fs.readFileSync('product/docs/sync-realtime.js','utf8');
let next=old;for(const op of require('./ops.json')){assert.equal(next.split(op.old).length,2);next=next.replace(op.old,op.next)}
function cut(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i);return s.slice(i,j)}
function envFor(source,initial,options={}){
 let store={...initial},writes=0;
 const sock={},other={},pending={};
 const run=new Function('msg','_fichasEnVuelo','leerFirmasFichas','claveFirmasFichas','localStorage','ws',cut(source,'            if (msg.kind === "op" && msg.ok === true && _fichasEnVuelo[msg.id]) {','            if (msg.kind === "ckpt"'));
 const api={sock,other,pending,add(id,base,signatures,key='scope',socket=sock){pending[id]={key,firmas:signatures,base,sock:socket}},ack(id,ok=true,socket=sock){run({kind:'op',ok,id},pending,()=>({...store}),()=>'scope',{setItem:(k,v)=>{assert.equal(k,'scope');if(options.quota)throw Error('quota');store=JSON.parse(v);writes++}},socket)},state:()=>({...store}),writes:()=>writes};
 return api;
}
test('RED→GREEN reverse ACK order does not overwrite a newer signature',()=>{
 for(const [src,want] of [[old,'old'],[next,'new']]){
 const e=envFor(src,{k:'initial'});e.add('a',{k:'initial'},{k:'old'});e.add('b',{k:'initial'},{k:'new'});e.ack('b');e.ack('a');assert.equal(e.state().k,want);assert.deepEqual(e.pending,{});
 }
});
test('conservative forward ACK order retries skipped change rather than guessing',()=>{
 const e=envFor(next,{k:'initial'});e.add('a',{k:'initial'},{k:'old'});e.add('b',{k:'initial'},{k:'new'});e.ack('a');e.ack('b');assert.equal(e.state().k,'old');e.add('retry',{k:'old'},{k:'new'});e.ack('retry');assert.equal(e.state().k,'new');
});
test('scope, socket, negative ACK, duplicate ACK and quota failure',()=>{
 const e=envFor(next,{k:'initial'});e.add('room',{k:'initial'},{k:'wrong'},'other');e.ack('room');e.add('sock',{k:'initial'},{k:'wrong'},'scope',e.other);e.ack('sock');e.add('failed',{k:'initial'},{k:'wrong'});e.ack('failed',false);assert.equal(e.writes(),0);e.add('ok',{k:'initial'},{k:'new'});e.ack('ok');e.ack('ok');assert.equal(e.writes(),1);assert.equal(e.state().k,'new');
 const q=envFor(next,{}, {quota:true});q.add('a',{k:undefined},{k:'new'});q.ack('a');assert.deepEqual(q.state(),{});
});
test('2000 overlapping batches preserve independent keys and newer acknowledged markers',()=>{
 for(let i=0;i<2000;i++){const e=envFor(next,{k:'initial',j:'initial'});e.add('a',{k:'initial',j:'initial'},{k:'old'+i,j:'side'+i});e.add('b',{k:'initial'},{k:'new'+i});e.ack('b');e.ack('a');assert.deepEqual(e.state(),{k:'new'+i,j:'side'+i});}
});
function marker(source,before,after,payload){let written;const env={claveFirmasFichas:()=>'scope',firmasActuales:()=>after,leerFirmasFichas:()=>({...before}),FICHAS_COLS:[['productos','p:']],idDeFicha:x=>x.id,localStorage:{setItem:(_,v)=>written=JSON.parse(v)}};new Function(...Object.keys(env),'payload',cut(source,'  function marcarFichasRecibidas(','  async function publicarFichas()')+';marcarFichasRecibidas('+JSON.stringify(before)+',payload)')(...Object.values(env),payload);return written}
test('RED→GREEN absent PIN payload never acknowledges unrelated PIN change',()=>{
 assert.equal(marker(old,{pins:'old'},{pins:'new'},{}).pins,'new');
 for(const payload of [{},{pinsRol:{}},{ownerPinTs:1},Object.create({pinsRol:{},ownerPinTs:1})])assert.equal(marker(next,{pins:'old'},{pins:'new'},payload).pins,'old');
 assert.equal(marker(next,{pins:'old'},{pins:'new'},{pinsRol:{},ownerPinTs:1}).pins,'new');
});
function receive(source,result){let marks=0;const env={op:{tipo:'fichas',deviceId:'remote',payload:{productos:[]}},TIPO_FICHAS:'fichas',deviceId:()=>'local',window:{OCSync:{aplicarFichas:()=>result}},firmasActuales:()=>({}),marcarFichasRecibidas:()=>marks++};new Function(...Object.keys(env),cut(source,'        if (op && op.tipo === TIPO_FICHAS) {','        /* Y los que emite'))(...Object.values(env));return marks}
test('RED→GREEN unsuccessful or deferred application is not marked as received',()=>{
 assert.equal(receive(old,{ok:false}),1);for(const result of [false,null,undefined,{ok:false},{ok:1}])assert.equal(receive(next,result),0);assert.equal(receive(next,{ok:true}),1);
});
test('real publisher captures per-chunk baseline and socket; closing drops old pending ACKs',async()=>{
 const sock={readyState:1,relayLayer:'f123_relay_cupo_cf_v1',send:()=>{}},pending={};
 const env={ws:sock,WebSocket:{OPEN:1},claveActual:'synthetic',window:{OCAuth:{rolActual:()=>'dueno'}},claveFirmasFichas:()=>'scope',registrosFichas:()=>({'p:x':{lista:'productos',dato:{id:'x'}}}),leerFirmasFichas:()=>({'p:x':'initial'}),uuidCorto:()=>'x',lamportActual:()=>1,cifrar:async()=>new ArrayBuffer(1),TIPO_FICHAS:'fichas',deviceId:()=>'local',_fichasEnVuelo:pending,ab2b64:()=>'',setTimeout:()=>{},yjsAtascado:()=>false,firmaFicha:()=>'new'};
 const f=new Function(...Object.keys(env),cut(next,'  async function publicarFichas()','  function programarFichas()')+';return publicarFichas')(...Object.values(env));await f();
 assert.equal(pending['fi-x'].base['p:x'],'initial');assert.equal(pending['fi-x'].firmas['p:x'],'new');assert.equal(pending['fi-x'].sock,sock);
 const close=new Function('ws','_dashboardBroadcast','timeoutConexion','_ckptTimer','_fichasEnVuelo',cut(next,'  function cerrarWsExistente()','  async function conectar()')+';cerrarWsExistente();return _fichasEnVuelo');
 assert.deepEqual(close(sock,null,null,null,pending),{});
});
