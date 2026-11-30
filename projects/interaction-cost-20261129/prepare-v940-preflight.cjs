'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(process.argv[2]||'product');
const base='d303b687f783d66cc432650239a31360de8ff41c';
function git(...a){return cp.execFileSync('git',['-C',root,...a],{encoding:'utf8',maxBuffer:16*1024*1024}).trim()}
if(git('rev-parse','HEAD')!==base)throw Error('wrong product base');
if(git('status','--porcelain'))throw Error('dirty initial product checkout');
cp.execFileSync(process.execPath,[path.join(__dirname,'v939-apply.cjs'),root],{stdio:'inherit'});
const helper=`'use strict';
const {execFileSync}=require('node:child_process');
const root=require('node:path').resolve(__dirname,'../..');
const BASE='${base}';
function source(path){
 if(!/^(docs|src)\\/[a-zA-Z0-9_./-]+$/.test(path)||path.includes('..'))throw Error('invalid historic source');
 return execFileSync('git',['-C',root,'show',BASE+':'+path],{encoding:'utf8',maxBuffer:16*1024*1024});
}
function load(path){if(!['docs/core/business-read-model.js','docs/core/payout-ledger.js'].includes(path))throw Error('unsupported historical module');const m={exports:{}};new Function('module','globalThis',source(path))(m,{});return m.exports}
module.exports={source,load};
`;
function add(rel,content){const f=path.join(root,rel);if(fs.existsSync(f))throw Error('unexpected existing '+rel);fs.writeFileSync(f,content);}
add('test/helpers/risk75-historical.cjs',helper);
const dir=path.join(__dirname,'v939-tests');
for(const name of fs.readdirSync(dir).filter(x=>x.endsWith('.cjs')).sort()){
 let s=fs.readFileSync(path.join(dir,name),'utf8');
 const before=s;
 s=s.replace(/require\(['"]\.\.\/\.\.\/baseline\/([^'"]+)['"]\)/g,(_,p)=>'historic.load('+JSON.stringify(p)+')');
 s=s.replace(/fs\.readFileSync\(['"]\.\.\/baseline\/([^'"]+)['"],['"]utf8['"]\)/g,(_,p)=>'historic.source('+JSON.stringify(p)+')');
 if(s.includes("predicate('../baseline/docs/mock-backend.js')")){
  if(!s.includes("const s=fs.readFileSync(path,'utf8'),a="))throw Error('predicate anchor');
  s=s.replace("const s=fs.readFileSync(path,'utf8'),a=","const s=path===null?historic.source('docs/mock-backend.js'):fs.readFileSync(path,'utf8'),a=").replace("predicate('../baseline/docs/mock-backend.js')","predicate(null)");
 }
 if(s.includes('../baseline/'))throw Error('unadapted baseline path '+name);
 if(s!==before){if(!s.startsWith("'use strict';"))throw Error('strict anchor '+name);s=s.replace("'use strict';","'use strict';\nconst historic=require('./helpers/risk75-historical.cjs');");}
 add('test/'+name,s);
}
const ver=JSON.parse(fs.readFileSync(path.join(root,'docs/version.json'),'utf8'));
if(ver.version!=='v0.9.39'||ver.shell!=='f123-shell-v939'||ver.cacheGeneration!=='golden477')throw Error('unexpected release identity');
const history=git('log','--format=','-p',base,'--','docs/version.json');
const max=(re,floor)=>Math.max(floor,...[...history.matchAll(re)].map(x=>Number(x[1])));
const shellNo=max(/f123-shell-v([0-9]+)/g,939)+1;
const generation=max(/golden([0-9]+)/g,477)+1;
const version='v0.'+Math.floor(shellNo/100)+'.'+shellNo%100;
Object.assign(ver,{version,fecha:'2026-11-30',changelog:version+': correcciones de integridad, persistencia y rendimiento RISK75.',shell:'f123-shell-v'+shellNo,releaseName:version,cacheGeneration:'golden'+generation});
fs.writeFileSync(path.join(root,'docs/version.json'),JSON.stringify(ver,null,2)+'\n');
function replace(rel,old,next,count){const f=path.join(root,rel),s=fs.readFileSync(f,'utf8');if(s.split(old).length!==count+1)throw Error('identity anchor '+rel+' '+old);fs.writeFileSync(f,s.replaceAll(old,next));}
replace('docs/sw.js','const CACHE = "f123-shell-v939";','const CACHE = "'+ver.shell+'";',1);
replace('docs/sw.js','const CACHE_GENERACION = "-golden477";','const CACHE_GENERACION = "-'+ver.cacheGeneration+'";',1);
replace('docs/dashboard.html','f123-shell-v939',ver.shell,1);
replace('docs/dashboard.html','v0.9.39',ver.version,2);
console.log('Prepared exact source, historical tests and new release identity',JSON.stringify(ver));
