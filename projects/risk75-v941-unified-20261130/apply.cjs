'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const product=path.resolve('product'),base='f9c18bd898426c2c9cb7cbaa706007dc576629a3';
const git=(...a)=>cp.execFileSync('git',['-C',product,...a],{encoding:'utf8'}).trim();
if(git('rev-parse','HEAD')!==base)throw Error('wrong baseline');
const read=p=>fs.readFileSync(path.join(product,p),'utf8'),here=p=>fs.readFileSync(path.join(__dirname,p),'utf8');
const put=(p,s)=>fs.writeFileSync(path.join(product,p),s);
const original=read('docs/sw.js'),candidate=here('sw.js'),line=s=>s.split('\n').find(l=>l.startsWith('const CACHE_GENERACION'));
if(original.replace(line(original),line(candidate))!==candidate||line(original).slice(line(original).indexOf(' // v448 GOLDEN'))!==here('SW-CACHE-HISTORY.txt').trimEnd())throw Error('SW extraction not reversible');
if(candidate.replace(line(candidate),line(original))!==original)throw Error('reverse mismatch');
put('docs/sw.js',candidate);
// Sync is applied once by ordered cumulative stages.
put('docs/cartera.js',here('cartera.js'));put('supabase-relay/transport.mjs',here('transport.mjs'));
for(const p of ['sw-dos-canales.test.js','supabase-relay-transport.test.js','cartera-restoration.property.test.cjs','cartera-allocation-tuples.property.test.cjs'])put('test/'+p,here(p));
