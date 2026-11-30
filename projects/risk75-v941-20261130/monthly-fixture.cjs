'use strict';
const fs=require('node:fs'),path=require('node:path');
const file=path.join(process.argv[2],'test/commissions-money-ux-browser-v448.test.js');
const src=fs.readFileSync(file,'utf8'),old="      await cargarComisiones();\n      const card",next="      // Current app opens the all-dates, read-only projection. Explicitly enter\n      // the current settlement month before exercising its original editors.\n      const now=new Date();\n      _ocMesComisiones=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');\n      window._ocMesAuto=null;window._ocMesAutoHecho=true;\n      const view=document.getElementById('vista-comisiones');\n      view.hidden=false;view.style.display='block';view.classList.add('activa');\n      await cargarComisiones();\n      cambiarVistaComisiones('rack');\n      const card";
if(src.split(old).length!==2)throw Error('fixture anchor');
fs.writeFileSync(file,src.replace(old,next));
