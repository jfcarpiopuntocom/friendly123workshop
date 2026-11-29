// WORKSHOP ONLY. Apply after v2 and v3. No changes to stock quantities, auth, or writes.
const fs=require('node:fs'),path=require('node:path');
const root=process.argv[2];if(!root)throw Error('Pass workshop checkout path');
const edits={
  "docs/mock-backend.js": [
    [
      "        const est = q.get(\"estado\");\n        if (est) lista = lista.filter((x) => x.estado === est);",
      "        // Effective SIMON overrides before filtering/serialization (local read only).\n        const simon = window.AMG && window.AMG.SimonConfig;\n        if (simon && typeof simon.proyectar === \"function\") {\n          const ov = simon.leer();\n          if (Object.keys(ov.productos || {}).length || Object.keys(ov.perchas || {}).length)\n            lista = lista.map((p) => simon.proyectar(p, ov));\n        }\n        const est = q.get(\"estado\");\n        if (est) lista = lista.filter((x) => x.estado === est);"
    ],
    [
      "  window.__ocMockBackendReady = true;",
      "  window.__ocMockBackendReady = true;\n  window.__ocSimonInlineProjection = true;"
    ]
  ],
  "docs/simon-config.js": [
    [
      "    var args=Array.prototype.slice.call(arguments), parsed, state, ov;",
      "    if (global.__ocSimonInlineProjection === true && !global.OC_PB_CONNECTED) return fetchBase.apply(this,arguments);\n    var args=Array.prototype.slice.call(arguments), parsed, state, ov;"
    ],
    [
      "    leer: leer,\n    fijarProducto:",
      "    leer: leer,\n    proyectar: recalc,\n    fijarProducto:"
    ]
  ]
};
const staged=[];for(const [file,pairs] of Object.entries(edits)){const f=path.join(root,file);let s=fs.readFileSync(f,'utf8');for(const [a,b] of pairs){if(s.split(a).length!==2)throw Error('Expected exact v3 source: '+file);s=s.replace(a,b);}new Function(s);staged.push([f,s]);}for(const [f,s] of staged)fs.writeFileSync(f,s);console.log('v4 overlay applied');
