'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{test}=require('node:test');
const root=process.env.PRODUCT_DIR,load=s=>new Function('module','globalThis',s+';return module.exports;')({exports:{}},{});
const base=load(fs.readFileSync(process.env.BASELINE_LEDGER,'utf8')),candidate=require(path.join(root,'docs/core/payout-ledger.js'));
const historic=fs.readFileSync(path.join(root,'test/p0-v767-payout-devoluciones-agrupadas.test.js'),'utf8');
const begin=historic.indexOf('function rng('),end=historic.indexOf('const huella');
assert.ok(begin>=0&&end>begin);
const bigCase=new Function(historic.slice(begin,end)+';return bigCase;')();
function normalize(input){
 const normalized=JSON.parse(JSON.stringify(input));
 function fold(parts){
  if(!Array.isArray(parts)||parts.length!==2||parts[0].promotoraId!==parts[1].promotoraId)return parts;
  const cent=x=>Math.round(Number(x.monto)*100);
  const x=cent(parts[0]),y=cent(parts[1]);
  if(!x||!y||Math.sign(x)!==Math.sign(y))throw Error('unexpected fixture');
  return [{...parts[0],monto:(x+y)/100}];
 }
 for(const v of normalized.sales)if(v.split.reparto)v.split.reparto=fold(v.split.reparto);
 for(const a of normalized.adjustments)if(a.reparto)a.reparto=fold(a.reparto);
 return normalized;
}
test('preserve original v767 fingerprint; independently normalize duplicate shares for corrected differential',()=>{
 const input=bigCase(Array),scopes=[{}, {month:'2026-06'},{locationId:'r2'}];
 const old=scopes.map(s=>base.buildObligations({...input,...s}));
 assert.equal(crypto.createHash('sha256').update(JSON.stringify(old)).digest('hex'),'8d109d24f1a0a7285e9163bb2decbffb81a5cf60237f12cd38ccf257a2aae4f2');
 assert.ok(old[0].filter(o=>o.kind==='void').length>50);
 const folded=normalize(input);
 assert.notDeepEqual(folded,input,'fixture must exercise changed shares');
 const expected=scopes.map(s=>base.buildObligations({...folded,...s}));
 const actual=scopes.map(s=>candidate.buildObligations({...input,...s}));
 assert.notDeepEqual(old,actual,'must reject old duplicate-payment projection');
 assert.deepEqual(actual,expected);
 assert.ok(actual[0].some(o=>o.kind==='void'));
 assert.ok(actual[0].some(o=>o.kind==='adjustment'&&o.amountCents<0&&o.paidCents>0));
});
test('v767 scan bound unchanged on original large fixture',()=>{
 let scans=0;
 class Counted extends Array{forEach(fn,self){scans++;return super.forEach(fn,self);}}
 candidate.buildObligations(bigCase(Counted));assert.ok(scans<=3);
});
