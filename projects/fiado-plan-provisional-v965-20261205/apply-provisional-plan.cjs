'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

function replaceOnce(src, from, to, label) {
  const parts = src.split(from);
  assert.equal(parts.length, 2, 'Anchor drift in ' + label + ': ' + from.slice(0, 100));
  return parts[0] + to + parts[1];
}

function transformCartera(src) {
  let out = src;

  out = replaceOnce(
    out,
    '  function _d(h) { return (h && h.datos && h.datos.payload) ? h.datos.payload : ((h && h.datos) || {}); }\n  function _anidado(h) { return !!(h && h.datos && h.datos.payload); }',
    `  function _d(h) { return (h && h.datos && h.datos.payload) ? h.datos.payload : ((h && h.datos) || {}); }
  function _anidado(h) { return !!(h && h.datos && h.datos.payload); }
  function _rangoFechaHecho(h) {
    var raw = h && (h.ts != null && h.ts !== "" ? h.ts : h.fecha);
    if (raw == null || raw === "") return [0, 0];
    if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? [raw, raw] : [0, 0];
    if (typeof raw === "string") {
      var trimmed = raw.trim();
      if (!trimmed) return [0, 0];
      if (/^\\d{4}-\\d{2}-\\d{2}$/.test(trimmed)) {
        var p = trimmed.split("-").map(Number);
        var ini = new Date(p[0], p[1] - 1, p[2], 0, 0, 0, 0).getTime();
        var fin = new Date(p[0], p[1] - 1, p[2], 23, 59, 59, 999).getTime();
        return Number.isFinite(ini) && Number.isFinite(fin) ? [ini, fin] : [0, 0];
      }
      var num = Number(trimmed);
      if (Number.isFinite(num) && num > 0) return [num, num];
      var parsed = Date.parse(trimmed);
      return Number.isFinite(parsed) && parsed > 0 ? [parsed, parsed] : [0, 0];
    }
    var n = Number(raw);
    return Number.isFinite(n) && n > 0 ? [n, n] : [0, 0];
  }
  function _fechaHecho(h) { return _rangoFechaHecho(h)[0]; }`,
    'cartera.js helpers'
  );

  out = replaceOnce(
    out,
    '      var k = [h.tipo, d[campoDueno], d.monto, d.motivo || "", Math.floor((Number(h.ts) || 0) / 2000)].join("|");',
    '      var k = [h.tipo, d[campoDueno], d.monto, d.motivo || "", Math.floor(_fechaHecho(h) / 2000)].join("|");',
    'cartera.js _sinDuplicados'
  );

  out = replaceOnce(
    out,
    '    var aliases = new Map(), groups = new Map(), ambiguous = 0;',
    '    var aliases = new Map(), aliasFechaRango = new Map(), groups = new Map(), ambiguous = 0;',
    'cartera.js aliasFechaRango init'
  );

  out = replaceOnce(
    out,
    '      if(g[0].tipo===TIPOS.abono)g.slice(1).forEach(function(h){aliases.set(String(h.id),String(g[0].id));});',
    `      if(g[0].tipo===TIPOS.abono){
        g.slice(1).forEach(function(h){aliases.set(String(h.id),String(g[0].id));});
        if(g.length>1){
          var minT=Infinity,maxT=-Infinity;
          g.forEach(function(h){var rg=_rangoFechaHecho(h);if(rg[0]<minT)minT=rg[0];if(rg[1]>maxT)maxT=rg[1];});
          if(minT!==maxT)aliasFechaRango.set(String(g[0].id),[minT,maxT]);
        }
      }`,
    'cartera.js aliasFechaRango collect'
  );

  out = replaceOnce(
    out,
    '      var mov = { id: h.id, tipo: esCargo ? "cargo" : "abono", monto: aporta / 100,\n        motivo: d.motivo || "", quien: d.quien || "", fecha: h.ts };',
    `      var rgFecha = _rangoFechaHecho(h);
      var fechaMov = (h.ts != null && h.ts !== "") ? h.ts : (rgFecha[0] > 0 ? rgFecha[0] : h.ts);
      var mov = { id: h.id, tipo: esCargo ? "cargo" : "abono", monto: aporta / 100,
        motivo: d.motivo || "", quien: d.quien || "", fecha: fechaMov };
      var rango = aliasFechaRango.get(String(h.id)) || (rgFecha[0] !== rgFecha[1] ? rgFecha : null);
      if (!esCargo && rango) mov.fechaRango = rango;`,
    'cartera.js mov.fecha & fechaRango'
  );

  out = replaceOnce(
    out,
    '    movimientos.sort(function (a, b) { return a.fecha - b.fecha; });',
    '    movimientos.sort(function (a, b) { return (Number(a.fecha) || 0) - (Number(b.fecha) || 0); });',
    'cartera.js movimientos.sort'
  );

  return out;
}

