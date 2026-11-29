// WORKSHOP ONLY. Apply after v5; no business behavior changes. Pinned baseline 9d1f33e3e202e18255cf06b368476cbbfc43da54
const fs=require('node:fs'),path=require('node:path');const root=process.argv[2];if(!root)throw Error('Pass checkout');const file=path.join(root,'docs/mock-backend.js');let s=fs.readFileSync(file,'utf8');const pairs=[
  [
    "  // invalidado por cantidad de ventas (venta/anulacion la cambian siempre).\n  let cacheUltimaVenta = { n: -1, map: null };",
    "  // Invalidate on changes to sale evidence, even when the number of records stays fixed.\n  let cacheUltimaVenta = { n: -1, map: null };\n  function invalidarUltimaVentaMapa() { cacheUltimaVenta = { n: -1, map: null }; }"
  ],
  [
    "    if (cacheUltimaVenta.n !== ventas.length) {\n      const map = {};\n      for (const v of ventasActivas()) { if (!map[v.productoId] || v.fecha > map[v.productoId]) map[v.productoId] = v.fecha; }\n      cacheUltimaVenta = { n: ventas.length, map };",
    "    const licensed = _esNegocioConLicencia();\n    if (cacheUltimaVenta.n !== ventas.length || cacheUltimaVenta.rev !== _localRev || cacheUltimaVenta.licensed !== licensed) {\n      const map = Object.create(null);\n      for (const v of ventasActivas()) { if (!map[v.productoId] || v.fecha > map[v.productoId]) map[v.productoId] = v.fecha; }\n      cacheUltimaVenta = { n: ventas.length, rev: _localRev, licensed, map };"
  ],
  [
    "    if (Array.isArray(remoto.ventas)) {\n      // FIX v293",
    "    if (Array.isArray(remoto.ventas)) {\n      invalidarUltimaVentaMapa();\n      // FIX v293"
  ],
  [
    "        venta.anulada = true; venta.rev = _revNueva();",
    "        venta.anulada = true; venta.rev = _revNueva();\n        invalidarUltimaVentaMapa();"
  ],
  [
    "          Object.assign(venta, _ventaAntesDeAnular);",
    "          Object.assign(venta, _ventaAntesDeAnular);\n          invalidarUltimaVentaMapa();"
  ],
  [
    "          venta.anulada = true; venta.canceladaExPostEn = new Date().toISOString(); venta.rev = _revNueva();",
    "          venta.anulada = true; venta.canceladaExPostEn = new Date().toISOString(); venta.rev = _revNueva();\n          invalidarUltimaVentaMapa();"
  ],
  [
    "            Object.assign(venta, ventaAnterior);",
    "            Object.assign(venta, ventaAnterior);\n            invalidarUltimaVentaMapa();"
  ]
];
for(const [a,b] of pairs){if(s.split(a).length!==2)throw Error('Expected exact source: '+a);s=s.replace(a,b);}new Function(s);fs.writeFileSync(file,s);console.log('v6 cache overlay applied');
