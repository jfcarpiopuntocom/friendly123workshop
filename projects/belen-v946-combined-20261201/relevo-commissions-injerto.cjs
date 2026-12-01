'use strict';
// Apply only to the exact Workshop candidate at 51c5f163. No deployment.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=process.argv[2];assert(root,'candidate checkout directory required');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const plans=[
 {file:'docs/core/commission-history.js',before:'a8ca324329d372e541f6f797ff0b78f7702b9a179739f97a6dd84aa533948b7e',after:'9b9d2d4890cc19517a6b51a81e253d878a377cf9956ff1afa5b7296d9e51f1c2',edit(s){
  const start=s.indexOf('  function visibleCommissionGroups(view,sales){'),end=s.indexOf('  function zeroOnlyCommissionGroups(sales,group){',start);
  assert(start>=0&&end>start);
  const previous=s.slice(start,end);
  const guard=previous.split('\n').find(l=>l.includes('protectedIds.add(String(v.id))'));
  assert(guard);
  const replacement=[
    '  function visibleCommissionRows(view,sales){',
    '    var protectedIds=new Set();',
    '    (sales||[]).forEach(function(v){',
    '      if(!v||v.anulada||v.cancelled||v.borrado)return;',
    guard.replace('Array.isArray(v._obligations)&&v._obligations.length))','Array.isArray(v._obligations)&&v._obligations.length||Array.isArray(v.reparto)&&v.reparto.some(function(p){return finite(p&&p.monto)!==0;})))'),
    '    });',
    '    return view.rows.filter(function(r){return r.commission!==0||!r.id||protectedIds.has(r.id);});',
    '  }',
    '  function visibleCommissionGroups(view,sales){',
    '    if(view.group==="total")return view.groups;',
    '    var relevant=new Set(visibleCommissionRows(view,sales).map(function(r){return r.group;}));',
    '    var seenGroups=new Set(view.rows.map(function(r){return r.group;}));',
    '    return view.groups.filter(function(g){return g.unknownCommission>0||relevant.has(g.id)||!seenGroups.has(g.id);});',
    '  }',''
  ].join('\n');
  return (s.slice(0,start)+replacement+s.slice(end)).replace('render:render,visibleCommissionGroups:','render:render,visibleCommissionRows:visibleCommissionRows,visibleCommissionGroups:');
 }},
 {file:'src/app/app-inline-01.js',before:'5cdb015979cf786931e75b03f129048feedae982100b00efa45ca86acd955697',after:'d5dd736baded1577356ffff0521ad586cc51b2b24010ebc46429c1cd20f966cd',edit(s){
 return s.replace('total:es?"Todas las ventas y comisiones (RAW)":"All sales & commissions (raw)"','total:es?"Detalle de comisiones":"Commission details"').replace('  const byGroup=new Map();\n  view.rows.forEach(function(v){','  const byGroup=new Map();\n  window.OCCommissionHistory.visibleCommissionRows(view,sales).forEach(function(v){');
 }}
];
const outputs=plans.map(p=>{const file=path.join(root,p.file),s=fs.readFileSync(file,'utf8');assert.equal(hash(s),p.before,p.file+' preimage');const out=p.edit(s);assert.equal(hash(out),p.after,p.file+' postimage');return {file,out};});
for(const {file,out} of outputs)fs.writeFileSync(file,out);
console.log('Both source hashes match the exact local candidate. Regenerate bundled assets and manifest before QA; never publish this preview.');
