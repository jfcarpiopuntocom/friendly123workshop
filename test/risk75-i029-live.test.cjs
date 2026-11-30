'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const rm=require('../docs/core/business-read-model.js'),R=require('../docs/core/finance-report.js');
const oldSource=require('node:child_process').execFileSync('git',['show','79aaee88331740afe04ec864c8b04f3b25335fd9:docs/core/finance-report.js'],{encoding:'utf8'});
const O=new Function('module','globalThis','require',oldSource+';return module.exports')({exports:{}},{},()=>rm);
const a={id:'s',fechaLocal:'2026-11-30',fecha:'2026-11-30T15:00:00Z',productoId:'a',cantidad:1,precioUnit:35,costoUnit:5,noCommission:true};
const b={...a,productoId:'b',precioUnit:10};
const period={from:'2026-11-01',to:'2026-11-30'};
const input=sales=>({sales,period,zone:'America/Guayaquil'});
test('I029 exact base order dependence and candidate unknown in both permutations',()=>{
 assert.equal(O.earnings(input([a,b]))[0].netCents,3500);
 assert.equal(O.earnings(input([b,a]))[0].netCents,1000);
 for(const sales of [[a,b],[b,a]]){const rows=R.earnings(input(sales));assert.equal(rows.length,3);for(const row of rows)for(const k of ['units','netCents','costCents','commissionCents','profitCents','marginPct','salesWithoutCost'])assert.equal(row[k],null)}
});
test('I029 conflict across period and ordinary exact replay',()=>{
 assert.equal(R.earnings(input([a,{...b,fechaLocal:'2026-10-01'}]))[0].netCents,null);
 assert.deepEqual(R.earnings(input([a,a])),R.earnings(input([a])));
});
test('I029 real worker source preserves unknown and dashboard monetary adapter preserves null',()=>{
 let posted;const ctx=vm.createContext({postMessage:x=>posted=x,self:null});ctx.self=ctx;ctx.importScripts=(...paths)=>{for(const p of paths)vm.runInContext(fs.readFileSync('docs/'+p.replace(/^\.\//,''),'utf8'),ctx)};
 vm.runInContext(fs.readFileSync('docs/finance-report-worker.js','utf8'),ctx);
 ctx.onmessage({data:{input:input([a,b]),earningsBy:'product'}});
 assert.ok(posted&&!posted.error);assert.equal(posted.rows[0].netCents,null);
 const dash=fs.readFileSync('src/dashboard/dashboard-main.js','utf8');const line=dash.split('\n').find(s=>s.includes('function aDolaresD3('));const convert=new Function(line+';return aDolaresD3')();
 for(const row of posted.rows)assert.equal(convert(row.netCents),null);
 assert.equal(convert(0),0);
});
test('I029 2000 ordinary histories preserve full projection',()=>{
 for(let i=0;i<2000;i++){const sales=Array.from({length:1+i%13},(_,j)=>({...a,id:'s'+j,productoId:'p'+j%4,precioUnit:(i+j+1)/100,devuelta:(i+j)%7===0,fechaDevolucion:'2026-11-30'}));if(i%2)sales.push({...sales[0]});assert.deepEqual(R.earnings(input(sales)),O.earnings(input(sales)))}
});
