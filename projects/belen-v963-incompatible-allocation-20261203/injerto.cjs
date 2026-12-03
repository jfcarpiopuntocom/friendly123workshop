'use strict';
function amendUI(s){
 function once(a,b){if(s.split(a).length!==2)throw Error("UI anchor: "+a);s=s.replace(a,b);}
 once('  async function leerReferenciaDurable(clienteId, tipo, observacion) {',`  function _pagoAsignacionIncompatible(pago, asignacion) {
    if (!pago || !asignacion || asignacion.abonoId || pago.opId !== asignacion.paymentOpId) return false;
    var p = Math.round(Number(pago.monto) * 100), a = Math.round(Number(asignacion.monto) * 100);
    return Number.isSafeInteger(p) && p > 0 && Number.isSafeInteger(a) && a > 0 && p !== a;
  }
  async function leerReferenciaDurable(clienteId, tipo, observacion) {`);
 once('      var motivo = anterior ? anterior.motivo : "Abono";',`      // A pending payment reference cannot be changed by editing the amount.
      // Validate before persisting an allocation against its immutable opId.
      if (anterior && Math.round(Number(anterior.monto) * 100) !== centavos) {
        btn.disabled = false; msg.style.color = "#B0183E";
        msg.textContent = es ? "Hay un abono anterior por confirmar. Usa su importe original antes de registrar otro." : "An earlier payment needs confirmation. Use its original amount before recording another.";
        return;
      }
      var motivo = anterior ? anterior.motivo : "Abono";`);
 once('      q("pp-ab-ok").disabled = false;\n      return true;\n    }).catch(function (error) {',`      if (_pagoAsignacionIncompatible(anterior, pendienteAsignacion)) {
        var ctxRecuperacion = observacionAsignacion.ctx;
        var recuperable = ctxRecuperacion && ctxRecuperacion.store &&
          typeof ctxRecuperacion.store.archiveIncompatibleAllocation === "function" &&
          !localStorage.getItem(claveAbono(clienteId)) && !localStorage.getItem(claveAsignacion(clienteId));
        q("pp-ab-msg").textContent = es ? "Los importes de las referencias anteriores no coinciden. Conserva el abono original; no registres otro." :
          "Earlier reference amounts differ. Preserve the original payment; do not record another.";
        if (!recuperable) return false; // unscoped legacy data needs review
        q("pp-ab-change").style.display = "";
        q("pp-ab-change").textContent = es ? "Recuperar referencia original" : "Recover original reference";
      }
      q("pp-ab-ok").disabled = false;
      return true;
    }).catch(function (error) {`);
 once('      var btn = q("pp-ab-change");\n      btn.disabled = true;\n      try {\n        _pagoAutorizarCobro();',`      var btn = q("pp-ab-change"), btnPago = q("pp-ab-ok");
      if (btn.disabled || btnPago.disabled) return;
      btn.disabled = true; btnPago.disabled = true;
      var recargaNecesaria = false;
      try {
        _pagoAutorizarCobro();
        if (_pagoAsignacionIncompatible(anterior, pendienteAsignacion)) {
          var contexto = observacionAsignacion.ctx;
          _pagoMismaSesion(contexto);
          if (!contexto || !contexto.store || localStorage.getItem(claveAbono(clienteId)) ||
              localStorage.getItem(claveAsignacion(clienteId)))
            throw new Error("Unscoped reference requires review; no payment changed.");
          recargaNecesaria = true;
          // In a single IDB transaction compare BOTH references and archive only
          // the incompatible, unconfirmed allocation. The payment is untouched.
          await contexto.store.archiveIncompatibleAllocation({clientId: clienteId,
            payment: anterior, allocation: pendienteAsignacion});
          _pagoMismaSesion(contexto);
          var nuevaObservacion = {};
          var refs = await Promise.all([leerReferenciaDurable(clienteId, "payment"),
            leerReferenciaDurable(clienteId, "allocation", nuevaObservacion)]);
          _pagoMismaSesion(contexto);
          if (refs[1] || JSON.stringify(refs[0]) !== JSON.stringify(anterior))
            throw new Error("References changed; reopen and review the original payment.");
          observacionAsignacion = nuevaObservacion;
          pendienteAsignacion = null;
          q("pp-ab-monto").disabled = false;
          q("pp-ab-monto").value = Number(anterior.monto).toFixed(2);
          montoEditadoPorOperador = true;
          q("pp-ab-ok").textContent = es ? "Reanudar abono original" : "Resume original payment";
          q("pp-ab-msg").textContent = es ? "Referencia incompatible archivada. Revisa el importe original antes de reanudar. No se registró otro pago." :
            "Incompatible reference archived. Review the original amount before resuming. No new payment recorded.";
          btn.style.display = "none";
          pintarConsumos(consumosCargados);
          recargaNecesaria = false;
          return;
        }`);
 once('      } finally { btn.disabled = false; }\n    });\n\n    // Orden en que quien cobra',`      } finally { btn.disabled = false; btnPago.disabled = recargaNecesaria; }
    });

    // Orden en que quien cobra`);
 once("    _pagoMismaSesion(alcance);\n    // A different allocation","    _pagoMismaSesion(alcance);\n    if (opciones && opciones.directResume && (!previo || previo.opId !== opciones.directResume))\n      throw new Error(es ? \"La referencia anterior cambió; revisa el historial antes de cobrar.\" : \"The previous reference changed; review history before recording another payment.\");\n    // A different allocation");
 once("    var observacionAsignacion = {};","    var observacionAsignacion = {}, recuperacionOriginal = null;");
 once("          pendienteAsignacion = null;\n          q(\"pp-ab-monto\").disabled = false;","          pendienteAsignacion = null;\n          recuperacionOriginal = anterior.opId;\n          q(\"pp-ab-monto\").disabled = false;");
 once("          pintarConsumos(consumosCargados);\n          recargaNecesaria = false;","          recargaNecesaria = false;");
 once("      if (pendienteAsignacion) return; // Se reintenta solo la intencion ya confirmada.","      if (pendienteAsignacion || recuperacionOriginal) return; // Recover the original intent without a new allocation.");
 once("        tarea = global.ocEnviarAbono(clienteId, monto, motivo); // Legitimate unassigned payment.","        tarea = global.ocEnviarAbono(clienteId, monto, motivo, { contextoPago: observacionAsignacion.ctx, directResume: (anterior && anterior.opId) || recuperacionOriginal });");
 once("      anterior = refs[0]; pendienteAsignacion = refs[1];","      anterior = refs[0]; pendienteAsignacion = refs[1];\n      if (anterior) montoEditadoPorOperador = true; // Pending amount is not a chip suggestion.");
 once("          recuperacionOriginal = anterior.opId;\n          q(\"pp-ab-monto\").disabled = false;","          recuperacionOriginal = anterior.opId;\n          elegidos.length = 0;\n          q(\"pp-ab-consumos\").textContent = \"\";\n          q(\"pp-ab-consumos-wrap\").style.display = \"none\";\n          q(\"pp-ab-monto\").disabled = false;");
 once("      var partes = partesElegidas(monto);\n      var asignadoCentavos","      var partes = partesElegidas(monto);\n      if (recuperacionOriginal && partes.length) { btn.disabled = false; return; }\n      var asignadoCentavos");
 return s;
}
function amendStore(s){
 const anchor='    async removeIfOp(params){';
 if(s.split(anchor).length!==2)throw Error("store anchor");
 return s.replace(anchor,`    // Recovery is deliberately narrower than deletion: a payment and an
    // unconfirmed allocation with the SAME payment opId but different amounts.
    // Archive the rejected intent and advance its generation atomically.
    async archiveIncompatibleAllocation({clientId,payment,allocation}){
      const p=safeValue(payment),a=safeValue(allocation);
      const pc=Math.round(Number(p.monto)*100),ac=Math.round(Number(a.monto)*100);
      if(a.abonoId || a.paymentOpId!==p.opId || !Number.isSafeInteger(pc) ||
         !Number.isSafeInteger(ac) || pc<=0 || ac<=0 || pc===ac)
        throw new Error('Not an incompatible unconfirmed allocation');
      const pk=key({clientId,kind:'payment'}),ak=key({clientId,kind:'allocation'});
      return transact('readwrite',(store,result,fail)=>{
        const pr=store.get(pk);
        pr.onerror=()=>fail(pr.error);
        pr.onsuccess=()=>{
          const ar=store.get(ak);
          ar.onerror=()=>fail(ar.error);
          ar.onsuccess=()=>{
            if(!pr.result || !ar.result ||
               JSON.stringify(pr.result.value)!==JSON.stringify(p) ||
               JSON.stringify(ar.result.value)!==JSON.stringify(a)){
              fail(new Error('Original payment or allocation changed'));return;
            }
            const gen=store.get(generationKey(ak));
            gen.onerror=()=>fail(gen.error);
            gen.onsuccess=()=>{
              try{
                const generation=generationOf(gen.result)+1;
                if(!Number.isSafeInteger(generation))throw new Error('Payment generation overflow');
                const archive=store.add({key:ak+':incompatible:'+generation,value:a,
                  reason:'amount-mismatch',generation});
                archive.onerror=()=>fail(archive.error);
                archive.onsuccess=()=>{
                  const mark=store.put({key:generationKey(ak),generation});
                  mark.onerror=()=>fail(mark.error);
                  mark.onsuccess=()=>{
                    const del=store.delete(ak);
                    del.onerror=()=>fail(del.error);
                    del.onsuccess=()=>result(true);
                  };
                };
              }catch(error){fail(error);}
            };
          };
        };
      });
    },
`+anchor);
}
module.exports={amendUI,amendStore};
if(require.main===module){const fs=require('node:fs'),path=require('node:path'),root=process.argv[2];if(!root)throw Error('product dir required');for(const [file,amend] of [['docs/plan-pagos-ui.js',amendUI],['docs/pago-intento-idb.mjs',amendStore],['src/pago-intento-idb.mjs',amendStore]]){const target=path.join(root,file);fs.writeFileSync(target,amend(fs.readFileSync(target,'utf8')));}}
