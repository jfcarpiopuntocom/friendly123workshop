'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
function validatedReversalNet(hs,month,RM,zone){
  const receipts=new Map(),byId=new Map(),reversals=new Map(),reversed=new Map();
  function invalid(){throw Error('Unverified payment reversal');}
  function data(h){return h.datos&&h.datos.payload?h.datos.payload:h.datos||{};}
  function row(h){
    const d=data(h),amount=RM.number(d.monto),ts=RM.number(h.ts);
    const cents=amount===null?NaN:Math.round(amount*100);
    if(!Number.isSafeInteger(cents)||cents<=0||amount!==cents/100||ts===null||!d.clienteId||!h.id)invalid();
    const day=RM.day(new Date(ts).toISOString(),zone);
    if(!day)invalid();
    return {id:String(h.id),op:d.opId?String(d.opId):'',client:String(d.clienteId),cents,day,ts,motive:String(d.motivo||''),method:String(d.metodoPago||''),target:String(d.abonoId||'')};
  }
  for(const h of hs){
    if(!h||h.tipo!=='cartera_abono')continue;
    const r=row(h),key=r.op?'op:'+r.op:'fact:'+r.id;
    const sig=JSON.stringify([r.client,r.cents,r.day.slice(0,7),r.motive,r.method]);
    const old=receipts.get(key);
    if(old&&old.sig!==sig)invalid();
    if(byId.has(r.id)&&byId.get(r.id)!==key)invalid();
    byId.set(r.id,key);
    if(!old)receipts.set(key,{...r,sig});
    else if(r.ts<old.ts)old.ts=r.ts;
  }
  let net=0;
  for(const h of hs){
    if(!h||h.tipo!=='cartera_reverso_abono')continue;
    const r=row(h),key=byId.get(r.target),original=receipts.get(key);
    if(!r.op||!original||r.client!==original.client||r.cents!==original.cents||r.ts<original.ts||(r.method&&original.method&&r.method!==original.method))invalid();
    const sig=JSON.stringify([key,r.client,r.cents,r.day,r.motive,r.method]);
    if(reversals.has(r.op)){if(reversals.get(r.op)!==sig)invalid();continue;}
    reversals.set(r.op,sig);
    if(reversed.has(key))invalid();
    reversed.set(key,r.op);
    if(r.day.slice(0,7)===month&&!/\[(for|exp):/.test(original.motive))net-=r.cents;
    if(!Number.isSafeInteger(net))invalid();
  }
  return net;
}
function transform(src){
  const anchor='        var totalRec = centsVentas + centsAbonos;';
  assert.equal(src.split(anchor).length,2);
  return src.replace(anchor,'        if (hs.some(function(h){return h && h.tipo === "cartera_reverso_abono";})) {\n          centsAbonos += ('+validatedReversalNet.toString()+')(hs, month, RM, zone);\n        }\n'+anchor);
}
module.exports={transform,validatedReversalNet};
if(require.main===module){
  const root=path.resolve(process.env.PRODUCT_DIR);
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),'af89574ff9c12139bb8e3db4ede6276672cf4d49');
  const src=fs.readFileSync(path.join(root,'src/dashboard/dashboard-main.js'),'utf8');
  const RM=require(path.join(root,'docs/core/business-read-model.js'));
  const pay={id:'p',tipo:'cartera_abono',ts:Date.parse('2026-12-06T17:00:00Z'),datos:{clienteId:'c',opId:'p-op',monto:20,metodoPago:'efectivo'}};
  const rev={id:'r',tipo:'cartera_reverso_abono',ts:Date.parse('2026-12-07T17:00:00Z'),datos:{clienteId:'c',opId:'r-op',abonoId:'p',monto:20,metodoPago:'efectivo',motivo:'test'}};
  function read(code,facts,now='2026-12-07T17:00:00Z'){
    const start=code.indexOf('function resumenFinancieroMesDashboard()'),end=code.indexOf('function pintarHubFinanzas',start);
    assert.ok(start>=0&&end>start);
    const date=class extends Date{constructor(v){super(v===undefined?now:v);}};
    const data={ventas:[],gastos:[],ajustesComision:[],hechosFinancieros:facts,cobertura:{ventas:true,gastos:true,ajustesComision:true,finanzasCoherentes:true,hechosFinancieros:true}};
    const before=JSON.stringify(facts);
    const r=new Function('window','datos','Date',code.slice(start,end)+'\nreturn resumenFinancieroMesDashboard();')({OCBusinessReadModel:RM,OCSalesAudit:{dayOf:()=>{throw Error('unexpected sale');}}},data,date).recibidoMes;
    assert.equal(JSON.stringify(facts),before);return r;
  }
  test('RED exact production ignores reversal',()=>assert.equal(read(src,[pay,rev]),20));
  test('GREEN validated complete reversal, aliases, replay and permutations',()=>{
    const c=transform(src);
    for(const hs of [[pay,rev],[rev,pay],[pay,rev,{...rev,id:'r2'}],[pay,{...pay,id:'p2'},{...rev,datos:{...rev.datos,abonoId:'p2'}}]])assert.equal(read(c,hs),0);
    assert.equal(read(c,[pay]),20);
  });
  test('GREEN period of reversal is preserved, not retroactive',()=>{
    const c=transform(src),p={...pay,ts:Date.parse('2026-11-30T17:00:00Z')};
    assert.equal(read(c,[p,rev],'2026-11-30T17:00:00Z'),20);
    assert.equal(read(c,[p,rev]),-20);
  });
  test('GREEN ambiguous reversal gives unavailable not misleading money',()=>{
    const c=transform(src);
    for(const hs of [[rev],[pay,{...rev,datos:{...rev.datos,monto:10}}],[pay,{...rev,datos:{...rev.datos,clienteId:'other'}}],[pay,rev,{...rev,id:'r2',datos:{...rev.datos,opId:'other'}}],[pay,rev,{...rev,id:'r2',datos:{...rev.datos,monto:19}}]])assert.equal(read(c,hs),null);
  });
  test('GREEN non-cash original remains excluded',()=>{
    assert.equal(read(transform(src),[{...pay,datos:{...pay.datos,motivo:'[for:x]'}},rev]),0);
  });
}
