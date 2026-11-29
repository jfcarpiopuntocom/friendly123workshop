// Workshop test of actual wrapper snippets using mocked transport/URL/Response.
const wrapper="  // Envolver el fetch YA parcheado por mock-backend (este script carga después).\n  var fetchBase = global.fetch;\n  global.fetch = function (input, opts) {\n    var url = typeof input === \"string\" ? input : (input && input.url) || \"\";\n    var esProductos = url.indexOf(\"/api/productos\") !== -1 && (!opts || !opts.method || opts.method === \"GET\");\n    var res = fetchBase.apply(this, arguments);\n    if (!esProductos) return res;\n    return res.then(function (r) {\n      try {\n        var ov = leer();\n        var hayOv = Object.keys(ov.productos || {}).length || Object.keys(ov.perchas || {}).length;\n        if (!hayOv || !r || !r.ok) return r;\n        return r.clone().json().then(function (data) {\n          if (!Array.isArray(data)) return r;\n          var out = data.map(function (p) { return recalc(p, ov); });\n          return new Response(JSON.stringify(out), { status: 200, headers: { \"Content-Type\": \"application/json\" } });\n        }).catch(function () { return r; });\n      } catch (_) { return r; }\n    });\n  };",newWrap="  // Apply user-specific classification before filtering the inventory list.\n  var fetchBase = global.fetch;\n  global.fetch = function (input, opts) {\n    var args=Array.prototype.slice.call(arguments), parsed, state, ov;\n    try {\n      if(typeof input !== \"string\" || (opts && opts.method && String(opts.method).toUpperCase() !== \"GET\")) return fetchBase.apply(this,args);\n      parsed=new URL(input,global.location.origin);\n      if(parsed.origin!==global.location.origin || parsed.pathname!==\"/api/productos\") return fetchBase.apply(this,args);\n      ov=leer();\n      if(!Object.keys(ov.productos||{}).length && !Object.keys(ov.perchas||{}).length) return fetchBase.apply(this,args);\n      state=parsed.searchParams.get(\"estado\");\n      if(state){parsed.searchParams.delete(\"estado\");args[0]=parsed.pathname+parsed.search;}\n    } catch (_) { return fetchBase.apply(this,arguments); }\n    return fetchBase.apply(this,args).then(function(r){\n      if(!r || !r.ok) return r;\n      return r.clone().json().then(function(data){\n        if(!Array.isArray(data)) throw Error(\"Invalid inventory response\");\n        var out=data.map(function(p){return recalc(p,ov);});\n        if(state)out=out.filter(function(p){return p.estado===state;});\n        out.sort(function(a,b){return ORDEN[a.estado]-ORDEN[b.estado]||String(a.nombre||\"\").localeCompare(String(b.nombre||\"\"),\"es\");});\n        return new Response(JSON.stringify(out),{status:r.status,headers:{\"Content-Type\":\"application/json\"}});\n      }).catch(function(){ if(state) return fetchBase.call(global,input,opts); return r; });\n    });\n  };";

// Real wrapper source with injected transport and minimal URL/Response stand-ins.
// Browser/Node native URL and Response are not available in this evaluator.
class URLStub{
 constructor(input,origin){let raw=input.startsWith(origin)?input.slice(origin.length):input;if(!raw.startsWith("/"))throw Error("unsupported fixture");this.origin=origin;let [path,q=""]=raw.split("?");this.pathname=path;const map=new Map(q.split("&").filter(Boolean).map(x=>x.split("=")));this.searchParams={get:k=>map.get(k)||null,delete:k=>map.delete(k)};Object.defineProperty(this,"search",{get:()=>map.size?"?"+[...map].map(a=>a.join("=")).join("&"):""});}
}
class ResponseStub{constructor(body,opts={}){this.body=body;this.status=opts.status||200;this.ok=this.status>=200&&this.status<300;}clone(){return new ResponseStub(this.body,{status:this.status});}async json(){return JSON.parse(this.body);}}
async function testWrapper(code,calc){
 let calls=[],data=[{id:"a",nombre:"A",estado:"negro"},{id:"b",nombre:"B",estado:"amarillo"}];
 let ov={productos:{a:{diasDormido:180},b:{diasDormido:10}}};
 let global={location:{origin:"https://test.invalid"},fetch:async function(url){calls.push(url);let state=new URLStub(url,this.location.origin).searchParams.get("estado");return new ResponseStub(JSON.stringify(state?data.filter(p=>p.estado===state):data));}};
 const recalc=(p)=>({...p,estado:p.id==="a"?"amarillo":"negro"});
 new Function("global","leer","recalc","URL","Response","ORDEN",code)(global,()=>ov,recalc,URLStub,ResponseStub,{rojo:0,naranja:1,negro:2,amarillo:3,verde:4});
 let out=[];
 for(const [state,id] of [["amarillo","a"],["negro","b"]]){
 let result=await (await global.fetch("/api/productos?ubicacionId=u&estado="+state+"&soloArchivados=1")).json();
 out.push(result.length===1&&result[0].id===id&&result[0].estado===state);
 }
 const all=await(await global.fetch("/api/productos?ubicacionId=u")).json();out.push(all[0].id==="b"&&all[1].id==="a");
 ov={productos:{},perchas:{}};let result=await(await global.fetch("/api/productos?estado=amarillo")).json();out.push(result.length===1&&result[0].id==="b");
 return {pass:out.filter(Boolean).length,total:out.length,calls};
}

Promise.all([testWrapper(wrapper),testWrapper(newWrap)]).then(([before,after])=>{console.log({before,after});if(before.pass===before.total||after.pass!==after.total)process.exitCode=1;});