function transformPlanPagos(src) {
  let out = src;

  out = replaceOnce(
    out,
    '  function fechaDe(h) {\n    return Number(h && (h.ts || h.fecha)) || 0;\n  }',
    `  function rangoFechaDe(h) {
    var raw = h && (h.ts != null && h.ts !== "" ? h.ts : h.fecha);
    if (raw == null || raw === "") return [0, 0];
    if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? [raw, raw] : [0, 0];
    if (typeof raw === "string") {
      var trimmed = raw.trim();
      if (!trimmed) return [0, 0];
      if (/^\\d{4}-\\d{2}-\\d{2}$/.test(trimmed)) {
        var p = trimmed.split("-").map(Number);
        var ini = new Date(p[0], p[1] - 1, p[2], 0, 0, 0, 0).getTime();
        var fin = new Date(p[0], p[1] - 1, p[2], 23, 59, 59, 999).getTime();
        return Number.isFinite(ini) && Number.isFinite(fin) ? [ini, fin] : [0, 0];
      }
      var num = Number(trimmed);
      if (Number.isFinite(num) && num > 0) return [num, num];
      var parsed = Date.parse(trimmed);
      return Number.isFinite(parsed) && parsed > 0 ? [parsed, parsed] : [0, 0];
    }
    var n = Number(raw);
    return Number.isFinite(n) && n > 0 ? [n, n] : [0, 0];
  }
  function fechaDe(h) {
    return rangoFechaDe(h)[0];
  }`,
    'plan-pagos.js fechaDe'
  );

  out = replaceOnce(
    out,
    '      var k = [h.tipo, d[campoDueno], d.monto, d.motivo || "", Math.floor((Number(h.ts) || 0) / 2000)].join("|");',
    '      var k = [h.tipo, d[campoDueno], d.monto, d.motivo || "", Math.floor(fechaDe(h) / 2000)].join("|");',
    'plan-pagos.js _sinDuplicados'
  );

  out = replaceOnce(
    out,
    '        return (contexto && C.saldoDesdeHechos ? C.saldoDesdeHechos(contexto.todos, duenoId, undefined, contexto.verificar) : C.saldoDeCliente(duenoId));',
    '        return Promise.resolve(contexto && C.saldoDesdeHechos ? C.saldoDesdeHechos(contexto.todos, duenoId, undefined, contexto.verificar) : C.saldoDeCliente(duenoId)).catch(function () { return { saldo: null, saldoProvisional: false, integridad: { ok: false, razon: "balance unavailable" } }; });',
    'plan-pagos.js saldoActual graceful degradation'
  );

  out = replaceOnce(
    out,
    `      return saldoActual(clienteId, contexto).then(function (cartera) {
        var saldo = cartera ? cartera.saldo : null;
        /* saldo >= 0 significa que no debe nada: el plan esta cumplido.
           null = no se pudo consultar, y entonces se sigue de largo. */
        if (saldo !== null && saldo >= 0) {
          return { hayPlan: true, estado: "cumplido", montoCuota: plan.montoCuota,
                   numCuotas: plan.numCuotas, montoTotal: plan.montoTotal,
                   frecuencia: plan.frecuencia, cuotasVencidas: plan.numCuotas,
                   esperadoAHoy: plan.montoTotal, abonadoDesdeElPlan: plan.montoTotal,
                   diferencia: 0, proximoVencimiento: null,
                   avisarDesdeDias: plan.avisarDesdeDias };
        }
        var lecturaAbonos = cartera && Array.isArray(cartera.movimientos)
          ? Promise.resolve(cartera.movimientos.filter(function (m) {
              return m.tipo === "abono" && Number(m.fecha) >= plan.creadoEn;
            }).reduce(function (a, m) { return a + Math.round(m.monto * 100); }, 0) / 100)
          : hechosDe(clienteId, contexto).then(function (hs) {
              return hs.filter(function (h) {
                return h.tipo === "cartera_abono" && fechaDe(h) >= plan.creadoEn;
              }).reduce(function (a, h) { return a + (Number(_d(h).monto) || 0); }, 0);
            });
        return lecturaAbonos.then(function (abonado) {`,
    `      return saldoActual(clienteId, contexto).then(function (cartera) {
        var saldo = cartera ? cartera.saldo : null;
        var saldoProvisional = !!(cartera && cartera.saldoProvisional);
        var integridadPendiente = !!(cartera && cartera.integridad && cartera.integridad.ok === false);
        var vencidas = cuotasVencidasA(plan, hoy);
        var esperado = vencidas === plan.numCuotas ? plan.montoTotal :
          Math.min(plan.montoTotal, +(vencidas * plan.montoCuota).toFixed(2));
        if (saldoProvisional || integridadPendiente) {
          return {
            hayPlan: true,
            montoCuota: plan.montoCuota,
            numCuotas: plan.numCuotas,
            montoTotal: plan.montoTotal,
            frecuencia: plan.frecuencia,
            cuotasVencidas: vencidas,
            esperadoAHoy: esperado,
            abonadoDesdeElPlan: null,
            diferencia: null,
            estado: "en_revision",
            provisional: true,
            saldoProvisional: saldoProvisional,
            integridadPendiente: integridadPendiente,
            fechaAmbigua: false,
            razonProvisional: saldoProvisional ? "saldo_provisional" : "integridad_pendiente",
            proximoVencimiento: proximoVencimiento(plan, hoy),
            avisarDesdeDias: plan.avisarDesdeDias
          };
        }
        /* saldo >= 0 (verified, non-provisional) means nothing is owed: plan is fulfilled.
           null = Cartera unavailable; continue with local facts. */
        if (saldo !== null && saldo >= 0) {
          return { hayPlan: true, estado: "cumplido", montoCuota: plan.montoCuota,
                   numCuotas: plan.numCuotas, montoTotal: plan.montoTotal,
                   frecuencia: plan.frecuencia, cuotasVencidas: plan.numCuotas,
                   esperadoAHoy: plan.montoTotal, abonadoDesdeElPlan: plan.montoTotal,
                   diferencia: 0, proximoVencimiento: null,
                   avisarDesdeDias: plan.avisarDesdeDias };
        }
        var fechaAmbigua = false;
        var lecturaAbonos = cartera && Array.isArray(cartera.movimientos)
          ? Promise.resolve(cartera.movimientos.filter(function (m) {
              if (m.tipo !== "abono") return false;
              if (Array.isArray(m.fechaRango)) {
                if (m.fechaRango[0] < plan.creadoEn && m.fechaRango[1] >= plan.creadoEn) {
                  fechaAmbigua = true;
                  return false;
                }
                return m.fechaRango[0] >= plan.creadoEn;
              }
              return Number(m.fecha) >= plan.creadoEn;
            }).reduce(function (a, m) { return a + Math.round(m.monto * 100); }, 0) / 100)
          : hechosDe(clienteId, contexto).then(function (hs) {
              return hs.filter(function (h) {
                if (h.tipo !== "cartera_abono") return false;
                var rg = rangoFechaDe(h);
                if (rg[0] !== rg[1] && rg[0] < plan.creadoEn && rg[1] >= plan.creadoEn) {
                  fechaAmbigua = true;
                  return false;
                }
                return rg[0] >= plan.creadoEn;
              }).reduce(function (a, h) { return a + (Number(_d(h).monto) || 0); }, 0);
            });
        return lecturaAbonos.then(function (abonado) {
        if (fechaAmbigua) {
          return {
            hayPlan: true,
            montoCuota: plan.montoCuota,
            numCuotas: plan.numCuotas,
            montoTotal: plan.montoTotal,
            frecuencia: plan.frecuencia,
            cuotasVencidas: vencidas,
            esperadoAHoy: esperado,
            abonadoDesdeElPlan: null,
            diferencia: null,
            estado: "en_revision",
            provisional: true,
            saldoProvisional: false,
            integridadPendiente: false,
            fechaAmbigua: true,
            razonProvisional: "fecha_ambigua",
            proximoVencimiento: proximoVencimiento(plan, hoy),
            avisarDesdeDias: plan.avisarDesdeDias
          };
        }`,
    'plan-pagos.js estadoDelPlan provisional & ambiguous dates'
  );

  out = replaceOnce(
    out,
    `        var vencidas = cuotasVencidasA(plan, hoy);
        var esperado = vencidas === plan.numCuotas ? plan.montoTotal :
          Math.min(plan.montoTotal, +(vencidas * plan.montoCuota).toFixed(2));
        var diferencia = +(abonado - esperado).toFixed(2);`,
    '        var diferencia = +(abonado - esperado).toFixed(2);',
    'plan-pagos.js remove duplicate vencidas/esperado'
  );

  return out;
}

