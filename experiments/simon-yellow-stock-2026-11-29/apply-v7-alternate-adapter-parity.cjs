// Workshop only: apply after overlays v2-v6. Exact v0.9.37 adapter sources; no release.
const patches={
  "server.js": [
    [
      "const data = require(\"./data\");",
      "const data = require(\"./data\");\nconst simonModel = require(\"./docs/core/business-read-model.js\");"
    ],
    [
      "function calcularEstado(p) {\n  const margen = p.precio > 0 ? (p.precio - p.costo) / p.precio : 0;\n  const dias = p.perecible ? diasParaVencer(p.fechaCaducidad) : null;\n\n  let porStock;\n  if (p.stockActual <= 0) porStock = { estado: \"rojo\", mensaje: \"Sin stock — repón cuanto antes\" };\n  else if (p.stockActual <= p.umbralRojo) porStock = { estado: \"rojo\", mensaje: `Quedan ${p.stockActual} — reponer urgente` };\n  else if (p.stockActual <= p.umbralAmarillo) porStock = { estado: \"amarillo\", mensaje: `Quedan ${p.stockActual} — revisar pronto` };\n  else if (margen >= 0.5) porStock = { estado: \"azul\", mensaje: \"Buen margen — impúlsalo esta semana\" };\n  else porStock = { estado: \"verde\", mensaje: \"Stock saludable\" };\n\n  if (dias == null) return { ...porStock, dias };\n\n  let porVencimiento = null;\n  if (dias < 0) porVencimiento = { estado: \"rojo\", mensaje: `Venció hace ${Math.abs(dias)} día${Math.abs(dias) === 1 ? \"\" : \"s\"} — retíralo` };\n  else if (dias <= 3) porVencimiento = { estado: \"rojo\", mensaje: `Vence en ${dias} día${dias === 1 ? \"\" : \"s\"} — véndelo ya` };\n  else if (dias <= 7) porVencimiento = { estado: \"amarillo\", mensaje: `Vence en ${dias} días — véndelo primero` };\n\n  if (!porVencimiento) return { ...porStock, dias };\n  const masGrave = ORDEN_ESTADO[porVencimiento.estado] <= ORDEN_ESTADO[porStock.estado] ? porVencimiento : porStock;\n  return { ...masGrave, dias };\n}",
      "function calcularEstado(p) {\n  const dias = p.perecible ? diasParaVencer(p.fechaCaducidad) : null;\n  const s = simonModel.simonState(p, null, dias, null);\n  const mensajes = {\n    \"inv.stockPending\": \"Stock pendiente de actualizar\",\n    \"alert.noStock\": \"Sin stock — repón cuanto antes\",\n    \"alert.lowRed\": \"Quedan {n} — reponer urgente\",\n    \"alert.lowOrange\": \"Quedan {n} — revisar pronto\",\n    \"alert.healthy\": \"Stock saludable\",\n    \"alert.expiredAgo\": \"Venció hace {n} {unit}\",\n    \"alert.expiresSoon\": \"Vence en {n} {unit} — véndelo ya\",\n    \"alert.expiresWarn\": \"Vence en {n} días — véndelo primero\",\n    \"unit.day\": \"día\", \"unit.days\": \"días\"\n  };\n  const tr = (k, vars = {}) => (mensajes[k] || k).replace(/\\{(\\w+)\\}/g, (match, key) => vars[key] == null ? match : String(vars[key]));\n  const vars = {...s.vars}; if (vars.unit) vars.unit = tr(vars.unit);\n  return {estado:s.estado, mensaje:tr(s.key,vars), dias};\n}"
    ],
    [
      "const ORDEN_ESTADO = { rojo: 0, amarillo: 1, azul: 2, verde: 3 };",
      "const ORDEN_ESTADO = { rojo: 0, naranja: 1, negro: 2, amarillo: 3, verde: 5 };"
    ],
    [
      "e.estado === \"rojo\" || e.estado === \"amarillo\"",
      "e.estado === \"rojo\" || e.estado === \"naranja\""
    ],
    [
      "else if (alertas.some((a) => a.estado === \"amarillo\")) semaforoGeneral = \"amarillo\";",
      "else if (alertas.some((a) => a.estado === \"naranja\")) semaforoGeneral = \"naranja\";"
    ]
  ],
  "docs/pocketbase-client.js": [
    [
      "function estadoDe(p) {\n    const margen = p.precio > 0 ? (p.precio - p.costo) / p.precio : 0;\n    const dias = p.perecible ? diasParaVencer(p.fechaCaducidad) : null;\n    let porStock;\n    if (p.stockActual <= 0)\n      porStock = { estado: \"rojo\", mensaje: \"Sin stock — repon cuanto antes\" };\n    else if (p.stockActual <= p.umbralRojo)\n      porStock = { estado: \"rojo\", mensaje: `Quedan ${p.stockActual} — reponer urgente` };\n    else if (p.stockActual <= p.umbralAmarillo)\n      porStock = { estado: \"amarillo\", mensaje: `Quedan ${p.stockActual} — revisar pronto` };\n    else if (margen >= 0.5)\n      porStock = { estado: \"azul\", mensaje: \"Buen margen — impulsa este producto\" };\n    else\n      porStock = { estado: \"verde\", mensaje: \"Stock saludable\" };\n\n    if (dias == null) return { ...porStock, dias };\n\n    let porVenc = null;\n    if (dias < 0)\n      porVenc = { estado: \"rojo\", mensaje: `Vencio hace ${Math.abs(dias)} dia${Math.abs(dias) === 1 ? \"\" : \"s\"} — retiralo` };\n    else if (dias <= 3)\n      porVenc = { estado: \"rojo\", mensaje: `Vence en ${dias} dia${dias === 1 ? \"\" : \"s\"} — vendelo ya` };\n    else if (dias <= 7)\n      porVenc = { estado: \"amarillo\", mensaje: `Vence en ${dias} dias — vendelo primero` };\n\n    if (!porVenc) return { ...porStock, dias };\n    const masGrave = ORDEN[porVenc.estado] <= ORDEN[porStock.estado] ? porVenc : porStock;\n    return { ...masGrave, dias };\n  }",
      "function estadoDe(p) {\n    const dias = p.perecible ? diasParaVencer(p.fechaCaducidad) : null;\n    const s = window.OCBusinessReadModel.simonState(p, null, dias, null);\n    const mensajes = {\n      \"inv.stockPending\": \"Stock pendiente de actualizar\",\n      \"alert.noStock\": \"Sin stock — repón cuanto antes\",\n      \"alert.lowRed\": \"Quedan {n} — reponer urgente\",\n      \"alert.lowOrange\": \"Quedan {n} — revisar pronto\",\n      \"alert.healthy\": \"Stock saludable\",\n      \"alert.expiredAgo\": \"Venció hace {n} {unit}\",\n      \"alert.expiresSoon\": \"Vence en {n} {unit} — véndelo ya\",\n      \"alert.expiresWarn\": \"Vence en {n} días — véndelo primero\",\n      \"unit.day\": \"día\", \"unit.days\": \"días\"\n    };\n    const tr = (k, vars = {}) => (mensajes[k] || k).replace(/\\{(\\w+)\\}/g, (match, key) => vars[key] == null ? match : String(vars[key]));\n    const translate = typeof window.tf === \"function\" ? window.tf : tr;\n    const vars = {...s.vars}; if (vars.unit) vars.unit = translate(vars.unit);\n    return {estado:s.estado, mensaje:translate(s.key,vars), dias};\n  }"
    ],
    [
      "const ORDEN = { rojo: 0, amarillo: 1, azul: 2, verde: 3 };",
      "const ORDEN = { rojo: 0, naranja: 1, negro: 2, amarillo: 3, verde: 5 };"
    ],
    [
      "e.estado === \"rojo\" || e.estado === \"amarillo\"",
      "e.estado === \"rojo\" || e.estado === \"naranja\""
    ],
    [
      "alertas.some(a => a.estado === \"amarillo\") ? \"amarillo\" : \"verde\"",
      "alertas.some(a => a.estado === \"naranja\") ? \"naranja\" : \"verde\""
    ],
    [
      "if (e.estado === \"verde\") return J([]);",
      "if (![\"rojo\", \"naranja\"].includes(e.estado)) return J([]);"
    ]
  ],
  "data.js": [
    [
      "const loyverse = require(\"./loyverse\");",
      "const loyverse = require(\"./loyverse\");\nconst simonModel = require(\"./docs/core/business-read-model.js\");"
    ],
    [
      "function calcularEstadoSimple(p) {\n  if (p.stockActual <= 0) return \"rojo\";\n  if (p.stockActual <= p.umbralRojo) return \"rojo\";\n  if (p.stockActual <= p.umbralAmarillo) return \"amarillo\";\n  return \"verde\";\n}",
      "function calcularEstadoSimple(p) {\n  return simonModel.stockBand(p).estado;\n}"
    ],
    [
      "if (!p || calcularEstadoSimple(p) === \"verde\") return [];",
      "if (!p || ![\"rojo\", \"naranja\"].includes(calcularEstadoSimple(p))) return [];"
    ]
  ]
};

