'use strict';
// Known RED, not a passing safety gate. Run with exact product checkout:
// node payout-catalog-boundary.cjs /path/to/product
const path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]);
const {browser}=require(path.join(root,'test/helpers/browser.cjs'));
const L=require(path.join(root,'docs/core/payout-ledger.js'));
const mk=(id,opId,amountCents=100)=>({id,opId,amountCents,status:'paid',payeeId:'p',locationId:'r',period:'2026-11',method:'efectivo',items:[{kind:'sale',sourceId:'s',payeeId:'p',amountCents}]});
const A=mk('a','x'),B=mk('b','x'),C=mk('b','y',200);
const fresh=()=>{const a=browser();a.OCAuth={rolActual:()=> 'dueno'};return a;};
const source=fresh().catalog();
function receive(a,rs){const r=a.OCSync.aplicarCatalogo({...source,payouts:rs,payoutConflicts:[],payoutQuarantine:[]},'dueno');assert.equal(r.ok,true);}
function summary(a){const c=a.catalog();return {ids:c.payouts.map(p=>p.id),conflicts:c.payoutConflicts.length,verified:L.verifiedPayouts(c.payouts,c.payoutConflicts).reduce((n,p)=>n+p.amountCents,0)};}
(async()=>{
 for(const p of [A,B,C])assert.equal(L.validatePayoutRecord(p,'dueno'),null);
 const x=fresh();receive(x,[A,B]);const before=summary(x);
 const backup=await x.request('/api/respaldo/exportar');
 assert.deepEqual(backup.payouts.map(p=>p.id),['a']);assert.deepEqual(backup.payoutConflicts,[]);
 const y=fresh(),imported=await y.request('/api/respaldo/importar','POST',JSON.parse(JSON.stringify(backup)));assert.equal(imported.ok,true);
 assert.deepEqual(summary(y),before);receive(y,[C]);
 const z=fresh();receive(z,[A,B,C]);
 const incremental=summary(y),batch=summary(z);
 assert.deepEqual(incremental,{ids:['a','b'],conflicts:0,verified:300});
 assert.deepEqual(batch,{ids:['a'],conflicts:1,verified:0});
 console.log(JSON.stringify({status:'KNOWN_RED_REPRODUCED',before,backupIds:backup.payouts.map(p=>p.id),incremental,batch}));
})().catch(e=>{console.error(e);process.exitCode=1});
