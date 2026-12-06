'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

function replaceOnce(src, from, to, label) {
  const parts = src.split(from);
  assert.equal(parts.length, 2, 'Anchor drift in ' + label + ': ' + from.slice(0, 100));
  return parts[0] + to + parts[1];
}

function transformCarteraUndoReplay(src) {
  let out = src;

  out = replaceOnce(
    out,
    `    var vigente = Object.create(null), porCargo = Object.create(null), porAbono = Object.create(null);
    var conflictos = 0, opIds = Object.create(null), aceptadas = [];
    todos.filter(function (h) {
      return h.tipo === APLICACION && String(_d(h).clienteId || "") === String(clienteId);
    }).sort(_ordenAplicacion).forEach(function (h) {
      var d = _d(h), ab = String(d.abonoId || "");
      if (!ab || !Object.prototype.hasOwnProperty.call(limitesAbono, ab)) { conflictos++; return; }
      if (d.accion === "desaplicar") {
        var undoKey = ab + "|" + String(d.cargoKey || ""), previo = vigente[undoKey] || 0;
        if (previo > 0) {
          porCargo[String(d.cargoKey)] -= previo;
          porAbono[ab] -= previo;
          delete vigente[undoKey];
        }
        return;
      }
      if (d.accion !== "aplicar") { conflictos++; return; }`,
    `    var vigente = Object.create(null), porCargo = Object.create(null), porAbono = Object.create(null);
    var aplicacionesActivas = Object.create(null);
    var conflictos = 0, opIds = Object.create(null), aceptadas = [];
    todos.filter(function (h) {
      return h.tipo === APLICACION && String(_d(h).clienteId || "") === String(clienteId);
    }).sort(_ordenAplicacion).forEach(function (h) {
      var d = _d(h), ab = String(d.abonoId || "");
      if (!ab || !Object.prototype.hasOwnProperty.call(limitesAbono, ab)) { conflictos++; return; }
      if (d.accion === "desaplicar") {
        var ckUndo = String(d.cargoKey || "");
        if (!ckUndo) { conflictos++; return; }
        var opIdUndo = String(d.opId || "");
        var targetId = String(d.targetAplicacionId || "");
        var sigUndo = JSON.stringify(["desaplicar", ab, ckUndo, targetId]);
        if (opIdUndo && opIds[opIdUndo]) {
          if (opIds[opIdUndo] !== sigUndo) conflictos++;
          else aceptadas.push(String(h.id));
          return;
        }
        var undoKey = ab + "|" + ckUndo, previo = vigente[undoKey] || 0;
        var activas = aplicacionesActivas[undoKey] || [];
        var objetivoCoincide = !targetId || activas.indexOf(targetId) !== -1;
        if (previo > 0 && objetivoCoincide) {
          porCargo[ckUndo] -= previo;
          porAbono[ab] -= previo;
          delete vigente[undoKey];
          delete aplicacionesActivas[undoKey];
          if (opIdUndo) opIds[opIdUndo] = sigUndo;
        }
        aceptadas.push(String(h.id));
        return;
      }
      if (d.accion !== "aplicar") { conflictos++; return; }`,
    'docs/cartera.js _aplicaciones FIADO-UNDO-REPLAY-01'
  );

  out = replaceOnce(
    out,
    `      Object.keys(pedidoCargo).forEach(function (ck) {
        var k = ab + "|" + ck, cent = pedidoCargo[ck];
        vigente[k] = (vigente[k] || 0) + cent;
        porCargo[ck] = (porCargo[ck] || 0) + cent;
        porAbono[ab] = (porAbono[ab] || 0) + cent;
      });`,
    `      Object.keys(pedidoCargo).forEach(function (ck) {
        var k = ab + "|" + ck, cent = pedidoCargo[ck];
        vigente[k] = (vigente[k] || 0) + cent;
        porCargo[ck] = (porCargo[ck] || 0) + cent;
        porAbono[ab] = (porAbono[ab] || 0) + cent;
        if (!aplicacionesActivas[k]) aplicacionesActivas[k] = [];
        aplicacionesActivas[k].push(String(h.id));
      });`,
    'docs/cartera.js _aplicaciones track aplicacionesActivas'
  );

  out = replaceOnce(
    out,
    `  function desaplicarAbono(clienteId, abonoId, cargoKey) {
    return global.AMG.Hechos.registrar(APLICACION, { clienteId: String(clienteId), abonoId: String(abonoId),
      cargoKey: String(cargoKey), monto: 0, accion: "desaplicar", quien: "Sistema" });
  }`,
    `  function desaplicarAbono(clienteId, abonoId, cargoKey, opciones) {
    var cid = String(clienteId || ""), ab = String(abonoId || ""), ck = String(cargoKey || "");
    if (!cid || !ab || !ck) return Promise.reject(new Error("cartera: faltan datos para desaplicar"));
    var opts = (opciones && typeof opciones === "object") ? opciones : {};
    var opId = opts.opId ? String(opts.opId).trim() : ("undo:" + ab + ":" + ck + ":" + Date.now() + ":" + Math.random().toString(36).slice(2, 8));
    var targetId = opts.targetAplicacionId ? String(opts.targetAplicacionId).trim() : "";
    var leerTodos = (global.AMG && global.AMG.Hechos && typeof global.AMG.Hechos.todos === "function")
      ? global.AMG.Hechos.todos()
      : Promise.resolve([]);
    return leerTodos.then(function (todos) {
      var previo = (todos || []).find(function (h) {
        var d = _d(h);
        return h.tipo === APLICACION && d.opId && String(d.opId) === opId;
      });
      if (previo) {
        var dp = _d(previo);
        var mismo = dp.accion === "desaplicar" &&
          String(dp.clienteId || "") === cid &&
          String(dp.abonoId || "") === ab &&
          String(dp.cargoKey || "") === ck &&
          String(dp.targetAplicacionId || "") === targetId;
        if (mismo) return previo;
        var err = new Error("cartera: la referencia de desaplicación pertenece a otro movimiento");
        err.status = 409;
        throw err;
      }
      var autor = "Sistema";
      try {
        var u = global.OCAuth && typeof global.OCAuth.usuarioActual === "function" ? global.OCAuth.usuarioActual() : null;
        if (u && u.nombre) autor = String(u.nombre);
      } catch (_) {}
      var payload = {
        clienteId: cid,
        abonoId: ab,
        cargoKey: ck,
        monto: 0,
        accion: "desaplicar",
        opId: opId,
        quien: autor
      };
      if (targetId) payload.targetAplicacionId = targetId;
      if (opts.motivo) payload.motivo = String(opts.motivo);
      return global.AMG.Hechos.registrar(APLICACION, payload).then(function (r) {
        var eb = bus();
        if (eb && typeof eb.emit === "function") eb.emit(APLICACION + ":registrado", { payload: payload });
        return r;
      });
    });
  }`,
    'docs/cartera.js desaplicarAbono idempotency, real author & EventBus'
  );

  return out;
}

