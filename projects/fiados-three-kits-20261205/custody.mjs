import PQueue from 'p-queue';
import pRetry,{AbortError} from 'p-retry';
import canonicalize from 'canonicalize';
export function claimIdb(dbName='synthetic-kit-claims'){
 return async (key,payload)=>{
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,1);r.onupgradeneeded=()=>r.result.createObjectStore('claims');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  try{return await new Promise((resolve,reject)=>{
   const tx=db.transaction('claims','readwrite'),store=tx.objectStore('claims'),r=store.get(key);let result;
   r.onsuccess=()=>{if(r.result!==undefined){result=r.result===payload?'pending':'conflict';return;}store.add(payload,key);result='claimed';};
   tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error||Error('aborted claim'));tx.onerror=()=>reject(tx.error||Error('claim error'));
  });}finally{db.close();}
 };
}
export function createCustody({claim,send}){
 const queue=new PQueue({concurrency:1});
 return command=>queue.add(async()=>{
  if(typeof command.opId!=='string'||!command.opId||typeof command.license!=='string'||!command.license)throw Error('missing identity');
  const payload=canonicalize(command);
  const state=await claim(JSON.stringify([command.license,command.opId]),payload);
  if(state!=='claimed')return {state,fallbackLegacy:false};
  let outcome;
  try{
   await pRetry(async()=>{
    try{outcome=await send(JSON.parse(payload));}catch(e){throw new AbortError('uncertain after dispatch');}
    if(outcome?.stage==='definite-pre-send'&&outcome.retryable===true)throw Error('pre-send retry');
    if(outcome?.committed===true&&outcome.receiptOpId===command.opId)return;
    throw new AbortError('unconfirmed or mismatched receipt');
   },{retries:1,minTimeout:0,maxTimeout:0});
   return {state:'confirmed',fallbackLegacy:false};
  }catch{return {state:'pending',fallbackLegacy:false};}
 });
}
// Claim intentionally survives success and uncertainty. No automatic release or alternate
// authority. This tests local custody only, not global dedup or a production reconciliation API.
