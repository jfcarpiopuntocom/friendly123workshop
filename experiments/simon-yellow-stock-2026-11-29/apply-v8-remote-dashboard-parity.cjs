// WORKSHOP ONLY: after v2-v7. Legacy remote dashboard read projection; no transport changes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const changes=[
  [
    "    datos.productos = (datos.productos || []).map(function(p){return Object.assign({},p,{stockActual:window.OCBusinessReadModel.stock(p).units,fechaCaducidad:window.OCBusinessReadModel.expiry(p)});});",
    "    datos.productos = (datos.productos || []).map(proyectarSimonRemoto);"
  ],
  [
    "  function ventaEsDeCliente(v, c) {",
    "  // Remote snapshots can originate from an older, margin-based SIMON sender.\n  // Normalize only the read projection. Never relax a received urgent/dormant alert.\n  function proyectarSimonRemoto(p) {\n    var model=window.OCBusinessReadModel, stock=model.stock(p);\n    var estado=p.estado, band=model.stockBand(p).estado;\n    var rank={rojo:0,naranja:1,negro:2,amarillo:3,verde:4};\n    var r=model.number(p.umbralRojo), a=model.number(p.umbralAmarillo);\n    var knownLimits=r!==null&&a!==null&&r<=a;\n    var alert=estado===\"rojo\"||estado===\"naranja\"||estado===\"negro\";\n    if(!stock.known) estado=estado===\"rojo\"||estado===\"naranja\"?estado:\"\";\n    else if(stock.units===0) estado=\"rojo\";\n    else if(alert) estado=rank[band]<rank[estado]?band:estado;\n    else if(knownLimits) estado=band;\n    else if(r!==null&&stock.units<=r) estado=\"rojo\";\n    else if(a!==null&&stock.units<=a) estado=\"naranja\";\n    else estado=\"\";\n    return Object.assign({},p,{stockActual:stock.units,fechaCaducidad:model.expiry(p),estado:estado});\n  }\n  function ventaEsDeCliente(v, c) {"
  ]
];
const fixtures=[
  [
    {
      "stockActual": 6,
      "umbralRojo": 2,
      "umbralAmarillo": 5,
      "estado": "verde",
      "precio": 100,
      "costo": 80
    },
    "amarillo"
  ],
  [
    {
      "stockActual": 12,
      "umbralRojo": 2,
      "umbralAmarillo": 5,
      "estado": "amarillo",
      "precio": 100,
      "costo": 0
    },
    "verde"
  ],
  [
    {
      "stockActual": 4,
      "umbralRojo": 2,
      "umbralAmarillo": 5,
      "estado": "amarillo"
    },
    "naranja"
  ],
  [
    {
      "stockActual": 1,
      "umbralRojo": 2,
      "umbralAmarillo": 5,
      "estado": "negro"
    },
    "rojo"
  ],
  [
    {
      "stockActual": 6,
      "umbralRojo": 2,
      "umbralAmarillo": 5,
      "estado": "rojo",
      "perecible": true,
      "fechaCaducidad": "2026-11-01"
    },
    "rojo"
  ],
  [
    {
      "stockActual": 20,
      "umbralRojo": 2,
      "umbralAmarillo": 5,
      "estado": "naranja"
    },
    "naranja"
  ],
  [
    {
      "stockActual": 20,
      "umbralRojo": 2,
      "umbralAmarillo": 5,
      "estado": "negro"
    },
    "negro"
  ],
  [
    {
      "stockActual": 20,
      "estado": "amarillo"
    },
    ""
  ],
  [
    {
      "stockActual": 20,
      "estado": "verde"
    },
    ""
  ],
  [
    {
      "stockActual": null,
      "estado": "amarillo",
      "umbralRojo": 2,
      "umbralAmarillo": 5
    },
    ""
  ],
  [
    {
      "stockActual": null,
      "estado": "rojo"
    },
    "rojo"
  ],
  [
    {
      "stockActual": 0,
      "estado": "verde"
    },
    "rojo"
  ],
  [
    {
      "stockActual": 0.5,
      "umbralRojo": 0,
      "umbralAmarillo": 0.25,
      "estado": "dorado"
    },
    "amarillo"
  ],
  [
    {
      "stockActual": 1,
      "umbralRojo": 0,
      "umbralAmarillo": 0,
      "estado": "azul"
    },
    "verde"
  ],
  [
    {
      "stockActual": 6,
      "umbralRojo": 5,
      "umbralAmarillo": 2,
      "estado": "amarillo"
    },
    ""
  ],
  [
    {
      "stockActual": 1,
      "umbralRojo": 2,
      "estado": "verde"
    },
    "rojo"
  ],
  [
    {
      "stockActual": 3,
      "umbralAmarillo": 5,
      "estado": "verde"
    },
    "naranja"
  ]
];
const modelSource="/* Shared read-only inventory projection. An absent quantity/cost is not zero.\n   No storage, network, UI or clock; callers provide complete records. */\n(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.OCBusinessReadModel=api;})(globalThis,function(){\n 'use strict';\n function finite(v){return (typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=Number.MAX_SAFE_INTEGER?Number(v):null;}\n function stock(p){const units=finite(p&&p.stockActual);return {known:units!==null,units};}\n function stockBand(p){\n  const s=stock(p),r=finite(p&&p.umbralRojo),a=finite(p&&p.umbralAmarillo);\n  if(!s.known)return {estado:\"naranja\",nivel:1,key:\"inv.stockPending\"};\n  if(s.units===0)return {estado:\"rojo\",nivel:3,key:\"alert.noStock\"};\n  if(r!==null&&s.units<=r)return {estado:\"rojo\",nivel:s.units<=Math.ceil(r/2)?2:1,key:\"alert.lowRed\"};\n  if(a!==null&&s.units<=a)return {estado:\"naranja\",nivel:r!==null&&s.units-r<=1?3:r!==null&&s.units-r<=3?2:1,key:\"alert.lowOrange\"};\n  if(r!==null&&a!==null&&a>r&&s.units<=a+(a-r))return {estado:\"amarillo\",nivel:1,key:\"alert.healthy\"};\n  return {estado:\"verde\",nivel:s.units>=15?3:s.units>=7?2:1,key:\"alert.healthy\"};\n }\n function inventory(products){let units=0,valueCents=0,unknownStock=0,unknownCost=0;\n  for(const p of products||[]){const s=stock(p),cost=finite(p&&p.costo);if(!s.known){unknownStock++;continue;}units+=s.units;\n   if(cost===null){unknownCost++;continue;}const c=Math.round(cost*s.units*100);if(!Number.isSafeInteger(c)){unknownCost++;continue;}valueCents+=c;\n  }\n  return {units:unknownStock||!Number.isFinite(units)||units>Number.MAX_SAFE_INTEGER?null:units,valueCents:unknownStock||unknownCost||!Number.isSafeInteger(valueCents)?null:valueCents,unknownStock,unknownCost};\n }\n function expiry(p){if(!p||!p.perecible)return null;const date=String(p.fechaCaducidad||''),m=/^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(date);if(!m)return null;\n  const d=new Date(Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3])));return d.getUTCFullYear()===Number(m[1])&&d.getUTCMonth()===Number(m[2])-1&&d.getUTCDate()===Number(m[3])?date:null;\n }\n // Constructing Intl.DateTimeFormat once for EACH historical sale during\n // Today's dashboard costs CPU and allocations on Chromium/Opera Air.\n // Reuse at most eight formatters; changing zone retains exact date semantics.\n const dayFormatters=new Map();\n function day(value,zone){\n  if(/^\\d{4}-\\d{2}-\\d{2}$/.test(String(value||'')))return expiry({perecible:true,fechaCaducidad:value})||'';\n  const ms=Date.parse(value);if(!Number.isFinite(ms))return '';\n  try{\n   const tz=zone||'America/Guayaquil';let formatter=dayFormatters.get(tz);\n   if(!formatter){formatter=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'});if(dayFormatters.size>=8)dayFormatters.clear();dayFormatters.set(tz,formatter);}\n   const parts=formatter.formatToParts(new Date(ms));const get=k=>parts.find(p=>p.type===k).value;\n   return get('year')+'-'+get('month')+'-'+get('day');\n  }catch(_){return '';}\n }\n function margin(p){const price=finite(p&&p.precio),cost=finite(p&&p.costo);return price===null||cost===null?null:Math.round((price-cost)*100)/100;}\n function quantity(v){const n=finite(v);return n!==null&&n>0?n:null;}\n function sum(values){let n=0;for(const v of values||[]){if(typeof v!=='number'||!Number.isFinite(v))return null;n+=v;if(!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER)return null;}return n;}\n function daily(sales,date,zone){\n  let count=0;const seen=new Set();\n  for(const v of sales||[]){if(!v||v.anulada||v.borrado)continue;if(v.id&&seen.has(String(v.id)))continue;if(v.id)seen.add(String(v.id));\n   if(day(v.fechaLocal||v.fecha,zone)===date)count++;\n  }\n  const r=businessResult({sales,period:{from:date,to:date},zone});\n  return {entra:r.netCents===null?null:r.netCents/100,sale:r.costCents===null?null:r.costCents/100,gananciaHoy:r.netCents===null||r.costCents===null?null:(r.netCents-r.costCents)/100,ventasCount:count};\n }\n // Read-only period projection: returns belong to their recorded return day.\n // Missing reversal dates or costs make the result explicitly incomplete.\n function monthly(sales,expenses,month,zone){\n  const out={salesCents:0,returnedCents:0,netCents:0,costCents:0,expensesCents:0,marginCents:0,marginLessExpensesCents:0,rows:[],expenses:[],undatedReturns:0,undatedExpenses:0,unassignedExpenses:[],invalid:0};\n  const seen=new Set();\n  for(const v of sales||[]){if(!v||v.borrado||v.anulada)continue;if(v.id&&seen.has(String(v.id)))continue;if(v.id)seen.add(String(v.id));\n   const units=finite(v.cantidad),price=finite(v.precioUnit),cost=finite(v.costoUnit),original=day(v.fechaLocal||v.fecha,zone);\n   const returnDay=v.devuelta?day(v.fechaDevolucion,zone):'';\n   if(original&&original.slice(0,7)!==month&&(!v.devuelta||returnDay&&returnDay.slice(0,7)!==month))continue;\n   if(units===null||units<=0||price===null||!original){out.invalid++;continue;}\n   const amounts=saleAmounts(v),amount=amounts.revenueCents,c=amounts.costCents;\n   if(!Number.isSafeInteger(amount)){out.invalid++;continue;}\n   function add(date,sign){if(date.slice(0,7)!==month)return;out.rows.push({id:v.productoId||v.id||v.productoNombre,sourceId:v.id==null?null:String(v.id),product:v.productoNombre||v.nombre||'',units:sign*units,amountCents:sign*amount,returned:sign<0});if(sign>0)out.salesCents+=amount;else out.returnedCents+=amount;if(c===null||!Number.isSafeInteger(c))out.costCents=null;else if(out.costCents!==null)out.costCents+=sign*c;}\n   add(original,1);\n   if(v.devuelta){const returned=day(v.fechaDevolucion,zone);if(returned)add(returned,-1);else {out.undatedReturns++;out.costCents=null;}}\n  }\n  for(const g of expenses||[]){if(!g||g.borrado)continue;const expenseDay=day(g.fecha,zone);if(!expenseDay){out.undatedExpenses++;out.unassignedExpenses.push(g);out.expensesCents=null;continue;}if(expenseDay.slice(0,7)!==month)continue;out.expenses.push(g);const amount=finite(g.monto),c=amount===null?null:Math.round(amount*100);if(c===null||!Number.isSafeInteger(c))out.expensesCents=null;else if(out.expensesCents!==null)out.expensesCents+=c;}\n  // Keep the legacy report's row layout; all monetary totals use the same core.\n  const shared=businessResult({sales,expenses,month,zone});\n  for(const field of ['salesCents','returnedCents','netCents','costCents','expensesCents'])out[field]=shared[field];\n  const acceptedSales=new Set(shared.sourceIds.sales),acceptedExpenses=new Set(shared.sourceIds.expenses);\n  out.rows=out.rows.filter(r=>r.sourceId===null||acceptedSales.has(r.sourceId));\n  out.expenses=out.expenses.filter(g=>g.id==null||acceptedExpenses.has(String(g.id)));\n  out.marginCents=out.netCents===null||out.costCents===null?null:out.netCents-out.costCents;\n  out.inventoryExpenseUnclassified=out.expenses.some(g=>g.categoria==='inventory');\n  out.marginLessExpensesCents=out.marginCents===null||out.expensesCents===null||out.inventoryExpenseUnclassified?null:out.marginCents-out.expensesCents;\n  return out;\n }\n // A stored split is an economic allocation, never evidence of cash collected.\n // Counter is a selling flow: it does NOT erase a stored product commission.\n function cents(n){if(n===null||!Number.isFinite(n)||Math.abs(n)>=1e21)return null;const c=Math.round(Number(n.toFixed(10)+'e2'));return Number.isSafeInteger(c)?c:null;}\n // Recompute only from the sale's frozen policy, never today's tax settings.\n // undefined means invalid evidence: callers must reject, not replace it with null.\n function recalculateTax(impuesto,precioUnit,cantidad){\n  if(impuesto==null)return null;\n  const rate=finite(impuesto.tasa),price=finite(precioUnit),units=quantity(cantidad);\n  if(typeof impuesto!=='object'||rate===null||price===null||units===null||!['incluido','agregado'].includes(impuesto.modo))return undefined;\n  const base=cents(price*units);if(base===null)return undefined;\n  const tax=impuesto.modo==='agregado'?Math.round(base*rate/100):base-Math.round(base/(1+rate/100));\n  if(!Number.isSafeInteger(tax))return undefined;\n  return {...impuesto,monto:tax/100};\n }\n function saleAmounts(v){\n  const units=quantity(v&&v.cantidad),price=finite(v&&v.precioUnit),cost=finite(v&&v.costoUnit);\n  const amountCents=units===null||price===null?null:cents(units*price);\n  const costCents=units===null||cost===null?null:cents(units*cost);\n  const tax=v&&v.impuesto;\n  // Legacy records predate frozen tax. Explicit null also records a tax-free sale.\n  const taxCents=tax==null?0:typeof tax==='object'&&['incluido','agregado'].includes(tax.modo)?cents(finite(tax.monto)):null;\n  const validTax=taxCents!==null&&(tax==null||tax.modo==='agregado'||amountCents!==null&&taxCents<=amountCents);\n  const includedTax=validTax?(tax&&tax.modo==='incluido'?taxCents:0):null;\n  const revenueCents=sum([amountCents,includedTax===null?null:-includedTax]);\n  const customerGrossCents=validTax?sum([amountCents,tax&&tax.modo==='agregado'?taxCents:0]):null;\n  const split=v&&v.split;\n  let artist=finite(v&&v.comisionAsociado),house=finite(v&&v.netoCasa);\n  if(split){if(artist===null)artist=finite(split.montoComisionSocio);if(house===null)house=finite(split.montoNetoDueno);}\n  const missingProductSplit=v&&v.noCommission!==true&&v.comisionistaIdProducto&&finite(v.pctAsociadoProducto)>0&&v.comisionPct==null&&!split;\n  if(!missingProductSplit&&v&&v.noCommission===true&&!split){if(artist===null)artist=0;if(house===null)house=amountCents===null?null:amountCents/100;}\n  if(!missingProductSplit&&v&&v.modoComision==='counter'&&artist===0&&house===null)house=amountCents===null?null:amountCents/100;\n  let artistCents=cents(artist),grossHouseCents=cents(house);\n  const splitConflict=amountCents!==null&&artistCents!==null&&grossHouseCents!==null&&sum([artistCents,grossHouseCents])!==amountCents;\n  if(splitConflict||missingProductSplit){artistCents=null;grossHouseCents=null;}\n  // The agreed commission remains frozen; included tax is remitted by the house.\n  const houseCents=sum([grossHouseCents,includedTax===null?null:-includedTax]);\n  return {units,amountCents,revenueCents,customerGrossCents,taxCents:validTax?taxCents:null,costCents,artistCents,houseCents,grossHouseCents,splitConflict};\n }\n function eventKey(v,zone){\n  const id=v&&(v.eventoId||v.eventoOccurrenceId||v.ocurrenciaId);\n  if(id)return 'id:'+String(id);\n  const name=(String(v&&v.eventoNombre||'').trim()||(v&&v.tipoProducto==='ticket'?'__unnamed_ticket__':'')).toLowerCase(),date=day(v&&v.eventoFecha,zone);\n  return name?(date?'dia:'+name+'|'+date:'sin-dia:'+name+'|'+String(v&&v.id)):null;\n }\n // Read-only result for ALL consumers. No payments are subtracted from earnings.\n // Every unknown component propagates; conflicting IDs are quarantined as a set.\n function businessResult(input){\n  input=input||{};const zone=input.zone||'America/Guayaquil',scope=input.scope||{},coverage=input.coverage||{};\n  const month=String(input.month||''),period=input.period||{};\n  let from=month?month+'-01':String(period.from||''),to=month?month+'-'+new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).getUTCDate():String(period.to||'');\n  const invalidPeriod=!!(month&&!/^\\d{4}-(0[1-9]|1[0-2])$/.test(month)||!month&&(from&&!day(from,zone)||to&&!day(to,zone)||from&&to&&from>to));\n  const scoped=!!(scope.eventOccurrenceId||scope.eventKey||scope.locationId);\n  const inPeriod=date=>!!date&&(!from||date>=from)&&(!to||date<=to);\n  const inScope=v=>scope.eventOccurrenceId?String(v.eventoId||v.eventoOccurrenceId||v.ocurrenciaId||'')===String(scope.eventOccurrenceId):scope.eventKey?eventKey(v,zone)===scope.eventKey:scope.locationId?String(v.ubicacionId||'')===String(scope.locationId):true;\n  const saleRelevant=v=>{const d=day(v.fechaLocal||v.fecha,zone),r=v.devuelta?day(v.fechaDevolucion,zone):'';return !d||inPeriod(d)||v.devuelta&&(!r||inPeriod(r));};\n  const expenseRelevant=g=>!day(g.fecha,zone)||inPeriod(day(g.fecha,zone));\n  const out={salesCents:0,returnedCents:0,netCents:0,customerGrossCents:0,taxCents:0,costCents:0,artistShareCents:0,houseShareCents:0,\n   commissionPayableCents:0,commissionReceivableCents:0,\n   expensesCents:0,directExpensesCents:0,generalExpensesCents:0,contributionCents:null,houseAfterExpensesCents:null,\n   cashCents:null,houseAdjustmentsCents:0,sourceIds:{sales:[],expenses:[],adjustments:[]},warnings:[],coverage:{sales:coverage.sales!==false,expenses:coverage.expenses!==false,adjustments:coverage.adjustments!==false},\n   period:{from,to,zone},inventoryExpenseUnclassified:false};\n  const warnings=new Set();let saleConflict=false,expenseConflict=false,adjustmentConflict=false,unknownReturn=false,directionUnknown=false;\n  // Accrued contractual allocations, before payments. Refunds and corrections\n  // share the same dated signed projection as profit; receipts never add earnings.\n  // Associate collections include tax remitted to the house, unlike net profit.\n  function applyDirection(v,artist,house,sign){\n   if(!v){directionUnknown=true;warnings.add('missing-adjustment-sale');return;}\n   const receivable=v.direccionComision==='asociadoPaga',field=receivable?'commissionReceivableCents':'commissionPayableCents',amount=receivable?house:artist;\n   out[field]=sum([out[field],amount===null?null:sign*amount]);\n  }\n  const stable=v=>v&&typeof v==='object'?Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v);\n  function unique(records,kind,relevant){\n   // C198: ordinary journals have unique op/receipt IDs. The former path\n   // allocated one array AND stable-serialized every record on every render,\n   // including 100,000 distinct historical sales with no possible conflict.\n   // Only materialize a group and compare its canonical bytes for ACTUAL repeats.\n   const groups=new Map(),result=[];\n   for(const v of records||[]){\n    if(!v)continue;\n    if(v.id==null||v.id===''){result.push(v);continue;}\n    const k=String(v.id),g=groups.get(k);\n    if(!g){groups.set(k,{first:v,repeats:null});continue;}\n    if(!g.repeats)g.repeats=[g.first];\n    g.repeats.push(v);\n   }\n   groups.forEach(g=>{\n    if(g.repeats&&g.repeats.some(v=>stable(v)!==stable(g.first))){\n     if(g.repeats.some(relevant)){warnings.add('conflicting-'+kind);if(kind==='sale')saleConflict=true;else if(kind==='expense')expenseConflict=true;else adjustmentConflict=true;}\n     return;\n    }\n    result.push(g.first);\n   });\n   return result;\n  }\n  const sales=unique(input.sales,'sale',v=>inScope(v)&&saleRelevant(v));\n  for(const v of sales){\n   if(v.borrado||v.anulada||!inScope(v)||!saleRelevant(v))continue;\n   const original=day(v.fechaLocal||v.fecha,zone),returned=v.devuelta?day(v.fechaDevolucion,zone):'';\n   const a=saleAmounts(v);if(v.id!=null)out.sourceIds.sales.push(String(v.id));\n   if(v.comisionAjusteRetroIncluido&&returned&&inPeriod(original)!==inPeriod(returned)){\n    out.houseShareCents=null;out.artistShareCents=null;directionUnknown=true;warnings.add('retroactive-return-period-pending');\n   }\n   if((!original&&(from||to))||a.amountCents===null){warnings.add('invalid-sale');directionUnknown=true;out.salesCents=null;out.returnedCents=null;out.netCents=null;out.customerGrossCents=null;out.taxCents=null;out.houseShareCents=null;out.artistShareCents=null;out.costCents=null;continue;}\n   if(!original)warnings.add('undated-sale');\n   if(a.splitConflict)warnings.add('conflicting-split');\n   if(a.taxCents===null)warnings.add('invalid-tax');\n   if(a.houseCents===null||a.artistCents===null)warnings.add('missing-split');\n   if(a.costCents===null)warnings.add('missing-cost');\n   const apply=sign=>{out.netCents=sum([out.netCents,a.revenueCents===null?null:sign*a.revenueCents]);out.customerGrossCents=sum([out.customerGrossCents,a.customerGrossCents===null?null:sign*a.customerGrossCents]);out.taxCents=sum([out.taxCents,a.taxCents===null?null:sign*a.taxCents]);out.costCents=sum([out.costCents,a.costCents===null?null:sign*a.costCents]);out.houseShareCents=sum([out.houseShareCents,a.houseCents===null?null:sign*a.houseCents]);out.artistShareCents=sum([out.artistShareCents,a.artistCents===null?null:sign*a.artistCents]);};\n   if(inPeriod(original)||!from&&!to&&!original){out.salesCents=sum([out.salesCents,a.revenueCents]);apply(1);applyDirection(v,a.artistCents,a.grossHouseCents,1);}\n   if(v.devuelta){\n    if(returned&&inPeriod(returned)||!from&&!to&&!returned){out.returnedCents=sum([out.returnedCents,a.revenueCents]);apply(-1);applyDirection(v,a.artistCents,a.grossHouseCents,-1);}\n    else if(!returned){unknownReturn=true;warnings.add('undated-return');}\n   }\n  }\n  const adjustments=input.adjustments||[];\n  // Today's projection has no commission adjustments. Building two more full\n  // historical-sale maps per render only increases heap pressure on Opera.\n  const haveAdjustments=Array.isArray(adjustments)?adjustments.length>0:true;\n  const saleMap=haveAdjustments?new Map(sales.filter(v=>v.id!=null).map(v=>[String(v.id),v])):new Map();\n  // Keep source scope evidence even when contradictory sale IDs are quarantined.\n  const saleCandidates=new Map();\n  if(haveAdjustments)for(const v of input.sales||[]){if(!v||v.id==null)continue;const key=String(v.id),group=saleCandidates.get(key)||[];group.push(v);saleCandidates.set(key,group);}\n  const signedCents=n=>{if((typeof n!=='number'&&!(typeof n==='string'&&n.trim()))||!Number.isFinite(Number(n))||Math.abs(Number(n))>=1e21)return null;const c=Math.round(Number(Number(n).toFixed(10)+'e2'));return Number.isSafeInteger(c)?c:null;};\n  const adjustmentRelevant=a=>{\n   const candidates=saleCandidates.get(String(a.ventaId||''))||[];\n   return expenseRelevant(a)&&(!scoped||candidates.some(inScope));\n  };\n  for(const a of unique(adjustments,'adjustment',adjustmentRelevant)){\n   if(a.borrado||!expenseRelevant(a))continue;\n   const sale=saleMap.get(String(a.ventaId||''));\n   if(!sale&&(saleCandidates.get(String(a.ventaId||''))||[]).length&&adjustmentRelevant(a)){adjustmentConflict=true;warnings.add('unreconciled-commission-adjustment');continue;}\n   if(scoped&&(!sale||!inScope(sale)))continue;\n   if(a.tipo==='recalculo-retroactivo'&&sale&&sale.comisionAjusteRetroIncluido)continue;\n   const artist=signedCents(a.montoComisionSocio),house=signedCents(a.montoNetoDueno);\n   if(a.tipo==='devolucion'&&sale&&sale.devuelta){const original=saleAmounts(sale);if(original.artistCents!==null&&original.grossHouseCents!==null&&artist===-original.artistCents&&house===-original.grossHouseCents&&day(a.fecha,zone)===day(sale.fechaDevolucion,zone))continue;}\n   if(!day(a.fecha,zone)||artist===null||house===null||sum([artist,house])!==0||a.tipo==='devolucion'||a.tipo==='recalculo-retroactivo'){\n    adjustmentConflict=true;warnings.add('unreconciled-commission-adjustment');continue;\n   }\n   out.houseShareCents=sum([out.houseShareCents,house]);out.artistShareCents=sum([out.artistShareCents,artist]);out.houseAdjustmentsCents=sum([out.houseAdjustmentsCents,house]);applyDirection(sale,artist,house,1);\n   if(a.id!=null)out.sourceIds.adjustments.push(String(a.id));\n  }\n  if(adjustmentConflict){out.houseShareCents=null;out.artistShareCents=null;out.houseAdjustmentsCents=null;}\n  if(!out.coverage.adjustments)warnings.add('missing-adjustments-coverage');\n  if(directionUnknown||saleConflict||adjustmentConflict||unknownReturn||invalidPeriod||!out.coverage.sales||!out.coverage.adjustments||coverage.coherent===false){out.commissionPayableCents=null;out.commissionReceivableCents=null;}\n  const expenseInScope=g=>{\n   const eId=g.eventoId||g.eventOccurrenceId||g.ocurrenciaId,event=eId?'id:'+String(eId):g.eventKey;\n   if(scope.eventOccurrenceId||scope.eventKey)return !event||event===(scope.eventOccurrenceId?'id:'+String(scope.eventOccurrenceId):scope.eventKey);\n   return !scope.locationId||!g.ubicacionId||g.ubicacionId==='todas'||String(g.ubicacionId)===String(scope.locationId);\n  };\n  const expenses=unique(input.expenses,'expense',g=>expenseRelevant(g)&&expenseInScope(g));\n  for(const g of expenses){\n   if(g.borrado||!expenseRelevant(g))continue;\n   const eId=g.eventoId||g.eventOccurrenceId||g.ocurrenciaId;\n   let direct=!!(eId||g.eventKey||g.ubicacionId&&g.ubicacionId!=='todas');\n   if(scope.eventOccurrenceId||scope.eventKey){\n    const expenseEvent=eId?'id:'+String(eId):g.eventKey;\n    if(expenseEvent){if(expenseEvent!==(scope.eventOccurrenceId?'id:'+String(scope.eventOccurrenceId):scope.eventKey))continue;direct=true;}\n    else direct=false;\n   }else if(scope.locationId){if(g.ubicacionId&&g.ubicacionId!=='todas'&&String(g.ubicacionId)!==String(scope.locationId))continue;direct=String(g.ubicacionId||'')===String(scope.locationId);}\n   const n=finite(g.monto),amount=n===null?null:Math.round(Number(n.toFixed(10)+'e2'));\n   const c=amount!==null&&Number.isSafeInteger(amount)&&day(g.fecha,zone)?amount:null;\n   if(c===null)warnings.add('invalid-expense');\n   if(g.id!=null)out.sourceIds.expenses.push(String(g.id));\n   out.expensesCents=sum([out.expensesCents,c]);\n   const field=direct?'directExpensesCents':'generalExpensesCents';out[field]=sum([out[field],c]);\n   if(g.categoria==='inventory'){out.inventoryExpenseUnclassified=true;warnings.add('unclassified-inventory-expense');}\n  }\n  if(saleConflict||unknownReturn||invalidPeriod||!out.coverage.sales){for(const k of ['salesCents','returnedCents','netCents','customerGrossCents','taxCents','costCents','artistShareCents','houseShareCents'])out[k]=null;}\n  if(expenseConflict||invalidPeriod||!out.coverage.expenses){for(const k of ['expensesCents','directExpensesCents','generalExpensesCents'])out[k]=null;}\n  if(!out.coverage.sales)warnings.add('missing-sales-coverage');if(!out.coverage.expenses)warnings.add('missing-expenses-coverage');if(invalidPeriod)warnings.add('invalid-period');\n  out.contributionCents=out.inventoryExpenseUnclassified?null:sum([out.houseShareCents,out.costCents===null?null:-out.costCents,out.directExpensesCents===null?null:-out.directExpensesCents]);\n  out.houseAfterExpensesCents=out.inventoryExpenseUnclassified||scoped&&out.generalExpensesCents!==0?null:sum([out.houseShareCents,out.costCents===null?null:-out.costCents,out.expensesCents===null?null:-out.expensesCents]);\n  if(!out.coverage.adjustments){out.contributionCents=null;out.houseAfterExpensesCents=null;}\n  if(coverage.coherent===false){out.contributionCents=null;out.houseAfterExpensesCents=null;warnings.add('unverified-financial-cut');}\n  out.sourceIds.sales.sort();out.sourceIds.expenses.sort();out.sourceIds.adjustments.sort();out.warnings=[...warnings].sort();return out;\n }\n return {stock,stockBand,inventory,expiry,day,number:finite,quantity,sum,daily,margin,monthly,saleAmounts,recalculateTax,eventKey,businessResult};\n});\n";
const helper="  // Remote snapshots can originate from an older, margin-based SIMON sender.\n  // Normalize only the read projection. Never relax a received urgent/dormant alert.\n  function proyectarSimonRemoto(p) {\n    var model=window.OCBusinessReadModel, stock=model.stock(p);\n    var estado=p.estado, band=model.stockBand(p).estado;\n    var rank={rojo:0,naranja:1,negro:2,amarillo:3,verde:4};\n    var r=model.number(p.umbralRojo), a=model.number(p.umbralAmarillo);\n    var knownLimits=r!==null&&a!==null&&r<=a;\n    var alert=estado===\"rojo\"||estado===\"naranja\"||estado===\"negro\";\n    if(!stock.known) estado=estado===\"rojo\"||estado===\"naranja\"?estado:\"\";\n    else if(stock.units===0) estado=\"rojo\";\n    else if(alert) estado=rank[band]<rank[estado]?band:estado;\n    else if(knownLimits) estado=band;\n    else if(r!==null&&stock.units<=r) estado=\"rojo\";\n    else if(a!==null&&stock.units<=a) estado=\"naranja\";\n    else estado=\"\";\n    return Object.assign({},p,{stockActual:stock.units,fechaCaducidad:model.expiry(p),estado:estado});\n  }\n";
function check(){const mod={exports:{}};new Function('module','globalThis',modelSource)(mod,{});const window={OCBusinessReadModel:mod.exports};const candidate=new Function('window',helper+'\nreturn proyectarSimonRemoto;')(window);const baseline=new Function('window','return function(p){return Object.assign({},p,{stockActual:window.OCBusinessReadModel.stock(p).units,fechaCaducidad:window.OCBusinessReadModel.expiry(p)});}')(window);let red=0;for(const [p,expected] of fixtures){if(baseline(p).estado!==expected)red++;const input=Object.freeze({...p});const out=candidate(input);assert.equal(out.estado,expected);assert.notEqual(out,input);assert.equal(out.precio,p.precio);assert.equal(out.costo,p.costo);assert.deepEqual(candidate(out),out);}assert.ok(red>0);return {cases:fixtures.length,baselineFailures:red,candidateFailures:0};}
if(process.argv[2]){const f=path.join(process.argv[2],'src/dashboard/dashboard-main.js');let src=fs.readFileSync(f,'utf8');for(const [a,b] of changes){assert.equal(src.split(a).length,2);src=src.replace(a,b);}new Function(src);fs.writeFileSync(f,src);}
console.log(JSON.stringify(check()));