function transformPlanPagosUI(src) {
  let out = src;

  out = replaceOnce(
    out,
    `    /* The plan is done: nothing is owed. No more payments get announced. */
    cumplido:   { bg: "#00C87A", txt: "paid off" }
  };`,
    `    /* The plan is done: nothing is owed. No more payments get announced. */
    cumplido:    { bg: "#00C87A", txt: "paid off" },
    en_revision: { bg: "#19354B", txt: "Verify balance", txtEs: "Verificar saldo", txtFecha: "Verify plan dates", txtFechaEs: "Verificar fechas" }
  };`,
    'plan-pagos-ui.js COLORES'
  );

  out = replaceOnce(
    out,
    `      var c = COLORES[e.estado] || COLORES.al_dia;
      var extra = e.diferencia < 0 ? " " + fmt(-e.diferencia) : (e.diferencia > 0 ? " " + fmt(e.diferencia) : "");
      var s = document.createElement("span");
      if (avisar || e.estado !== "atrasado") {
        s.id = "pp-chip-" + clienteId;
        s.className = "pp-chip";
        s.style.background = c.bg;
        s.style.marginLeft = "8px";
        s.textContent = c.txt + extra;
        el.appendChild(s);
      }`,
    `      var c = COLORES[e.estado] || COLORES.en_revision;
      var esChip = global.OCI18n && global.OCI18n.locale && String(global.OCI18n.locale()).startsWith("es");
      var esAmbigua = e.estado === "en_revision" && (e.fechaAmbigua || e.razonProvisional === "fecha_ambigua");
      var etiqueta = esAmbigua ? (esChip ? c.txtFechaEs : c.txtFecha) : ((esChip && c.txtEs) ? c.txtEs : c.txt);
      var extra = e.estado === "en_revision" ? "" : (e.diferencia < 0 ? " " + fmt(-e.diferencia) : (e.diferencia > 0 ? " " + fmt(e.diferencia) : ""));
      var s = document.createElement("span");
      if (avisar || e.estado !== "atrasado") {
        s.id = "pp-chip-" + clienteId;
        s.className = "pp-chip";
        s.style.background = c.bg;
        s.style.marginLeft = "8px";
        s.textContent = etiqueta + extra;
        el.appendChild(s);
      }`,
    'plan-pagos-ui.js adornar'
  );

  out = replaceOnce(
    out,
    `        return Promise.all([global.AMG.PlanPagos.estadoDelPlan(clienteId), referenciasListas]).then(function (resultados) {
          var e = resultados[0];
          var t = debe > 0 ? "Owes " + fmt(debe) + "." : "No outstanding balance.";
          if (e.hayPlan && e.diferencia < 0) {
            var falta = -e.diferencia;
            t += " " + fmt(falta) + " would bring them current.";
            if (!anterior && !pendienteAsignacion && !elegidos.length && !q("pp-ab-monto").value) q("pp-ab-monto").value = falta.toFixed(2);
          } else if (e.hayPlan) {
            t += " They are " + (e.diferencia > 0 ? "ahead of" : "on track with") + " their plan.";
          }`,
    `        var estadoSeguro = Promise.resolve().then(function () {
          return global.AMG && global.AMG.PlanPagos && global.AMG.PlanPagos.estadoDelPlan
            ? global.AMG.PlanPagos.estadoDelPlan(clienteId)
            : { hayPlan: false, estado: "sin_plan" };
        }).catch(function () { return { hayPlan: false, estado: "sin_plan" }; });
        return Promise.all([estadoSeguro, referenciasListas]).then(function (resultados) {
          var e = resultados[0] || { hayPlan: false, estado: "sin_plan" };
          var t = debe > 0 ? "Owes " + fmt(debe) + "." : "No outstanding balance.";
          if (e.hayPlan && e.estado === "en_revision") {
            var porFecha = !!(e.fechaAmbigua || e.razonProvisional === "fecha_ambigua");
            t += porFecha
              ? (es ? " Revisa las fechas del historial antes de marcar el plan al día." : " Check payment dates in history before marking the plan current.")
              : (es ? " Verifica el saldo en el historial antes de marcar el plan al día." : " Verify balance in history before marking the plan current.");
          } else if (e.hayPlan && e.diferencia < 0) {
            var falta = -e.diferencia;
            t += " " + fmt(falta) + " would bring them current.";
            if (!anterior && !pendienteAsignacion && !elegidos.length && !q("pp-ab-monto").value) q("pp-ab-monto").value = falta.toFixed(2);
          } else if (e.hayPlan) {
            t += " They are " + (e.diferencia > 0 ? "ahead of" : "on track with") + " their plan.";
          }`,
    'plan-pagos-ui.js modalAbonar graceful degradation & scent'
  );

  return out;
}

