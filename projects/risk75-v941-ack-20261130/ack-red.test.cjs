'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const s=fs.readFileSync('product/docs/sync-realtime.js','utf8');
const backend=fs.readFileSync('product/docs/mock-backend.js','utf8');
function cut(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i);return s.slice(i,j)}
const ack=cut(s,'            if (msg.kind === "op" && msg.ok === true && _fichasEnVuelo[msg.id]) {','            if (msg.kind === "ckpt"');
const mark=cut(s,'  function marcarFichasRecibidas(','  async function publicarFichas()');
const receive=cut(s,'        if (op && op.tipo === TIPO_FICHAS) {','        /* Y los que emite');
const apply=cut(backend,'    aplicarFichas(f) {','    /* Restaura un checkpoint');
function marker(source,before,after,payload){let written;const env={claveFirmasFichas:()=>'synthetic',firmasActuales:()=>after,leerFirmasFichas:()=>({...before}),FICHAS_COLS:[['productos','p:']],idDeFicha:x=>x.id,localStorage:{setItem:(_,v)=>written=JSON.parse(v)}};new Function(...Object.keys(env),'payload',source+';marcarFichasRecibidas('+JSON.stringify(before)+',payload)')(...Object.values(env),payload);return written}
test('KNOWN RED: late ACK overwrites newer acknowledged signature in exact v941 block',()=>{
 let store={k:'initial'};const pending={a:{key:'scope',firmas:{k:'old'}},b:{key:'scope',firmas:{k:'new'}}};
 const run=new Function('msg','_fichasEnVuelo','leerFirmasFichas','claveFirmasFichas','localStorage',ack);
 for(const id of ['b','a'])run({kind:'op',ok:true,id},pending,()=>({...store}),()=>'scope',{setItem:(_,v)=>store=JSON.parse(v)});
 assert.equal(store.k,'old');assert.deepEqual(pending,{});
});
test('KNOWN RED: marker certifies changed PIN signature with no PIN fields in incoming payload',()=>{
 assert.equal(marker(mark,{pins:'old'},{pins:'new'},{productos:[]}).pins,'new');
 const candidate=mark.replace('if (antes.pins === guardadas.pins && ahora.pins)',"if (payload && Object.prototype.hasOwnProperty.call(payload, 'pinsRol') && Object.prototype.hasOwnProperty.call(payload, 'ownerPinTs') && antes.pins === guardadas.pins && ahora.pins)");
 assert.notEqual(candidate,mark);assert.equal(marker(candidate,{pins:'old'},{pins:'new'},{productos:[]}).pins,'old');
 assert.equal(marker(candidate,{pins:'old'},{pins:'new'},{pinsRol:{},ownerPinTs:1}).pins,'new');
});
test('KNOWN RED: exact receive branch marks failed application as received',()=>{
 let marks=0;const env={op:{tipo:'fichas',deviceId:'remote',payload:{productos:[]}},TIPO_FICHAS:'fichas',deviceId:()=>'local',window:{OCSync:{aplicarFichas:()=>({ok:false})}},firmasActuales:()=>({}),marcarFichasRecibidas:()=>marks++};
 new Function(...Object.keys(env),receive)(...Object.values(env));assert.equal(marks,1);
});
test('KNOWN RED: exact backend returns before fact import and save settle',async()=>{
 let release,saveDone=false,factDone=false;
 const gate=new Promise(r=>release=r);
 const env={aplicarCatalogo:()=>({ok:true}),window:{AMG:{Hechos:{importarRemoto:async()=>{await gate;factDone=true;return true}}}},_adoptarPinDeFoto:()=>{},guardarEstadoLocal:async()=>{await gate;saveDone=true;return true}};
 const f=new Function(...Object.keys(env),'return ({'+apply+'}).aplicarFichas')(...Object.values(env));
 const result=f({hechos:[{id:'synthetic'}]});assert.equal(result.ok,true);assert.equal(saveDone,false);assert.equal(factDone,false);
 release();await new Promise(r=>setImmediate(r));assert.equal(saveDone,true);assert.equal(factDone,true);
});