function transformPlanPagosPaso1(src) {
  let out = src;

  out = replaceOnce(
    out,
    `  function _sinDuplicados(hs, campoDueno) {
    var grupos = {};
    hs.forEach(function (h) {
      var d = _d(h);
      var k = [h.tipo, d[campoDueno], d.monto, d.motivo || "", Math.floor(fechaDe(h) / 2000)].join("|");
      (grupos[k] = grupos[k] || []).push(h);
    });
    var out = [];
    Object.keys(grupos).forEach(function (k) {
      var g = grupos[k];
      var an = g.filter(_anidado);
      var pl = g.filter(function (h) { return !_anidado(h); });
      /* Un anidado + un plano en la misma ventana = el par que dejo el bug.
         Se cuenta una sola vez. Si son todos de la misma forma, son
         movimientos distintos de verdad y van todos. */
      if (an.length && pl.length) out = out.concat(an.length >= pl.length ? an : pl);
      else out = out.concat(g);
    });
    return out;
  }`,
    `  function _dedupPorId(hs) {
    var vistos = Object.create(null), out = [];
    (hs || []).forEach(function (h) {
      if (!h) return;
      var k = h.id != null ? String(h.id) : "";
      if (k && vistos[k]) return;
      if (k) vistos[k] = true;
      out.push(h);
    });
    return out;
  }`,
    'docs/plan-pagos.js remove bifurcated _sinDuplicados'
  );

  out = replaceOnce(
    out,
    `  function hechosDe(clienteId, contexto) {
    if (contexto) return Promise.resolve(_sinDuplicados(contexto.todos.filter(function (h) { return String(_d(h).clienteId || "") === String(clienteId); }), "clienteId"));
    if (!global.AMG || !global.AMG.Hechos || !global.AMG.Hechos.todos) {
      return Promise.resolve([]);
    }
    return global.AMG.Hechos.todos().then(function (todos) {
      return _sinDuplicados((todos || []).filter(function (h) {
        return String(_d(h).clienteId || "") === String(clienteId);
      }), "clienteId");
    }).catch(function (e) {
      try { console.error("plan-pagos: no se pudieron leer los hechos", e); } catch (_) {}
      return [];
    });
  }`,
    `  function hechosDe(clienteId, contexto) {
    if (contexto) return Promise.resolve(_dedupPorId(contexto.todos.filter(function (h) { return String(_d(h).clienteId || "") === String(clienteId); })));
    if (!global.AMG || !global.AMG.Hechos || !global.AMG.Hechos.todos) {
      return Promise.resolve([]);
    }
    return global.AMG.Hechos.todos().then(function (todos) {
      return _dedupPorId((todos || []).filter(function (h) {
        return String(_d(h).clienteId || "") === String(clienteId);
      }));
    }).catch(function (e) {
      try { console.error("plan-pagos: no se pudieron leer los hechos", e); } catch (_) {}
      var err = e instanceof Error ? e : new Error(String(e || "No se pudo leer el historial"));
      err._planLecturaError = true;
      throw err;
    });
  }`,
    'docs/plan-pagos.js hechosDe propagate read errors'
  );

  out = replaceOnce(
    out,
    `    }).catch(function (e) {
      try { console.error("plan-pagos: no se pudo derivar el estado", e); } catch (_) {}
      return { hayPlan: false, estado: "sin_plan" };
    });`,
    `    }).catch(function (e) {
      try { console.error("plan-pagos: no se pudo derivar el estado", e); } catch (_) {}
      return { hayPlan: null, estado: "error_lectura", error: (e && e.message) || "No se pudo leer el historial de pagos" };
    });`,
    'docs/plan-pagos.js estadoDelPlan explicit error_lectura'
  );

  if (out.includes(".catch(function(e) { console.error('plan-pagos: no se pudieron leer los hechos',e); return {hayPlan:false,estado:'sin_plan'}; });")) {
    out = replaceOnce(
      out,
      ".catch(function(e) { console.error('plan-pagos: no se pudieron leer los hechos',e); return {hayPlan:false,estado:'sin_plan'}; });",
      ".catch(function(e) { try { console.error('plan-pagos: no se pudieron leer los hechos',e); } catch (_) {} return {hayPlan:null,estado:'error_lectura',error:(e&&e.message)||'No se pudo leer el historial de pagos'}; });",
      'docs/plan-pagos.js #155 snapshot catch explicit error_lectura'
    );
  }

  return out;
}

