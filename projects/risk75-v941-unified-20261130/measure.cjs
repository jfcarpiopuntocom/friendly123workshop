'use strict';
const fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path');
const root=path.resolve('product'),base='f9c18bd898426c2c9cb7cbaa706007dc576629a3';
const files=cp.execFileSync('git',['-C',root,'ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
const inScope=p=>/^(docs|src|supabase-relay|cloudflare[^/]*)\//.test(p)&&/\.(js|mjs|cjs|css|html|ts)$/.test(p)&&!/(^|\/)(vendor|node_modules|dist|qa|test|tests)\//.test(p);
const servedCopies=new Set(['docs/pago-intento-idb.mjs']);
const generated=p=>servedCopies.has(p)||/\.min\.|\.bundle\./.test(p)||(p.startsWith('docs/')&&/(^|\/)app-inline-\d+\.js$/.test(p));
const totals={source:{files:0,baseBytes:0,candidateBytes:0,baseNonblankLines:0,candidateNonblankLines:0},generated:{files:0,baseBytes:0,candidateBytes:0,baseNonblankLines:0,candidateNonblankLines:0}};
for(const p of files.filter(inScope)){const a=cp.execFileSync('git',['-C',root,'show',base+':'+p],{maxBuffer:32*1024*1024}),b=fs.readFileSync(path.join(root,p));const r=totals[generated(p)?'generated':'source'];r.files++;r.baseBytes+=a.length;r.candidateBytes+=b.length;for(const [k,v] of [['baseNonblankLines',a],['candidateNonblankLines',b]])r[k]+=v.toString('utf8').split('\n').filter(s=>s.trim()).length;}
console.log(JSON.stringify({base,scope:'tracked JS/TS/CSS/HTML of docs/src/relay, excludes named vendor/test/dist folders; generated heuristic separated; not semantic LOC or full repo',totals},null,2));
