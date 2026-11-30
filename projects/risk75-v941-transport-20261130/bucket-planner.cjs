'use strict';
// Experimental local planner, NOT wired into any production transport.
// Only digests persist; no plaintext business snapshots in localStorage.
const {createHash}=require('node:crypto');
const sha=s=>createHash('sha256').update(s,'utf8').digest('hex');
function canonical(v){
 if(v===null||typeof v==='string'||typeof v==='boolean')return JSON.stringify(v);
 if(typeof v==='number'&&Number.isFinite(v))return JSON.stringify(v);
 if(Array.isArray(v))return '['+Array.from(v,canonical).join(',')+']';
 if(v&&Object.getPrototypeOf(v)===Object.prototype)return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
 throw Error('non-JSON value');
}
function bucket(key,n){let h=5381;for(let i=0;i<key.length;i++)h=(Math.imul(h,33)+key.charCodeAt(i))>>>0;return h%n}
function makePlanner({scope,prior={},buckets=256,maxChunkBytes=48000,cacheBytes=4*1024*1024}){
 if(typeof scope!=='string'||!scope||!Number.isInteger(buckets)||buckets<1)throw Error('invalid scope');
 const acked=new Map(Object.entries(prior).filter(([k,v])=>/^(0|[1-9][0-9]*)$/.test(k)&&Number(k)<buckets&&/^[a-f0-9]{64}$/.test(v)));
 const warm=new Map(),versions=new Map(),pending=new Map();let serial=0,used=0;
 function remember(k,bytes){if(warm.has(k)){used-=Buffer.byteLength(warm.get(k));warm.delete(k)}const n=Buffer.byteLength(bytes);if(n>cacheBytes)return;while(used+n>cacheBytes&&warm.size){const q=warm.keys().next().value;used-=Buffer.byteLength(warm.get(q));warm.delete(q)}warm.set(k,bytes);used+=n}
 function plan(records){
  const rev=++serial,groups=new Map(),result=[];
  for(const r of records){if(typeof r.key!=='string'||!r.key)throw Error('missing identity');const k=String(bucket(r.key,buckets));if(!groups.has(k))groups.set(k,[]);groups.get(k).push(canonical(r))}
  // Existing protocol does not define bucket deletion: expose the blocker.
  const absent=[...acked.keys()].filter(k=>!groups.has(k));
  for(const [k,rows] of groups){rows.sort();const bytes='['+rows.join(',')+']';
   if(warm.has(k)&&warm.get(k)===bytes)continue;
   const digest=sha(bytes);if(acked.get(k)===digest){remember(k,bytes);continue}
   let chunks=[],chunk=[],size=2;
   for(const row of rows){const n=Buffer.byteLength(row);if(n+2>maxChunkBytes)throw Error('record exceeds chunk budget');if(size+n+(chunk.length?1:0)>maxChunkBytes){chunks.push(chunk);chunk=[];size=2}size+=n+(chunk.length?1:0);chunk.push(row)}if(chunk.length)chunks.push(chunk);
   result.push({scope,rev,bucket:k,digest,chunks:chunks.map((rows,i)=>({id:JSON.stringify([scope,rev,k,i]),rows:rows.map(JSON.parse)})),bytes});
  }
  // Only latest plan retained: old acknowledgements cannot certify a later snapshot.
  pending.clear();
  for(const r of result)pending.set(r.bucket,{...r,remaining:new Set(r.chunks.map(x=>x.id))});
  return {scope,rev,groups:result,absent,cacheBytes:used};
 }
 function ack({scope:s,rev,bucket:k,id}){
  const p=pending.get(k);if(s!==scope||!p||p.rev!==rev||!p.remaining.delete(id))return false;
  if(p.remaining.size)return false;
  if((versions.get(k)||0)>rev)return false;
  acked.set(k,p.digest);versions.set(k,rev);remember(k,p.bytes);pending.delete(k);return true;
 }
 return {plan,ack,signatures:()=>Object.fromEntries(acked),cacheBytes:()=>used};
}
module.exports={canonical,bucket,makePlanner};