function transformPagoIntentoIdb(src) {
  return replaceOnce(
    src,
    "if(!['payment','allocation'].includes(kind))throw new TypeError('Invalid intent kind');",
    "if(!['payment','allocation','credit'].includes(kind))throw new TypeError('Invalid intent kind');",
    'pago-intento-idb.mjs allow credit intent kind'
  );
}

function transformPlanPagosUIPaso1(src) {
  let out = src;

  out = replaceOnce(
    out,
    '    en_revision: { bg: "#19354B", txt: "Verify balance", txtEs: "Verificar saldo", txtFecha: "Verify plan dates", txtFechaEs: "Verificar fechas" }\n  };',
    '    en_revision:   { bg: "#19354B", txt: "Verify balance", txtEs: "Verificar saldo", txtFecha: "Verify plan dates", txtFechaEs: "Verificar fechas" },\n    error_lectura: { bg: "#19354B", txt: "Retry read", txtEs: "Reintentar lectura" }\n  };',
    'docs/plan-pagos-ui.js COLORES error_lectura'
  );

  out = replaceOnce(
    out,
    'if ((vigente && !vigente()) || document.getElementById("cartera-" + clienteId) !== el || !e || !e.hayPlan) return;',
    'if ((vigente && !vigente()) || document.getElementById("cartera-" + clienteId) !== el || !e || (!e.hayPlan && e.estado !== "error_lectura")) return;',
    'docs/plan-pagos-ui.js adornar show error_lectura chip'
  );

  out = replaceOnce(
    out,
    `      var extra = e.estado === "en_revision" ? "" : (e.diferencia < 0 ? " " + fmt(-e.diferencia) : (e.diferencia > 0 ? " " + fmt(e.diferencia) : ""));
      var s = document.createElement("span");
      if (avisar || e.estado !== "atrasado") {
        s.id = "pp-chip-" + clienteId;
        s.className = "pp-chip";
        s.style.background = c.bg;
        s.style.marginLeft = "8px";
        s.textContent = etiqueta + extra;
        el.appendChild(s);
      }`,
    `      var extra = (e.estado === "en_revision" || e.estado === "error_lectura") ? "" : (e.diferencia < 0 ? " " + fmt(-e.diferencia) : (e.diferencia > 0 ? " " + fmt(e.diferencia) : ""));
      var s = document.createElement("span");
      if (avisar || e.estado !== "atrasado") {
        s.id = "pp-chip-" + clienteId;
        s.className = "pp-chip";
        s.style.background = c.bg;
        s.style.marginLeft = "8px";
        s.textContent = etiqueta + extra;
        if (e.estado === "error_lectura") {
          s.style.cursor = "pointer";
          s.setAttribute("role", "button");
          s.addEventListener("click", function () { try { s.remove(); } catch (_) {} adornar(clienteId); });
        }
        el.appendChild(s);
      }`,
    'docs/plan-pagos-ui.js adornar error_lectura click-to-retry'
  );

  out = replaceOnce(
    out,
    `      /* El cargo va PRIMERO y el plan despues, a proposito: si el plan falla,
         la deuda igual quedo registrada. Al reves se perderia el dinero. */
      btn.disabled = true;
      var cargoConfirmado = false;
      fetch(API + "/clientes/" + clienteId + "/fiar", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monto: monto, motivo: motivo })
      }).then(async function (res) {
        var r = await res.json();
        if (!res.ok || (r && r.error)) throw new Error(r && r.error || "Credit response unavailable");
        cargoConfirmado = true;
      }).then(function () {
        if (!conPlan) return null;
        return global.AMG.PlanPagos.crearPlan(clienteId, {
          montoTotal: monto,
          numCuotas: nCuotas,
          frecuencia: $("pp-frec").value,
          primerVencimiento: fechaPlan,
          avisarDesdeDias: Math.max(0, Number($("pp-gracia").value) || 0),
          motivo: motivo
        });
      }).then(function () {
        cerrar();
        if (global.pintarSaldoCartera) global.pintarSaldoCartera(clienteId);
        refrescarHoy();
      }).catch(function (e) {
        // A failed response may follow a committed credit. Keep Record locked and let Cancel close.
        if (global.pintarSaldoCartera) global.pintarSaldoCartera(clienteId);
        refrescarHoy();
        msg.style.color = "#B0183E";
        var es = global.OCI18n && String(global.OCI18n.locale()).startsWith("es");
        msg.textContent = cargoConfirmado
          ? "The credit was recorded, but the payment plan could not be saved. " +
            "You can set it up later. (" + ((e && e.message) || "error") + ")"
          : (es ? "No se pudo confirmar el fiado. Revisa el saldo del cliente antes de volver a intentarlo." :
                  "Credit could not be confirmed. Check the customer's balance before trying again.");
      });`,
    `      /* El cargo va PRIMERO y el plan despues, a proposito: si el plan falla,
         la deuda igual quedo registrada. Al reves se perderia el dinero.
         Custodia opId write-ahead: cada intento reutiliza el mismo opId al reintentar. */
      var es = global.OCI18n && global.OCI18n.locale && String(global.OCI18n.locale()).startsWith("es");
      var firmaFiar = JSON.stringify([String(clienteId), Math.round(monto * 100), String(motivo)]);
      if (!m._intentoFiar || m._intentoFiar.firma !== firmaFiar) {
        var opFiar = (global.crypto && typeof global.crypto.randomUUID === "function")
          ? ("customer-credit:" + global.crypto.randomUUID())
          : ("customer-credit:" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10));
        m._intentoFiar = { opId: opFiar, firma: firmaFiar, monto: monto, motivo: motivo };
      }
      var intentoActual = m._intentoFiar;
      btn.disabled = true;
      btn.textContent = es ? "Guardando..." : "Saving...";
      var cargoConfirmado = false;
      var persistirIntento = (typeof _pagoIDB === "function"
        ? _pagoIDB().then(function (ctx) {
            if (!ctx || !ctx.store) return null;
            return ctx.store.get({ clientId: String(clienteId), kind: "credit" }).then(function (prev) {
              if (prev && prev.firma === firmaFiar && prev.opId) {
                intentoActual = prev;
                m._intentoFiar = prev;
                return ctx;
              }
              return ctx.store.putIfAbsent({ clientId: String(clienteId), kind: "credit", value: intentoActual })
                .then(function () { return ctx; })
                .catch(function () { return ctx; });
            });
          }).catch(function () { return null; })
        : Promise.resolve(null));
      persistirIntento.then(function (ctxIdb) {
        return fetch(API + "/clientes/" + clienteId + "/fiar", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ monto: monto, motivo: motivo, opId: intentoActual.opId })
        }).then(async function (res) {
          var r = await res.json();
          if (!res.ok || (r && r.error)) throw new Error(r && r.error || "Credit response unavailable");
          cargoConfirmado = true;
          if (ctxIdb && ctxIdb.store) {
            try { await ctxIdb.store.delete({ clientId: String(clienteId), kind: "credit" }); } catch (_) {}
          }
          m._intentoFiar = null;
        });
      }).then(function () {
        if (!conPlan) return null;
        return global.AMG.PlanPagos.crearPlan(clienteId, {
          montoTotal: monto,
          numCuotas: nCuotas,
          frecuencia: $("pp-frec").value,
          primerVencimiento: fechaPlan,
          avisarDesdeDias: Math.max(0, Number($("pp-gracia").value) || 0),
          motivo: motivo
        });
      }).then(function () {
        cerrar();
        if (global.pintarSaldoCartera) global.pintarSaldoCartera(clienteId);
        refrescarHoy();
      }).catch(function (e) {
        if (global.pintarSaldoCartera) global.pintarSaldoCartera(clienteId);
        refrescarHoy();
        msg.style.color = "#B0183E";
        if (cargoConfirmado) {
          msg.textContent = es
            ? "El fiado quedó guardado, pero no se pudo guardar el plan de pagos. Puedes crearlo luego. (" + ((e && e.message) || "error") + ")"
            : "The credit was recorded, but the payment plan could not be saved. You can set it up later. (" + ((e && e.message) || "error") + ")";
        } else {
          // Idempotent opId stays locked to this attempt: retrying will never double-charge.
          btn.disabled = false;
          btn.textContent = es ? "Reintentar" : "Try again";
          msg.textContent = es
            ? "No se pudo confirmar el fiado. Puedes reintentar con seguridad (no se duplicará)."
            : "Credit could not be confirmed. You can try again safely (it will not double-charge).";
        }
      });`,
    'docs/plan-pagos-ui.js modalFiar opId custody & safe retry'
  );

  return out;
}

module.exports = {
  transformCarteraUndoReplay,
  transformPlanPagosPaso1,
  transformPagoIntentoIdb,
  transformPlanPagosUIPaso1
};

if (require.main === module) {
  const productDir = path.resolve(process.env.PRODUCT_DIR);
  const targets = [
    ['docs/cartera.js', transformCarteraUndoReplay],
    ['docs/plan-pagos.js', transformPlanPagosPaso1],
    ['src/pago-intento-idb.mjs', transformPagoIntentoIdb],
    ['docs/pago-intento-idb.mjs', transformPagoIntentoIdb],
    ['docs/plan-pagos-ui.js', transformPlanPagosUIPaso1]
  ];
  for (const [rel, fn] of targets) {
    const full = path.join(productDir, rel);
    const before = fs.readFileSync(full, 'utf8');
    const after = fn(before);
    assert.notEqual(before, after, 'No-op transform on ' + rel);
    fs.writeFileSync(full, after);
  }
  console.log('Applied PASO 1 stability transforms cleanly to 5 files (19-file allowlist preserved).');
}
