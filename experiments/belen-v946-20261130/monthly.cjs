// Apply only to the candidate from candidate.cjs on the exact v946 sources.
function monthly(files){
  const out={...files};
  function edit(path,a,b){if(out[path].split(a).length!==2)throw Error("Anchor not unique: "+path+" "+a.slice(0,100));out[path]=out[path].replace(a,b);}
  const app="src/app/app-inline-01.js",core="docs/core/commission-history.js",dash="src/dashboard/dashboard-main.js";
  const helper='  function zeroOnlyCommissionGroups(sales,group){\n'
    +'    var seen=new Map();\n'
    +'    (sales||[]).forEach(function(v){\n'
    +'      if(!v||v.anulada||v.cancelled||v.borrado)return;\n'
    +'      var id=group==="producto"?(v.productoId||v.productoNombre):(v.ubicacionId||v.ubicacionNombre);\n'
    +'      if(id==null||id==="")return;id=String(id);\n'
    +'      var amount=finite(v.comisionAsociado);if(amount===null&&v.split)amount=finite(v.split.montoComisionSocio);if(amount===null&&v.noCommission===true)amount=0;\n'
    +'      var uncertain=(!v.id||v.direccionComision==="asociadoPaga"||v.direccionProducto==="asociadoPaga"||v.devuelta||v.ajusteId||v.needsReview||v.moneyReview&&v.moneyReview.length||v.comisionistaIdProducto&&v.modoComision==="counter"||v.comisionPendiente!=null&&finite(v.comisionPendiente)!==0||v.comisionRetenida!=null&&finite(v.comisionRetenida)!==0||Array.isArray(v._obligations)&&v._obligations.length||Array.isArray(v.reparto)&&v.reparto.some(function(p){return finite(p&&p.monto)!==0;}));\n'
    +'      var zero=amount===0&&!uncertain;seen.set(id,(seen.get(id)!==false)&&zero);\n'
    +'    });\n'
    +'    return new Set(Array.from(seen).filter(function(kv){return kv[1];}).map(function(kv){return kv[0];}));\n'
    +'  }\n'
    +'  function hasCommissionLedgerEvidence(f){\n'
    +'    if(!f)return false;\n'
    +'    var nonzero=function(v){return v!=null&&finite(v)!==0;};\n'
    +'    return !!(f.needsReview||f.moneyReview&&f.moneyReview.length||f.ajustes&&f.ajustes.length||f.payoutHistory&&f.payoutHistory.length||f.paymentConflicts&&f.paymentConflicts.length||f.paymentQuarantine&&f.paymentQuarantine.length||f.detallePendientes&&f.detallePendientes.length||[f.comisionSocio,f.held,f.overpaid,f.contribFijaMes,f.contribFija,f.comisionPendiente,f.casaEnAsociado].some(nonzero)||f.paymentStatus==="house-unverified"||f.paymentStatus==="review"||(f.payoutBalances||[]).some(function(p){return p&&([p.earned,p.paid,p.due,p.held,p.overpaid].some(nonzero)||p.projectionUnknown); }));\n'
    +'  }\n';
  edit(core,"  function render(input){",helper+"  function render(input){");
  edit(core,"visibleCommissionGroups:visibleCommissionGroups,facets:facets","visibleCommissionGroups:visibleCommissionGroups,zeroOnlyCommissionGroups:zeroOnlyCommissionGroups,hasCommissionLedgerEvidence:hasCommissionLedgerEvidence,facets:facets");
  edit(app,"function resumenComisionPorProductoHtml(prods, cuadre){","function resumenComisionPorProductoHtml(prods, cuadre, zeroOnly){");
  edit(app,"  const _con = prods.filter(_conCom), _sin = prods.filter((d) => !_conCom(d));","  const visibles = zeroOnly ? prods.filter(d=>!zeroOnly.has(String(d.productoId||d.producto))||d.socio!==0||d.pendSocio!==0||d.casaEnAsociado||d.revisarDir||(d.candidatas||[]).length||(d.moneyReview||[]).length) : prods;\n  const _con = visibles.filter(_conCom), _sin = visibles.filter((d) => !_conCom(d));");
  const p="  const porProducto = agruparVentasPorProducto(ventasTodas, true, _ocMesComisiones, true);\n  // Product summaries carry the same review guard as the rack that pays them.";
  edit(app,p,"  const porProducto = agruparVentasPorProducto(ventasTodas, true, _ocMesComisiones, true);\n  const monthSales=(Array.isArray(ventasTodas)?ventasTodas:[]).filter(v=>v&&v.mes===_ocMesComisiones);\n  const zeroProduct=window.OCCommissionHistory.zeroOnlyCommissionGroups(monthSales,'producto');\n  const zeroRack=window.OCCommissionHistory.zeroOnlyCommissionGroups(monthSales,'percha');\n  // Product summaries carry the same review guard as the rack that pays them.");
  edit(app,"  const conVentas = filas.filter(_tuvoVentas);\n  const sinVentas = filas.filter(f => !_tuvoVentas(f));","  const filasVisibles=filas.filter(f=>!zeroRack.has(String(f.ubicacionId||f.ubicacion))||window.OCCommissionHistory.hasCommissionLedgerEvidence(f));\n  const conVentas = filasVisibles.filter(_tuvoVentas);\n  const sinVentas = filasVisibles.filter(f => !_tuvoVentas(f));");
  edit(app,"resumenComisionPorProductoHtml(porProducto, cuadreMes) + cardsSection","resumenComisionPorProductoHtml(porProducto, cuadreMes, zeroProduct) + cardsSection");
  edit(dash,"    var cmMax = grupos.reduce(function (a, g) { return Math.max(a, g.bruto); }, 0);","    var zeroMonth=window.OCCommissionHistory.zeroOnlyCommissionGroups(filas,cmVista);\n    var gruposVisibles=grupos.filter(function(g){return !zeroMonth.has(String(g.id))||g.unknown||g.socio!==0||g.pend!==0||g.credit!==0||g.held||g.devueltas||liqs.some(function(l){return (g.ubicacionId===l.ubicacionId||g.ubicacionIds&&g.ubicacionIds[l.ubicacionId])&&window.OCCommissionHistory.hasCommissionLedgerEvidence(l);});});\n    var cmMax = grupos.reduce(function (a, g) { return Math.max(a, g.bruto); }, 0);");
  edit(dash,"(grupos.length ? grupos.map(tarjeta).join(\"\") :","(gruposVisibles.length ? gruposVisibles.map(tarjeta).join(\"\") :");
  return out;
}
module.exports=monthly;
