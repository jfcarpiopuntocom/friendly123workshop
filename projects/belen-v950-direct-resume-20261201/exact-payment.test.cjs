'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {amend}=require('./belen-v949-direct-resume-injerto.cjs');
const root=process.env.PRODUCT_DIR;assert(root,'PRODUCT_DIR required');
const original=fs.readFileSync(path.join(root,'docs/plan-pagos-ui.js'),'utf8');
const candidate=amend(original);
new Function(candidate);
function extract(s){const a=s.indexOf('  global.ocEnviarAbono = async function'),b=s.indexOf('  /* A confirmed payment',a);assert(a>=0&&b>a);return s.slice(a,b);}
const scenarios=[
 ['cleared',null,{directResume:'old'},['customer-payment:fresh'],[]],
 ['replaced',{opId:'new',monto:10,motivo:'Abono'},{directResume:'old'},['new'],[]],
 ['same',{opId:'old',monto:10,motivo:'Abono'},{directResume:'old'},['old'],['old']],
 ['new',null,{},['customer-payment:fresh'],['customer-payment:fresh']],
 ['switched',null,{contextoPago:{license:'A'}},[],[]]
];
for(const [mode,src] of [['base',original],['candidate',candidate]])for(const [name,prev,options,red,green] of scenarios)test(mode+' '+name,async()=>{
 const calls=[],saves=[],global={OCI18n:{locale:()=> 'en'},crypto:{randomUUID:()=> 'fresh'}};
 new Function('global','_pagoAutorizarCobro','_pagoMismaSesion','claveAbono','leerReferenciaDurable','guardarReferenciaPagoDurable','_pagoLiberarReferencia','fetch','API',extract(src))(global,()=>{},ctx=>{if(ctx?.license==='A')throw Error('session changed')},id=>id,async(id,type)=>type==='payment'?structuredClone(prev):null,async(key,p)=>{saves.push(p.opId);return {}},async()=>{},async(url,o)=>{const p=JSON.parse(o.body);calls.push(p.opId);return {ok:true,json:async()=>({opId:p.opId,movimientoId:'r'})}},'/api');
 let error;try{await global.ocEnviarAbono('c',10,'Abono',options)}catch(e){error=e;}
 const expected=mode==='base'?red:green;assert.deepEqual(calls,expected);assert.deepEqual(saves,expected);
 if(!expected.length)assert(error);else assert.equal(error,undefined);
 if(mode==='candidate'&&['cleared','replaced'].includes(name))assert.match(error.message,/previous reference changed/);
});
