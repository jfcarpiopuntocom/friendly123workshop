import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
const source="  function importarRemoto(hecho) {\n    if (!hecho || typeof hecho.id !== \"string\" || !hecho.id ||\n        typeof hecho.instanceId !== \"string\" || typeof hecho.hash !== \"string\" ||\n        !hecho.hash || !hecho.reloj || !hecho.tipo || !Number.isFinite(Number(hecho.ts))) {\n      return Promise.reject(new Error(\"hecho remoto invalido\"));\n    }\n    var base = JSON.stringify({\n      id: hecho.id, instanceId: hecho.instanceId, autor: hecho.autor,\n      reloj: hecho.reloj, ts: hecho.ts, tipo: hecho.tipo,\n      datos: hecho.datos, hashPrevio: hecho.hashPrevio\n    });\n    return (hecho.hash.slice(0, 2) === \"w:\" ? Promise.resolve(hashDebil(base)) : calcularHash(base)).then(function (hash) {\n      if (hash !== hecho.hash) throw new Error(\"hash remoto no coincide\");\n      return abrirDB().then(function (db) {\n        return new Promise(function (resolve, reject) {\n          var tx = db.transaction(STORE, \"readwrite\");\n          var st = tx.objectStore(STORE), existente = null, nuevo = false, fallo = null;\n          var leer = st.get(hecho.id);\n          leer.onsuccess = function () {\n            existente = leer.result;\n            if (existente) {\n              if (JSON.stringify(existente) !== JSON.stringify(hecho)) {\n                fallo = new Error(\"colision de ID de hecho: \" + hecho.id);\n                tx.abort();\n              }\n              return;\n            }\n            st.add(hecho); nuevo = true;\n          };\n          tx.oncomplete = function () {\n            if (nuevo) try {\n              global.dispatchEvent(new CustomEvent(\"oc-hecho-remoto\", { detail: { id: hecho.id, tipo: hecho.tipo } }));\n              global.dispatchEvent(new CustomEvent(\"oc-sync-merge\", { detail: { hechos: 1 } }));\n            } catch (_) {}\n            resolve(nuevo);\n          };\n          tx.onabort = function () { reject(fallo || tx.error || new DOMException(\"importacion de hecho abortada\", \"AbortError\")); };\n          tx.onerror = function (ev) { fallo = fallo || (ev.target && ev.target.error) || tx.error; };\n        });\n      });\n    });\n  }\n\n";
const old='JSON.stringify(existente) !== JSON.stringify(hecho)';
assert.equal(source.split(old).length,2);
const candidate=source.replace(old,'JSON.stringify(Object.entries(existente).sort(([a],[b])=>a<b?-1:a>b?1:0)) !== JSON.stringify(Object.entries(hecho).sort(([a],[b])=>a<b?-1:a>b?1:0))');
import {createServer} from 'node:http';
const server=createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>synthetic QA</title>')});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try {
 for(const [name,engine] of Object.entries({chromium,webkit})){
  const browser=await engine.launch();
  try{
   const page=await browser.newPage();
   await page.goto('http://127.0.0.1:'+server.address().port);
   const results=await page.evaluate(async ({source,candidate})=>{
    const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
    const check=(v,m)=>{if(!v)throw Error(m)};
    const open=name=>new Promise((resolve,reject)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('hechos',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    const make=async x=>{const h={id:'fixture-1',instanceId:'fixture',autor:'test',reloj:{fixture:1},ts:1,tipo:'test',datos:{x},hashPrevio:''};h.hash=await digest(JSON.stringify(h));return h};
    const read=db=>new Promise((resolve,reject)=>{const tx=db.transaction('hechos');const r=tx.objectStore('hechos').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    const rejects=async (p,pattern)=>{try{await p}catch(e){check(pattern.test(String(e)),String(e));return}throw Error('expected rejection')};
    const results=[];
    for(const [label,src] of [['original',source],['candidate',candidate]]){
     let db=await open('qa-'+label);let events=0;
     const importer=new Function('STORE','abrirDB','calcularHash','hashDebil','global','CustomEvent','DOMException',src+'\nreturn importarRemoto;')('hechos',()=>Promise.resolve(db),digest,()=>{throw Error('unexpected weak hash')},{dispatchEvent(){events++}},CustomEvent,DOMException);
     const h=await make(1), reordered={hash:h.hash,...h};
     check(await importer(h)===true,'first import');
     check(await importer(h)===false,'exact replay');
     db.close();db=await open('qa-'+label);
     if(label==='original')await rejects(importer(reordered),/colision/);
     else {
      const values=await Promise.all([importer(reordered),importer(h),importer(reordered)]);
      check(values.every(v=>v===false),'concurrent replay');
     }
     await rejects(importer(await make(2)),/colision/);
     await rejects(importer({...h,datos:{x:3}}),/hash remoto/);
     await rejects(importer({...h,extra:true}),/colision/);
     const rows=await read(db);check(rows.length===1&&JSON.stringify(rows[0])===JSON.stringify(h),'immutable persisted fact');
     check(events===2,'no duplicate notifications');db.close();results.push({label,rows:rows.length,events});
    }
    return results;
   },{source,candidate});
   assert.equal(results.length,2);console.log(name,JSON.stringify(results));
  }finally{await browser.close()}
 }
}finally{server.close()}
