'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {amend:labAmend}=require('./belen-v949-direct-resume-injerto.cjs'),{amend}=require('./belen-v950-direct-resume-v2.cjs');
const root=process.env.PRODUCT_DIR;assert(root,'PRODUCT_DIR required');
const base=fs.readFileSync(path.join(root,'docs/plan-pagos-ui.js'),'utf8'),lab=labAmend(base),v2=amend(base);
new Function(v2);
function extract(s){const a=s.indexOf('  global.ocEnviarAbono = async function'),b=s.indexOf('  /* A confirmed payment',a);assert(a>=0&&b>a);return s.slice(a,b);}
const common={directModal:true,directGeneration:0,directAttemptId:'mine'};
const resume={...common,directResume:'mine'};
const intent=opId=>({opId,monto:10,motivo:'Abono'});
const cases=[
 ['fresh-after-other-completed',null,1,common,['customer-payment:fresh'],['customer-payment:fresh'],[]],
 ['fresh-other-pending',intent('other'),0,common,['other'],['other'],[]],
 ['fresh-valid',null,0,common,['customer-payment:fresh'],['customer-payment:fresh'],['mine']],
 ['retry-same',intent('mine'),0,resume,['mine'],['mine'],['mine']],
 ['retry-other-cleared',null,1,resume,['customer-payment:fresh'],[],[]],
 ['retry-legacy-cleared',null,undefined,{directModal:true,directResume:'mine',directAttemptId:'mine'},['customer-payment:fresh'],[],[]],
 ['retry-replaced',intent('other'),0,resume,['other'],[],[]],
 ['fresh-existing-allocation',null,0,common,[],[],[]],
 ['changed-after-allocation-read',null,0,{...common,contextoPago:{tienda:'A'}},['customer-payment:fresh'],['customer-payment:fresh'],[]]
];
for(const [mode,src,index] of [['base',base,4],['lab',lab,5],['v2',v2,6]])for(const c of cases)test(mode+' '+c[0],async()=>{
 const [name,prev,generation,options]=c,calls=[],saves=[],global={OCI18n:{locale:()=> 'en'},crypto:{randomUUID:()=> 'fresh'}};let active='A';
 new Function('global','_pagoAutorizarCobro','_pagoMismaSesion','claveAbono','leerReferenciaDurable','guardarReferenciaPagoDurable','_pagoLiberarReferencia','fetch','API',extract(src))(global,()=>{},ctx=>{if(ctx&&ctx.tienda!==active)throw Error('session changed')},id=>id,async(id,type,obs)=>{
  if(type==='payment'){if(obs){obs.generation=generation;obs.ctx={tienda:active}}return prev?{...prev}:null;}
  if(name==='changed-after-allocation-read')active='B';
  return name==='fresh-existing-allocation'?{opId:'allocation'}:null;
 },async(key,p)=>{saves.push(p.opId);return {tienda:active}},async()=>{},async(url,o)=>{const p=JSON.parse(o.body);calls.push(p.opId);return {ok:true,json:async()=>({opId:p.opId,movimientoId:'r'})}},'/api');
 let err;try{await global.ocEnviarAbono('c',10,'Abono',options)}catch(e){err=e;}
 assert.deepEqual(calls,c[index]);assert.deepEqual(saves,c[index]);
 if(!c[index].length)assert(err);else assert.equal(err,undefined);
});
