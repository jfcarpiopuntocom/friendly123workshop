import {build} from 'esbuild';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
await mkdir('dist',{recursive:true});
const result=await build({entryPoints:['entry.mjs'],outdir:'dist',bundle:true,splitting:true,format:'esm',platform:'browser',target:['safari16','chrome110'],minify:true,metafile:true,entryNames:'entry',chunkNames:'chunks/[name]-[hash]'});
const outputs=result.metafile.outputs;
const entry=Object.entries(outputs).find(([,o])=>o.entryPoint==='entry.mjs');
assert.ok(entry);
const visited=new Set();
function visit(p){if(visited.has(p))return;visited.add(p);for(const i of outputs[p].imports)if(i.kind!=='dynamic-import'&&!i.external)visit(i.path);}
visit(entry[0]);
let initial=0,total=0;const files=[];
for(const [p,o] of Object.entries(outputs)){const b=await readFile(p);total+=b.length;if(visited.has(p))initial+=b.length;files.push({path:p,raw:b.length,gzip:gzipSync(b).length,initial:visited.has(p),inputs:Object.keys(o.inputs)});}
assert.ok(initial<2048,'pre-PIN harness budget');
assert.ok(files.filter(f=>f.initial).every(f=>f.inputs.every(i=>!i.includes('node_modules/'))),'dependencies must not load before PIN');
await writeFile('dist/size-report.json',JSON.stringify({scope:'isolated laboratory harness, not production app startup',initial,total,files},null,2));
console.log('KIT_SIZE_REPORT',JSON.stringify({initial,total,files:files.map(({inputs,...f})=>f)}));
