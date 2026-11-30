'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=process.argv[2];if(!root)throw Error('product checkout required');
const history=cp.execFileSync('git',['-C',root,'log','--format=','-p','HEAD','--','docs/version.json'],{encoding:'utf8',maxBuffer:64*1024*1024});
const shell=Math.max(...[...history.matchAll(/f123-shell-v([0-9]+)/g)].map(m=>Number(m[1])),939)+1;
const generation=Math.max(...[...history.matchAll(/golden([0-9]+)/g)].map(m=>Number(m[1])),477)+1;
if(shell>=1000)throw Error('shell 1000 needs version policy decision');
const version='v0.'+Math.floor(shell/100)+'.'+String(shell%100).padStart(2,'0'),shellName='f123-shell-v'+shell,golden='golden'+generation;
function edit(rel,fn){const p=path.join(root,rel),old=fs.readFileSync(p,'utf8'),next=fn(old);if(next===old)throw Error('no version edit '+rel);fs.writeFileSync(p,next);}
function exact(s,a,b){if(s.split(a).length!==2)throw Error('identity anchor '+a);return s.replace(a,b);}
edit('docs/version.json',s=>{const v=JSON.parse(s);if(v.version!=='v0.9.39'||v.shell!=='f123-shell-v939'||v.cacheGeneration!=='golden477')throw Error('unexpected baseline identity');return JSON.stringify({...v,version,fecha:'2026-11-30',changelog:version+': integridad de operaciones, reportes y rendimiento.',shell:shellName,releaseName:version,cacheGeneration:golden},null,2)+'\n';});
edit('docs/sw.js',s=>exact(exact(s,'const CACHE = "f123-shell-v939";','const CACHE = "'+shellName+'";'),'const CACHE_GENERACION = "-golden477";','const CACHE_GENERACION = "-'+golden+'";'));
edit('docs/dashboard.html',s=>exact(exact(exact(s,'content="f123-shell-v939"','content="'+shellName+'"'),'content="v0.9.39"','content="'+version+'"'),'Dashboard v0.9.39','Dashboard '+version));
console.log(JSON.stringify({version,shell:shellName,golden}));
