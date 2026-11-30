'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(process.argv[2]),lab=__dirname,base='f9c18bd898426c2c9cb7cbaa706007dc576629a3';
if(cp.execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim()!==base)throw Error('wrong base');
const ops=require('./ops.json'),stages=require('./stages.json');
let i=0;
for(let stage=0;stage<stages.length;stage++){
 for(const p of ['docs/core/payout-ledger.js','docs/core/ledger.js']){const to=path.join(root,'..','before-'+stage,p);fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(path.join(root,p),to)}
 for(;i<stages[stage].end;i++){const o=ops[i],p=path.join(root,o.path),s=fs.readFileSync(p,'utf8');if(s.split(o.old).length!==2)throw Error('anchor '+o.path);fs.writeFileSync(p,s.replace(o.old,o.next))}
 const tests=stages[stage].tests;
 for(const name of tests)fs.copyFileSync(path.join(lab,'tests',name),path.join(root,'test',name));
 cp.execFileSync(process.execPath,['--test',...tests.map(n=>'test/'+n)],{cwd:root,stdio:'inherit'});
}
