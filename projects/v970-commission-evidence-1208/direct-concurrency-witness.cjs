'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function transform(s){
 const old=`   const out=await Promise.allSettled([a.evaluate(()=>ocEnviarAbono('syn-client-A',3,'Abono')),
     b.evaluate(()=>ocEnviarAbono('syn-client-A',3,'Abono'))]);`;
 const next=`   // Both business calls must observe the same generation before either may
   // write. Concurrent Playwright evaluation alone does not guarantee this:
   // WebKit may schedule one tab only after the other has acknowledged.
   for(const p of [a,b]) await p.route('**/pago-intento-idb.mjs',route=>{
    const source=code['/pago-intento-idb.mjs'].toString().replace('export function createPaymentIntentStore','function originalPaymentStore');
    return route.fulfill({contentType:'text/javascript',body:source+
      '\\nexport function createPaymentIntentStore(args){const s=originalPaymentStore(args);return {...s,observe:async(p)=>{const snapshot=await s.observe(p);if(p.clientId==="syn-client-A"&&p.kind==="payment"&&!window.__observedPayment){window.__observedPayment=snapshot;await new Promise(resolve=>window.__releaseObservation=resolve);}return snapshot;}};}\\n'});
   });
   const pending=Promise.allSettled([a.evaluate(()=>ocEnviarAbono('syn-client-A',3,'Abono')),
     b.evaluate(()=>ocEnviarAbono('syn-client-A',3,'Abono'))]);
   await Promise.all([a,b].map(p=>p.waitForFunction(()=>typeof window.__releaseObservation==='function')));
   const snapshots=await Promise.all([a,b].map(p=>p.evaluate(()=>window.__observedPayment)));
   assert.deepEqual(snapshots,[{value:null,generation:0},{value:null,generation:0}],'both calls have the same empty observation');
   await Promise.all([a,b].map(p=>p.evaluate(()=>window.__releaseObservation())));
   const out=await pending;`;
 assert.equal(s.split(old).length,2,'exact direct concurrency test');
 return s.replace(old,next);
}
module.exports={transform};
if(require.main===module){
 const file=path.join(process.env.PRODUCT_DIR,'test/p0-belen-idb-live-browser.test.cjs');
 fs.writeFileSync(file,transform(fs.readFileSync(file,'utf8')));
}