function transformAppInline(src) {
  let out = src;

  out = replaceOnce(
    out,
    `    const debe = info.saldo < 0;
    const color = debe ? "#E8365D" : "#00704A";
    // BUG FIX (JFC 2026-09-02): esta línea se borró por accidente en v1.7.79, así
    // que \`texto\` quedaba indefinido → ReferenceError → el saldo NO se pintaba
    // (ni crédito a favor ni deuda). Restaurada.
    const texto = info.saldo === 0
      ? (integridadPendiente ? \`\${es ? 'Saldo registrado' : 'Recorded balance'} \${fmtMoney(0)}\` : \`\${es ? 'Cuenta saldada · Pagado' : 'Account settled · Paid'} · \${fmtMoney(0)}\`)
      : debe ? \`\${es ? "Deuda" : "Debt"} \${fmtMoney(-info.saldo)}\` : \`\${es ? "Pagado · Saldo a favor" : "Paid · Credit balance"} \${fmtMoney(info.saldo)}\`;`,
    `    const debe = info.saldo < 0;
    const color = debe ? "#E8365D" : (integridadPendiente ? "#19354B" : "#00704A");
    // BUG FIX (JFC 2026-09-02): esta línea se borró por accidente en v1.7.79, así
    // que \`texto\` quedaba indefinido → ReferenceError → el saldo NO se pintaba
    // (ni crédito a favor ni deuda). Restaurada.
    const texto = info.saldo === 0
      ? (integridadPendiente ? \`\${es ? 'Saldo registrado' : 'Recorded balance'} \${fmtMoney(0)}\` : \`\${es ? 'Cuenta saldada · Pagado' : 'Account settled · Paid'} · \${fmtMoney(0)}\`)
      : debe ? \`\${es ? "Deuda" : "Debt"} \${fmtMoney(-info.saldo)}\`
      : (integridadPendiente ? \`\${es ? 'Saldo registrado' : 'Recorded balance'} \${fmtMoney(info.saldo)}\` : \`\${es ? "Pagado · Saldo a favor" : "Paid · Credit balance"} \${fmtMoney(info.saldo)}\`);`,
    'src/app/app-inline-01.js pintarSaldoCartera'
  );

  return out;
}

module.exports = {
  transformCartera,
  transformPlanPagos,
  transformPlanPagosUI,
  transformAppInline
};

if (require.main === module) {
  const productDir = path.resolve(process.env.PRODUCT_DIR);
  const targets = [
    ['docs/cartera.js', transformCartera],
    ['docs/plan-pagos.js', transformPlanPagos],
    ['docs/plan-pagos-ui.js', transformPlanPagosUI],
    ['src/app/app-inline-01.js', transformAppInline]
  ];
  for (const [rel, fn] of targets) {
    const full = path.join(productDir, rel);
    const before = fs.readFileSync(full, 'utf8');
    const after = fn(before);
    assert.notEqual(before, after, 'No-op transform on ' + rel);
    fs.writeFileSync(full, after);
  }
  console.log('Applied FIADO-PLAN-PROVISIONAL-01 exact transforms cleanly to 4 source files.');
}
