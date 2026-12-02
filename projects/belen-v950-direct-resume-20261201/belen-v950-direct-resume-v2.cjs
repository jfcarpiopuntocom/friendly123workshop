'use strict';
const {amend:labAmend}=require('./belen-v949-direct-resume-injerto.cjs');
function amend(source){
 let s=labAmend(source);
 function once(a,b){if(s.split(a).length!==2)throw Error('anchor: '+a);s=s.replace(a,b);}
 once('    // A different allocation is still awaiting confirmation', '    if (opciones && opciones.directModal && (\n        (opciones.directGeneration !== undefined && opciones.directGeneration !== observacion.generation) ||\n        (!opciones.directResume && previo)))\n      throw new Error(es ? "La referencia anterior cambió. Cierra y revisa el historial antes de cobrar." : "The previous reference changed. Close and review history before recording another payment.");\n    // A different allocation is still awaiting confirmation');
 once('    var intencionId = opciones && opciones.opId ? String(opciones.opId) : "";','    _pagoMismaSesion(alcance);\n    var intencionId = opciones && opciones.opId ? String(opciones.opId) : "";');
 once("payload.opId = intencionId || ('customer-payment:'", "payload.opId = intencionId || (opciones && opciones.directAttemptId) || ('customer-payment:'");
 once('    var observacionAsignacion = {}, observacionPago = {};','    var observacionAsignacion = {}, observacionPago = {}, intentoDirecto = null;');
 once('      var partes = partesElegidas(monto);\n      var asignadoCentavos', '      var partes = partesElegidas(monto);\n      if (intentoDirecto && partes.length) {\n        btn.disabled = false; msg.style.color = "#B0183E";\n        msg.textContent = es ? "Revisa el abono anterior antes de asignarlo." : "Review the previous payment before allocating it.";\n        return;\n      }\n      var asignadoCentavos');
 once('        tarea = global.ocEnviarAbono(clienteId, monto, motivo, { contextoPago: observacionPago.ctx, directResume: anterior && anterior.opId }); // Preserve original modal context and intent.', '        var reanudarDirecto = (anterior && anterior.opId) || intentoDirecto;\n        if (!intentoDirecto) intentoDirecto = reanudarDirecto ||\n          ("customer-payment:" + (global.crypto && global.crypto.randomUUID ? global.crypto.randomUUID() : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2)));\n        tarea = global.ocEnviarAbono(clienteId, monto, motivo, { contextoPago: observacionPago.ctx, directModal: true, directGeneration: observacionPago.generation, directResume: reanudarDirecto, directAttemptId: intentoDirecto });');
 return s;
}
module.exports={amend};
if(require.main===module){const fs=require('node:fs'),file=process.argv[2];if(!file)throw Error('file required');fs.writeFileSync(file,amend(fs.readFileSync(file,'utf8')));}