function run(model,server,pb,serverNew,pbNew,simple,simpleNew){
 const days=x=>x, rank={rojo:0,amarillo:1,azul:2,verde:3};
 const tr=(k,vars)=>k+(vars&&vars.n!==undefined?":"+vars.n:"");
 const make=(s,name)=>new Function("simonModel","window","diasParaVencer","ORDEN_ESTADO","ORDEN",s+"\nreturn "+name+";")(model,{OCBusinessReadModel:model,tf:tr},days,rank,rank);
 const a=[make(server,"calcularEstado"),make(pb,"estadoDe")],b=[make(serverNew,"calcularEstado"),make(pbNew,"estadoDe")];
 const cases=[]; for(const [r,y] of [[0,1],[2,5],[5,15],[1,1],[0.5,1.5],[null,null]])for(const stock of [0,.5,1,1.5,2,3,5,6,8,9,15,30,null,undefined,"6"])for(const cost of [0,50,90,undefined])for(const expiry of [null,-1,3,7,8])cases.push({stockActual:stock,umbralRojo:r,umbralAmarillo:y,precio:100,costo:cost,perecible:expiry!==null,fechaCaducidad:expiry});
 const expected=p=>model.simonState(p,null,p.fechaCaducidad,null).estado;
 let red=0,green=0;for(const p of cases){const e=expected(p);for(const f of a)if(f(p).estado!==e)red++;for(const f of b)if(f(p).estado!==e)green++;}
 const sa=make(simple,"calcularEstadoSimple"),sb=make(simpleNew,"calcularEstadoSimple");let simpleRed=0,simpleGreen=0;for(const p of cases){const e=model.stockBand(p).estado;if(sa(p)!==e)simpleRed++;if(sb(p)!==e)simpleGreen++;}
 const independentlyExpected=[[[2,5,6,null],"amarillo"],[[2,5,8,null],"amarillo"],[[2,5,9,null],"verde"],[[2,5,5,null],"naranja"],[[2,5,2,null],"rojo"],[[2,5,6,7],"naranja"],[[2,5,6,-1],"rojo"],[[2,5,null,null],"naranja"]];
 for(const [[r,y,q,d],expected] of independentlyExpected)for(const f of b){const p={umbralRojo:r,umbralAmarillo:y,stockActual:q,perecible:d!==null,fechaCaducidad:d,precio:100,costo:99};if(f(p).estado!==expected)throw Error("independent oracle "+JSON.stringify(p));}
 if(!red||green||!simpleRed||simpleGreen)throw Error("regression");
 return {adapterComparisons:cases.length*2,adapterBaselineFailures:red,adapterCandidateFailures:green,physicalComparisons:cases.length,physicalBaselineFailures:simpleRed,physicalCandidateFailures:simpleGreen,independentChecks:independentlyExpected.length*2};
}
module.exports={patches,run};
if(require.main===module){const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');const root=process.argv[2];if(!root)throw Error('Pass checkout with v2-v6 applied');const expected={"server.js":"690576c9e1d6b0a2fdc803cb2d6a74f68970dc37","docs/pocketbase-client.js":"88bbc1a69c6ebb919b1ebb3daa544d96ab387531","data.js":"10862ec59284c62fcc203bf571dd0288f86c5da7"};const model=require(path.resolve(root,'docs/core/business-read-model.js'));if(typeof model.simonState!=='function')throw Error('Apply v2-v6 first');const result=run(model,patches['server.js'][1][0],patches['docs/pocketbase-client.js'][0][0],patches['server.js'][1][1],patches['docs/pocketbase-client.js'][0][1],patches['data.js'][1][0],patches['data.js'][1][1]);const staged=[];for(const [f,edits] of Object.entries(patches)){const full=path.join(root,f);let s=fs.readFileSync(full,'utf8');const b=Buffer.from(s);if(crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')!==expected[f])throw Error('Wrong baseline '+f);for(const [a,b] of edits){if(s.split(a).length!==2)throw Error('Nonunique patch '+f);s=s.replace(a,b);}new Function(s);staged.push([full,s]);}if(process.argv.includes('--apply'))for(const [f,s] of staged)fs.writeFileSync(f,s);console.log(JSON.stringify(result,null,2));}
