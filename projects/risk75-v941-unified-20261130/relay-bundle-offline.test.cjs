'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {chromium,webkit}=require('playwright');
for(const [name,engine] of Object.entries({chromium,webkit}))test(name+' actual served relay bundle: route and authorization fail closed offline',async()=>{
 const browser=await engine.launch({headless:true});
 try{
  const page=await browser.newPage(),calls=[],unexpected=[],ws=[];
  await page.routeWebSocket('**/*',socket=>{ws.push(socket.url());socket.close()});
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.href==='https://offline.example.test/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Offline fixture</title>'});
   if(url.origin==='https://abcdefghijklmnopqrst.supabase.co'&&url.pathname.startsWith('/rest/v1/rpc/')){
    const name=url.pathname.split('/').at(-1),body=req.postDataJSON();calls.push({name,body});
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST, OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(name==='f123_relay_route')return route.fulfill({json:{mode:body.p_room==='a'.repeat(40)?'legacy':'supabase'},headers});
    if(name==='f123_relay_has_topic')return route.fulfill({json:false,headers});
   }
   unexpected.push(req.url());return route.abort();
  });
  await page.goto('https://offline.example.test/');
  await page.addScriptTag({path:path.resolve('docs/vendor/supabase-relay.min.js')});
  const result=await page.evaluate(async()=>{
   const prefix='wss://friendly123-sync-relay.jfcarpio.workers.dev/sala/';
   const close=id=>new Promise((resolve,reject)=>{const s=window.F123Relay.connect(prefix+id);s.onopen=()=>reject(Error('unexpected open'));s.onclose=e=>resolve({code:e.code,state:s.readyState});});
   return {limit:window.F123Relay.ckptFrameBytes,legacy:await close('a'.repeat(40)),denied:await close('b'.repeat(40)+'-y')};
  });
  assert.deepEqual(result,{limit:786432,legacy:{code:1013,state:3},denied:{code:1008,state:3}});
  assert.deepEqual(calls.filter(x=>x.body).map(x=>x.name),['f123_relay_route','f123_relay_route','f123_relay_has_topic']);
  assert.equal(calls.find(x=>x.name==='f123_relay_has_topic').body.p_topic,'friendly:'+'b'.repeat(40)+'-y');
  assert.deepEqual(unexpected,[]);assert.deepEqual(ws,[]);
 }finally{await browser.close()}
});
