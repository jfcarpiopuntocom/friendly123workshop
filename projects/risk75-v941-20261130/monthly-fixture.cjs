'use strict';
const fs=require('node:fs'),path=require('node:path');
const file=path.join(process.argv[2],'test/commissions-money-ux-browser-v448.test.js');
const src=fs.readFileSync(file,'utf8'),old="      await cargarComisiones();\n      const card",next="      // Current app opens the all-dates, read-only projection. Explicitly enter\n      // the current settlement month before exercising its original editors.\n      const now=new Date();\n      _ocMesComisiones=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');\n      window._ocMesAuto=null;window._ocMesAutoHecho=true;\n      const view=document.getElementById('vista-comisiones');\n      view.hidden=false;view.style.display='block';view.classList.add('activa');\n      await cargarComisiones();\n      cambiarVistaComisiones('rack');\n      const card";
if(src.split(old).length!==2)throw Error('fixture anchor');
let result=src.replace(old,next);
function exact(a,b){if(result.split(a).length!==2)throw Error('assertion anchor '+a);result=result.replace(a,b);}
exact('assert.match(result.text, /Earned/);','assert.match(result.text, /Earned/i);');
exact('assert.match(result.text, /Paid/);','assert.match(result.text, /Paid/i);');
exact('assert.match(result.text, /Still due/);','assert.match(result.text, /Still due/i);');
exact('assert.match(result.payText, /Record .* payment/);','assert.match(result.payText, /Record .* payment/i);');
exact('assert.match(result.text, /partially paid/i);','assert.match(result.text, /partially paid/i);\n    assert.match(result.text, /EARNED\\s+\\$40\\.00/i);\n    assert.match(result.text, /PAID\\s+\\$15\\.00/i);\n    assert.match(result.text, /STILL DUE\\s+\\$25\\.00/i);');
fs.writeFileSync(file,result);

