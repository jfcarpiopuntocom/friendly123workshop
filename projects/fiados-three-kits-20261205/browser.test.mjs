import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium,webkit}=createRequire(path.join(path.resolve(process.env.PRODUCT_DIR),'package.json'))('playwright');
const origin='https://kits.synthetic.test',dist=path.resolve('dist');
const report=JSON.parse(await readFile(path.join(dist,'size-report.json'),'utf8'));
const initial=report.files.filter(f=>f.initial).map(f=>'/'+f.path.replace(/^dist\//,'')).sort();
for(const [name,engine] of Object.entries({chromium,webkit}))test(name+' lazy chunks, local contact and durable custody',{timeout:120000},async()=>{
 let browser;
 try{
  browser=await engine.launch();const ctx=await browser.newContext(),seen=[];
  await ctx.route('**/*',async r=>{
   const url=new URL(r.request().url());
   if(url.origin!==origin)return r.abort();
   if(url.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Isolated kits</title>'});
   const f=path.resolve(dist,'.'+url.pathname);
   if(!f.startsWith(dist+path.sep)||!f.endsWith('.js'))return r.abort();
   seen.push(url.pathname);return r.fulfill({contentType:'text/javascript',body:await readFile(f)});
  });
  async function open(){const p=await ctx.newPage();await p.goto(origin);await p.evaluate(async()=>{window.kits=await import('/entry.js')});return p;}
  let a=await open();assert.deepEqual([...seen].sort(),initial);
  assert.equal(await a.evaluate(async()=>{try{await kits.contactPrint();return false;}catch{return true;}}),true);
  assert.deepEqual([...seen].sort(),initial);
  await a.evaluate(()=>kits.unlockFixture());
  const result=await a.evaluate(async()=>{
   const m=await kits.money(),c=await kits.calendar(),p=await kits.contactPrint();
   const html=p.printSafe('<p onclick="alert(1)">Receipt <strong>5</strong></p><img src=x onerror=alert(1)><script>alert(1)</script><a href="javascript:alert(1)">bad</a>');
   const doc=new DOMParser().parseFromString(html,'text/html');
   let invalid=false;try{p.whatsappLink('hello 2025550123','US','x');}catch{invalid=true;}
   return {installments:m.installments(100,3),date:c.businessDate(Date.UTC(2026,11,6,4,59)),ec:p.whatsappLink('0991234567','EC','Pago $5'),us:p.whatsappLink('2025550123','US','Test'),invalid,html,unsafe:!!doc.querySelector('script,img,[onclick],[onerror],[href]'),id:m.newOpId()};
  });
  assert.deepEqual(result.installments,[33,33,34]);assert.equal(result.date,'2026-12-05');assert.equal(result.ec,'https://wa.me/593991234567?text=Pago%20%245');assert.equal(result.us,'https://wa.me/12025550123?text=Test');assert.equal(result.invalid,true);assert.equal(result.unsafe,false);assert.match(result.html,/<strong>5<\/strong>/);assert.match(result.id,/^[0-9a-f-]{14}7/);
  assert.ok(seen.some(x=>x.startsWith('/chunks/')));
  const b=await open();await b.evaluate(()=>kits.unlockFixture());
  const command={license:'SYNTHETIC',opId:'payment:one',amountCents:500};
  async function dispatch(page,cmd){return page.evaluate(async cmd=>{const {claimIdb,createCustody}=await kits.custody();let calls=0;const run=createCustody({claim:claimIdb(),send:async()=>{calls++;return {status:403};}});const result=await run(cmd);return {calls,result};},cmd);}
  const pair=await Promise.all([dispatch(a,command),dispatch(b,command)]);
  assert.equal(pair.reduce((n,x)=>n+x.calls,0),1);assert.ok(pair.every(x=>x.result.state==='pending'&&!x.result.fallbackLegacy));
  await a.close();a=await open();await a.evaluate(()=>kits.unlockFixture());
  assert.deepEqual(await dispatch(a,command),{calls:0,result:{state:'pending',fallbackLegacy:false}});
  assert.deepEqual(await dispatch(a,{...command,amountCents:600}),{calls:0,result:{state:'conflict',fallbackLegacy:false}});
  await ctx.close();
 }finally{if(browser)await browser.close();}
});
