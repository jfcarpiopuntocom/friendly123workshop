// Workshop candidate transformer. Does not change the working tree or build by itself.
function candidate(files) {
  const out={...files};
  function edit(path,oldText,newText){
    const before=out[path]; if(before.split(oldText).length!==2) throw Error("Anchor not unique: "+path+" "+oldText.slice(0,90));
    out[path]=before.replace(oldText,newText);
  }
  const app="src/app/app-inline-01.js",html="docs/index.html",css="docs/ui2.css",i18n="docs/i18n.js",core="docs/core/commission-history.js",pay="docs/plan-pagos-ui.js";
  // Presentation only. Preserve IDs, delegate handlers, order, and default open state.
  const grid='<div id="gridVender" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-bottom:18px;"></div>';
  edit(html,grid,'<details id="sold-products-fold" data-belen-fold open><summary><span data-i18n="sold.productsFold">Products</span></summary>\n    '+grid+'\n    </details>');
  edit(i18n,'"sold.heading": "Sold",','"sold.heading": "Sold",\n      "sold.productsFold": "Products",');
  edit(i18n,'"sold.heading": "Vendido",','"sold.heading": "Vendido",\n      "sold.productsFold": "Productos",');
  edit(app,'<details data-comm-directory-fold${abierto','<details data-belen-fold data-comm-directory-fold${abierto');
  edit(app,"<details data-comm-ranking-fold'+","<details data-belen-fold data-comm-ranking-fold'+");
  out[css]+='\n/* BEL-1130: explicit, black, non-native marker on requested fold headers. */\n[data-belen-fold] > summary { display:flex; align-items:center; gap:8px; min-height:44px; cursor:pointer; list-style:none; color:#0F1923; }\n[data-belen-fold] > summary::-webkit-details-marker { display:none; }\n[data-belen-fold] > summary::before { content:""; display:inline-block; width:9px; height:9px; border-right:2px solid #000; border-bottom:2px solid #000; transform:rotate(-45deg); flex:none; }\n[data-belen-fold][open] > summary::before { transform:rotate(45deg); }\n';
  // Use one read-only visibility predicate for app and dashboard all-dates grouping.
  // Keep the raw view and all economic rows/totals intact; preserve unknowns,
  // offsetting credits and explicit payable/held/review evidence.
  const helper='  function visibleCommissionGroups(view,sales){\n'
    +'    if(view.group==="total")return view.groups;\n'
    +'    var protectedIds=new Set(), relevant=new Set(), seenGroups=new Set();\n'
    +'    (sales||[]).forEach(function(v){\n'
    +'      if(!v||v.anulada||v.cancelled||v.borrado)return;\n'
    +'      if(v.id!=null&&(v.direccionComision==="asociadoPaga"||v.direccionProducto==="asociadoPaga"||v.devuelta||v.ajusteId||v.needsReview||v.moneyReview&&v.moneyReview.length||v.comisionistaIdProducto&&v.modoComision==="counter"||v.comisionPendiente!=null&&finite(v.comisionPendiente)!==0||v.comisionRetenida!=null&&finite(v.comisionRetenida)!==0||Array.isArray(v._obligations)&&v._obligations.length))protectedIds.add(String(v.id));\n'
    +'    });\n'
    +'    view.rows.forEach(function(r){seenGroups.add(r.group);if(r.commission!==0||!r.id||protectedIds.has(String(r.id)))relevant.add(r.group);});\n'
    +'    return view.groups.filter(function(g){return g.unknownCommission>0||relevant.has(g.id)||!seenGroups.has(g.id);});\n'
    +'  }\n';
  edit(core,"  function render(input){",helper+"  function render(input){");
  edit(core,"var body=view.groups.map(function(g){","var body=visibleCommissionGroups(view,input.sales).map(function(g){");
  edit(core,"render:render,facets:facets","render:render,visibleCommissionGroups:visibleCommissionGroups,facets:facets");
  // Filter before all mounted counts and search/pagination state; do not alter project().
  edit(app,"  const view=window.OCCommissionHistory.project({sales:sales,group:group,lang:es?\"es\":\"en\"});","  const projected=window.OCCommissionHistory.project({sales:sales,group:group,lang:es?\"es\":\"en\"});\n  const view={...projected,groups:window.OCCommissionHistory.visibleCommissionGroups(projected,sales)};");
  // Session affinity: retain original notebook during an async two-phase payment.
  edit(pay,'    _pagoAutorizarCobro();\n    var es = global.OCI18n && String(global.OCI18n.locale()).startsWith(\'es\');\n    var payload = { monto:', '    _pagoAutorizarCobro();\n    var contextoOrigen = opciones && opciones.contextoPago;\n    _pagoMismaSesion(contextoOrigen);\n    var es = global.OCI18n && String(global.OCI18n.locale()).startsWith(\'es\');\n    var payload = { monto:');
  edit(pay,'    var intencionId = opciones && opciones.opId ? String(opciones.opId) : "";','    _pagoMismaSesion(contextoOrigen);\n    if (contextoOrigen && (!observacion.ctx || observacion.ctx.tienda !== contextoOrigen.tienda || observacion.ctx.rol !== contextoOrigen.rol)) throw new Error("Payment intent conflict: notebook changed during payment.");\n    var intencionId = opciones && opciones.opId ? String(opciones.opId) : "";');
  edit(pay,'    _pagoMismaSesion(contextoPago);\n    _pagoAutorizarCobro(); // role may have changed','    _pagoMismaSesion(contextoPago);\n    _pagoMismaSesion(contextoOrigen);\n    _pagoAutorizarCobro(); // role may have changed');
  edit(pay,'    // Only a verified business allocation receipt can retire the intent.','    _pagoMismaSesion(contextoPago);\n    // Only a verified business allocation receipt can retire the intent.');
  edit(pay,'{ opId: dato.paymentOpId, conservarIntencion: true });','{ opId: dato.paymentOpId, conservarIntencion: true, contextoPago: contextoPago });');
  edit(pay,'      dato.abonoId = String(r.movimientoId);\n      contextoPago = await guardarReferenciaPagoDurable(\n        claveAsignacion(clienteId), dato, true, clienteId, "allocation");','      _pagoMismaSesion(contextoPago);\n      dato.abonoId = String(r.movimientoId);\n      contextoPago = await guardarReferenciaPagoDurable(\n        claveAsignacion(clienteId), dato, true, clienteId, "allocation", {ctx: contextoPago});');
  // Do not delete the legacy unscoped reference after an identity change.
  edit(pay,'    } catch (_) { /* a confirmed receipt is still confirmed; preserve pending IDB */ }\n    try {\n      var raw','    } catch (_) { /* a confirmed receipt is still confirmed; preserve pending IDB */ }\n    try { _pagoMismaSesion(ctx); } catch (_) { return; }\n    try {\n      var raw');
  return out;
}
module.exports = candidate;
