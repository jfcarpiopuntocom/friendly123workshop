'use strict';
const {performance}=require('node:perf_hooks'),fs=require('node:fs'),path=require('node:path'),{makePlanner}=require('./bucket-planner.cjs');
const s=fs.readFileSync(path.join(process.argv[2]||'product','docs/sync-realtime.js'),'utf8'),old=new Function(s.split('\n').find(x=>x.includes('function firmaFicha(x)'))+';return firmaFicha')();
const rows=Array.from({length:10000},(_,i)=>({key:'p:'+i,value:{lista:'productos',dato:{id:String(i),nombre:'Synthetic '+i,stock:i%50,precio:10}}}));
const updated=rows.map((r,i)=>i===123?{...r,value:{...r.value,dato:{...r.value.dato,nombre:'changed'}}}:r);
const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)],time=f=>{const t=performance.now();const v=f();return [performance.now()-t,v]};
const finish=(pl,p)=>p.groups.forEach(g=>g.chunks.forEach(c=>pl.ack({scope:g.scope,rev:g.rev,bucket:g.bucket,id:c.id})));
const metrics=[];
for(const buckets of [64,256,1024]){
 let cold=[],warm=[],oldTime=[],delta=[],migrate,dirty,stored,warmCache;
 for(let i=0;i<7;i++){const pl=makePlanner({scope:'synthetic',buckets});const x=time(()=>pl.plan(rows));cold.push(x[0]);migrate=x[1].groups.flatMap(g=>g.chunks).length;finish(pl,x[1]);stored=Buffer.byteLength(JSON.stringify(pl.signatures()));warmCache=pl.cacheBytes();const runs=i%2?[()=>pl.plan(rows),()=>rows.map(r=>old(r.value))]:[()=>rows.map(r=>old(r.value)),()=>pl.plan(rows)];const a=time(runs[0]),b=time(runs[1]);oldTime.push((i%2?b:a)[0]);warm.push((i%2?a:b)[0]);const d=time(()=>pl.plan(updated));delta.push(d[0]);dirty=d[1].groups.flatMap(g=>g.chunks.flatMap(c=>c.rows)).length;}
 metrics.push({buckets,coldMs:median(cold),warmMs:median(warm),legacyHashOnlyMs:median(oldTime),deltaMs:median(delta),dirtyRecordsForOneChange:dirty,initialChunks:migrate,storedSignatureBytes:stored,exactCacheBytes:warmCache});
}
console.log(JSON.stringify({status:'EXPERIMENT_ONLY',records:rows.length,metrics},null,2));
