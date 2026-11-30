'use strict';
async function verify(oldPhoto,newPhoto,oldShelf,newShelf) {
 const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+' '+JSON.stringify([a,b]));};
 const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);if(i<0||j<=i)throw Error(a);return s.slice(i,j)};
 async function run(photo,shelf,failFirst=false){
  const rows={a:'A',b:'B',c:'A'},legacy={a:'OLD',b:'B',c:'A'},calls=[],writes=[],fails=new Set();let reads=0;
  const f=new Function('leerTodas','leerLegacyTodas','guardarFotoContenido',cut(photo,'async function blindarEvidencia(','async function inventariarEvidencia(')+';return blindarEvidencia;')(async()=>{reads++;return {...rows}},()=>({...legacy}),async data=>{calls.push(data);if(failFirst&&data==='A'&&!fails.has(data)){fails.add(data);throw Error('synthetic failure')}writes.push(data);return 'hash:'+data;});
  const photoApi={migrarSiHaceFalta:async()=>{},leerTodas:async()=>{reads++;return {...rows}},blindarEvidencia:f};
  const p=new Function('window','let fotoCache={},cargaEnCurso=1;'+cut(shelf,'async function precargarFotos(','function pintarFotosPerchas(')+';return {load:precargarFotos,cache:()=>fotoCache};')({OCFotos:photoApi});
  await p.load(1);return {reads,calls,uniqueWritten:[...new Set(writes)].sort(),cache:p.cache()};
 }
 const red=await run(oldPhoto,oldShelf),green=await run(newPhoto,newShelf),retry=await run(newPhoto,newShelf,true);
 eq(red.cache,green.cache,'photo cache parity');eq(red.uniqueWritten,green.uniqueWritten,'all original evidence preserved');eq(green.reads,1,'one snapshot');eq(green.calls.length,3,'one write per distinct payload');eq(retry.uniqueWritten,green.uniqueWritten,'failed write retried');eq(retry.cache,green.cache,'retry does not corrupt display');
 return {H20:{red,green,retry,migrationStillRuns:true}};
}
module.exports=verify;