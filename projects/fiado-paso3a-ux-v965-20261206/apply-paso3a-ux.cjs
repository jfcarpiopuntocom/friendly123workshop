'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

function replaceOnce(src, from, to, label) {
  const parts = src.split(from);
  assert.equal(parts.length, 2, 'Anchor drift in ' + label + ': ' + from.slice(0, 100));
  return parts[0] + to + parts[1];
}

function transformCarteraPaso3A(src) {
  let out = src;

  out = replaceOnce(
    out,
    '  var APLICACION = "cartera_aplicacion";',
    '  var APLICACION = "cartera_aplicacion";\n  var REVERSO_ABONO = "cartera_reverso_abono";\n  var METODOS_PAGO = { efectivo: true, transferencia: true, tarjeta: true, saldo_a_favor: true };',
    'docs/cartera.js constants REVERSO_ABONO & METODOS_PAGO'
  );

  out = replaceOnce(
    out,
    '    if (relacion && relacion.opId) payload.opId = String(relacion.opId);',
    '    if (relacion && relacion.opId) payload.opId = String(relacion.opId);\n    if (tipo === "abono" && relacion && relacion.metodoPago && METODOS_PAGO[String(relacion.metodoPago)]) {\n      payload.metodoPago = String(relacion.metodoPago);\n    }',
    'docs/cartera.js registrarMovimiento optional metodoPago'
  );

  out = replaceOnce(
    out,
    '    var vinculosFactsByClient = new Map();',
    '    var vinculosFactsByClient = new Map();\n    var reversosByClient = new Map();',
    'docs/cartera.js _obtenerIndiceSnapshot reversosByClient init'
  );

  out = replaceOnce(
    out,
    `      } else if (h.tipo === VINCULO) {
        if (cid) {
          var vArr = vinculosFactsByClient.get(cid);
          if (!vArr) { vArr = []; vinculosFactsByClient.set(cid, vArr); }
          vArr.push(h);
        }
      }`,
    `      } else if (h.tipo === VINCULO) {
        if (cid) {
          var vArr = vinculosFactsByClient.get(cid);
          if (!vArr) { vArr = []; vinculosFactsByClient.set(cid, vArr); }
          vArr.push(h);
        }
      } else if (h.tipo === REVERSO_ABONO) {
        if (cid) {
          var rArr = reversosByClient.get(cid);
          if (!rArr) { rArr = []; reversosByClient.set(cid, rArr); }
          rArr.push(h);
        }
      }`,
    'docs/cartera.js _obtenerIndiceSnapshot collect cartera_reverso_abono'
  );

  out = replaceOnce(
    out,
    '      vinculosFactsByClient: vinculosFactsByClient,',
    '      vinculosFactsByClient: vinculosFactsByClient,\n      reversosByClient: reversosByClient,',
    'docs/cartera.js _obtenerIndiceSnapshot export reversosByClient'
  );

  out = replaceOnce(
    out,
    '      var mov = { id: h.id, tipo: esCargo ? "cargo" : "abono", monto: aporta / 100,\n        motivo: d.motivo || "", quien: d.quien || "", fecha: fechaMov };\n      if (!esCargo && rango) mov.fechaRango = rango;',
    '      var mov = { id: h.id, tipo: esCargo ? "cargo" : "abono", monto: aporta / 100,\n        motivo: d.motivo || "", quien: d.quien || "", fecha: fechaMov };\n      if (!esCargo && d.metodoPago) mov.metodoPago = String(d.metodoPago);\n      if (!esCargo && rango) mov.fechaRango = rango;',
    'docs/cartera.js calcularSaldo expose metodoPago on abono movement'
  );

  out = replaceOnce(
    out,
    '    _marcarConsumos(movimientos, clientApps, clienteId);',
    `    var rawReversos = idx.reversosByClient.get(cidStr) || [];
    var abonosRevertidos = Object.create(null);
    if (rawReversos.length) {
      var abonosPorId = Object.create(null);
      for (var ai = 0; ai < movimientos.length; ai++) {
        if (movimientos[ai].tipo === "abono") abonosPorId[String(movimientos[ai].id)] = movimientos[ai];
      }
      var revOpVistos = Object.create(null);
      for (var rvi = 0; rvi < rawReversos.length; rvi++) {
        var rh = rawReversos[rvi], rd = _d(rh);
        var rop = rd.opId ? String(rd.opId) : "";
        if (rop && revOpVistos[rop]) continue;
        var origAbId = String(rd.abonoId || "");
        var canonAbId = aliases.get(origAbId) || origAbId;
        var abOrig = abonosPorId[canonAbId];
        if (!abOrig || abonosRevertidos[canonAbId]) continue;
        var revCent = _centavos(rd.monto || abOrig.monto);
        if (revCent <= 0 || revCent > _centavos(abOrig.monto)) continue;
        if (rop) revOpVistos[rop] = true;
        abonosRevertidos[canonAbId] = true;
        centavos -= revCent;
        abOrig.revertido = true;
        var revFecha = (rh.ts != null && rh.ts !== "") ? rh.ts : (hasAliasFecha ? _rangoFechaHecho(rh)[0] : 0);
        movimientos.push({
          id: rh.id,
          tipo: "reverso_abono",
          monto: revCent / 100,
          motivo: "DEV ABONO" + (rd.motivo ? " · " + String(rd.motivo) : ""),
          quien: rd.quien || "",
          fecha: revFecha,
          abonoId: canonAbId,
          metodoPago: rd.metodoPago || abOrig.metodoPago || ""
        });
      }
      if (Object.keys(abonosRevertidos).length) {
        movimientos.sort(function (a, b) { return (Number(a.fecha) || 0) - (Number(b.fecha) || 0); });
        clientApps = clientApps.filter(function (h) {
          var d = _d(h), ab = aliases.get(String(d.abonoId || "")) || String(d.abonoId || "");
          return !abonosRevertidos[ab];
        });
      }
    }
    _marcarConsumos(movimientos, clientApps, clienteId);`,
    'docs/cartera.js calcularSaldo project cartera_reverso_abono and release allocations'
  );

  out = replaceOnce(
    out,
    '  /* LedgerSnapshotIndex:',
    `  function revertirAbono(clienteId, abonoId, motivo, opciones) {
    var rol = "";
    try { rol = (global.OCAuth && typeof global.OCAuth.rolActual === "function") ? String(global.OCAuth.rolActual() || "") : ""; } catch (_) {}
    if (rol !== "dueno" && rol !== "admin") {
      var errRol = new Error("cartera: solo el dueño puede revertir un abono");
      errRol.status = 403;
      return Promise.reject(errRol);
    }
    var cid = String(clienteId || ""), ab = String(abonoId || ""), mot = String(motivo || "").trim();
    if (!cid || !ab) {
      var errDat = new Error("cartera: faltan clienteId o abonoId para revertir");
      errDat.status = 400;
      return Promise.reject(errDat);
    }
    if (!mot) {
      var errMot = new Error("cartera: el motivo es obligatorio para revertir un abono");
      errMot.status = 400;
      return Promise.reject(errMot);
    }
    if (!global.AMG || !global.AMG.Hechos || !global.AMG.Hechos.todos || !global.AMG.Hechos.registrar) {
      return Promise.reject(new Error("cartera: AMG.Hechos no disponible"));
    }
    var opts = (opciones && typeof opciones === "object") ? opciones : {};
    var opId = opts.opId ? String(opts.opId).trim() : ("reverso-abono:" + ab + ":" + Date.now() + ":" + Math.random().toString(36).slice(2, 8));
    return global.AMG.Hechos.todos().then(function (todos) {
      var previo = (todos || []).find(function (h) {
        var d = _d(h);
        return h.tipo === REVERSO_ABONO && d.opId && String(d.opId) === opId;
      });
      if (previo) {
        var dp = _d(previo);
        if (String(dp.clienteId || "") === cid && String(dp.abonoId || "") === ab) return previo;
        var errDup = new Error("cartera: la referencia de reverso pertenece a otro abono");
        errDup.status = 409;
        throw errDup;
      }
      var proy = calcularSaldo(todos || [], cid, _ventasActuales());
      var canonAb = (proy.aliasesAbonoExperimental && proy.aliasesAbonoExperimental.get(ab)) || ab;
      var movAb = (proy.movimientos || []).find(function (m) { return m.tipo === "abono" && String(m.id) === String(canonAb); });
      if (!movAb) {
        var errNo = new Error("cartera: abono no encontrado para este cliente");
        errNo.status = 404;
        throw errNo;
      }
      if (movAb.revertido) {
        var errYa = new Error("cartera: este abono ya fue revertido");
        errYa.status = 409;
        throw errYa;
      }
      var autor = "Sistema";
      try {
        var u = global.OCAuth && typeof global.OCAuth.usuarioActual === "function" ? global.OCAuth.usuarioActual() : null;
        if (u && u.nombre) autor = String(u.nombre);
      } catch (_) {}
      var payload = {
        clienteId: cid,
        abonoId: String(canonAb),
        monto: Number(movAb.monto),
        motivo: mot.slice(0, 300),
        etiqueta: "DEV ABONO",
        opId: opId,
        quien: autor
      };
      if (movAb.metodoPago) payload.metodoPago = movAb.metodoPago;
      return global.AMG.Hechos.registrar(REVERSO_ABONO, payload).then(function (r) {
        if (!r) throw new Error("cartera: no se pudo guardar el reverso del abono");
        var eb = bus();
        if (eb && typeof eb.emit === "function") eb.emit(REVERSO_ABONO + ":registrado", { payload: payload });
        return r;
      });
    });
  }

  /* LedgerSnapshotIndex:`,
    'docs/cartera.js add revertirAbono'
  );

  out = replaceOnce(
    out,
    '    desaplicarAbono: desaplicarAbono,',
    '    desaplicarAbono: desaplicarAbono,\n    revertirAbono: revertirAbono,',
    'docs/cartera.js export revertirAbono'
  );

  return out;
}

function transformMockBackendPaso3A(src) {
  let out = src;

  out = replaceOnce(
    out,
    '          relacion = { opId: body.opId };\n        }',
    '          relacion = { opId: body.opId };\n        }\n        if (tipo === "abono" && typeof body.metodoPago === "string" && ["efectivo","transferencia","tarjeta","saldo_a_favor"].includes(body.metodoPago)) {\n          relacion = Object.assign(relacion || {}, { metodoPago: body.metodoPago });\n        }',
    'docs/mock-backend.js /abonar pass optional metodoPago'
  );

  out = replaceOnce(
    out,
    '      // POST /api/clientes/:id/despedir',
    `      const mCliRev = path.match(/^\\/api\\/clientes\\/([^/]+)\\/revertir-abono$/);
      if (mCliRev && opts && opts.method === "POST") {
        const rolRev = _rolLocal();
        if (rolRev !== "dueno" && rolRev !== "admin") {
          return J({ error: "Solo el dueño puede revertir un abono." }, 403);
        }
        const c = clientes.find((x) => x.id === mCliRev[1]);
        if (!c) return J({ error: "Customer not found." }, 404);
        if (!window.AMG || !window.AMG.Cartera || typeof window.AMG.Cartera.revertirAbono !== "function") {
          return J({ error: "Reverso no disponible." }, 500);
        }
        try {
          const rev = await window.AMG.Cartera.revertirAbono(c.id, body.abonoId, body.motivo, { opId: body.opId });
          mov("cartera-reverso-abono", { cliente: c.nombre, abonoId: body.abonoId, monto: rev && rev.datos && rev.datos.monto, motivo: body.motivo, reversoId: rev && rev.id });
          const info = await _vistaCarteraConVinculos(c.id, await window.AMG.Cartera.saldoDeCliente(c.id, ventas));
          return J(Object.assign({ ok: true, reversoId: rev && rev.id }, info));
        } catch (e) {
          return J({ error: (e && e.message) || "No se pudo revertir el abono." }, (e && e.status) || 400);
        }
      }
      // POST /api/clientes/:id/despedir`,
    'docs/mock-backend.js add POST /api/clientes/:id/revertir-abono'
  );

  return out;
}

function transformPlanPagosPaso3A(src) {
  return replaceOnce(
    src,
    `  /* Fecha en palabras: "15 de septiembre". Nunca 2026-09-15 en pantalla. */
  var MESES = ["January", "February", "March", "April", "May", "June",
               "July", "August", "September", "October", "November", "December"];
  function fechaEnPalabras(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return MESES[d.getMonth()] + " " + d.getDate();
  }`,
    `  /* Fecha en palabras localizada: "15 de septiembre" (ES) o "September 15" (EN). */
  var MESES_EN = ["January", "February", "March", "April", "May", "June",
                  "July", "August", "September", "October", "November", "December"];
  var MESES_ES = ["enero", "febrero", "marzo", "abril", "mayo", "junio",
                  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  function fechaEnPalabras(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d)) return "";
    var es = global.OCI18n && global.OCI18n.locale && String(global.OCI18n.locale()).startsWith("es");
    return es ? (d.getDate() + " de " + MESES_ES[d.getMonth()]) : (MESES_EN[d.getMonth()] + " " + d.getDate());
  }`,
    'docs/plan-pagos.js localize fechaEnPalabras EN/ES'
  );
}

function transformPlanPagosUIPaso3A(src) {
  let out = src;

  out = replaceOnce(
    out,
    `  var COLORES = {
    al_dia:     { bg: "#00C87A", txt: "on track" },
    adelantado: { bg: "#00C87A", txt: "ahead" },
    atrasado:   { bg: "#E86040", txt: "behind" },
    /* The plan is done: nothing is owed. No more payments get announced. */
    cumplido:    { bg: "#00C87A", txt: "paid off" },`,
    `  var COLORES = {
    al_dia:      { bg: "#00C87A", txt: "on track", txtEs: "al día" },
    adelantado:  { bg: "#00C87A", txt: "ahead", txtEs: "adelantado" },
    atrasado:    { bg: "#E86040", txt: "behind", txtEs: "atrasado" },
    /* The plan is done: nothing is owed. No more payments get announced. */
    cumplido:    { bg: "#00C87A", txt: "paid off", txtEs: "pagado" },`,
    'docs/plan-pagos-ui.js COLORES txtEs'
  );

  out = replaceOnce(
    out,
    '  function fmt(n) {',
    `  // Pure EC (+593) / US (+1) / E.164 phone normalizer (<1 KB, 0 external deps)
  function normalizarTelefonoWA(raw) {
    var digits = String(raw == null ? "" : raw).replace(/[^\\d]/g, "");
    if (!digits) return "";
    if (digits.startsWith("00")) digits = digits.slice(2);
    if (digits.length === 10 && digits.startsWith("09")) return "593" + digits.slice(1);
    if (digits.length === 9 && digits.startsWith("9")) return "593" + digits;
    if (digits.length === 10 && /^[2-9]/.test(digits)) return "1" + digits;
    if (digits.length >= 7 && digits.length <= 15) return digits;
    return "";
  }
  function enlaceWhatsAppRecibo(telefono, mensaje) {
    var num = normalizarTelefonoWA(telefono);
    if (!num) return "";
    return "https://wa.me/" + num + "?text=" + encodeURIComponent(String(mensaje || ""));
  }
  function mostrarReciboAbono(opts) {
    try {
      var prev = document.getElementById("pp-recibo-toast");
      if (prev) prev.remove();
      var es = global.OCI18n && global.OCI18n.locale && String(global.OCI18n.locale()).startsWith("es");
      var caja = document.createElement("div");
      caja.id = "pp-recibo-toast";
      caja.setAttribute("role", "status");
      caja.style.cssText = "position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:9999;background:#0F1923;color:#FFFFFF;padding:14px 16px;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.28);max-width:420px;width:calc(100% - 32px);font-size:14px;";
      var texto = (es ? "Abono de " + fmt(opts.monto) + " registrado" : "Payment of " + fmt(opts.monto) + " recorded") +
        (opts.saldoRestante != null ? (es ? " · Saldo restante: " + fmt(opts.saldoRestante) : " · Remaining: " + fmt(opts.saldoRestante)) : "");
      var p = document.createElement("p");
      p.style.cssText = "margin:0 0 10px;font-weight:700;color:#FFFFFF;";
      p.textContent = texto;
      caja.appendChild(p);
      var fila = document.createElement("div");
      fila.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;";
      var waUrl = enlaceWhatsAppRecibo(opts.telefono, texto + (opts.nombre ? " (" + opts.nombre + ")" : ""));
      if (waUrl) {
        var a = document.createElement("a");
        a.href = waUrl;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = "WhatsApp";
        a.style.cssText = "min-height:36px;padding:8px 14px;border-radius:10px;background:#00C87A;color:#0F1923;font-weight:800;text-decoration:none;display:inline-flex;align-items:center;";
        fila.appendChild(a);
      }
      var cerrarBtn = document.createElement("button");
      cerrarBtn.type = "button";
      cerrarBtn.textContent = es ? "Cerrar" : "Close";
      cerrarBtn.style.cssText = "min-height:36px;padding:8px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.35);background:transparent;color:#FFFFFF;font-weight:700;cursor:pointer;";
      cerrarBtn.addEventListener("click", function () { try { caja.remove(); } catch (_) {} });
      fila.appendChild(cerrarBtn);
      caja.appendChild(fila);
      document.body.appendChild(caja);
      setTimeout(function () { try { if (caja.parentNode) caja.remove(); } catch (_) {} }, 8000);
    } catch (_) {}
  }
  function fmt(n) {`,
    'docs/plan-pagos-ui.js add normalizarTelefonoWA & mostrarReciboAbono'
  );

  // Forward optional metodoPago inside ocEnviarAbono into POST /api/clientes/:id/abonar
  out = replaceOnce(
    out,
    `    if (!previo) {
      payload.opId = intencionId || ('customer-payment:' + (global.crypto && global.crypto.randomUUID ? global.crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)));
    } else payload = previo;`,
    `    if (!previo) {
      payload.opId = intencionId || ('customer-payment:' + (global.crypto && global.crypto.randomUUID ? global.crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)));
      if (opciones && opciones.metodoPago) payload.metodoPago = String(opciones.metodoPago);
    } else payload = previo;`,
    'docs/plan-pagos-ui.js ocEnviarAbono forward metodoPago'
  );

  out = replaceOnce(
    out,
    `    m.innerHTML =
      '<div class="pp-caja">' +
        '<h3>' + tituloAbono + '</h3>' +
        '<p class="pp-resumen" id="pp-ab-ctx">Loading...</p>' +
        '<div id="pp-ab-atajos"></div>' +
        '<div class="pp-fg"><label for="pp-ab-monto">Payment amount</label>' +
          '<input id="pp-ab-monto" type="number" inputmode="decimal" min="0.01" step="any">' +
          '<p id="pp-ab-partial-hint" role="status" style="font-size:13px;margin:6px 0 0;">You can pay part of the amount owed, e.g. $10 of $35.</p>' +
          '<button type="button" id="pp-ab-change" class="pp-anular" style="display:none;">Change amount before payment</button></div>' +
        /* 2026-10-21 (fiados de Belen, decision JFC): quien cobra toca los consumos que se pagan.
           Sin seleccion, el pago queda «sin asignar» (nunca se reparte solo). */
        '<div class="pp-fg" id="pp-ab-consumos-wrap" style="display:none;"><label id="pp-ab-consumos-lbl"></label>' +
          '<div id="pp-ab-consumos" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;"></div></div>' +
        '<button type="button" class="pp-btn" id="pp-ab-ok">Record payment</button>' +
        '<button type="button" class="pp-btn gris" id="pp-ab-cancel">Cancel</button>' +
        '<p class="pp-msg" id="pp-ab-msg"></p>' +
      '</div>';`,
    `    var metodoPagoElegido = "efectivo";
    var permitirExcesoSinAsignar = false;
    var clienteTelefono = "";
    var saldoAntesDeAbonar = null;
    m.innerHTML =
      '<div class="pp-caja">' +
        '<h3>' + tituloAbono + '</h3>' +
        '<p class="pp-resumen" id="pp-ab-ctx">' + (es ? "Cargando..." : "Loading...") + '</p>' +
        '<div id="pp-ab-atajos"></div>' +
        '<div class="pp-fg"><label for="pp-ab-monto">' + (es ? "Monto del abono" : "Payment amount") + '</label>' +
          '<input id="pp-ab-monto" type="number" inputmode="decimal" min="0.01" step="any">' +
          '<p id="pp-ab-partial-hint" role="status" style="font-size:13px;margin:6px 0 0;">' + (es ? "Puedes abonar una parte, por ejemplo $10 de $35." : "You can pay part of the amount owed, e.g. $10 of $35.") + '</p>' +
          '<button type="button" id="pp-ab-change" class="pp-anular" style="display:none;">' + (es ? "Cambiar monto antes de cobrar" : "Change amount before payment") + '</button></div>' +
        '<div class="pp-fg" id="pp-ab-metodo-wrap"><label>' + (es ? "Medio de pago" : "Payment method") + '</label>' +
          '<div id="pp-ab-metodos" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">' +
            '<button type="button" class="pp-chip pp-chip-on" data-mp="efectivo" style="min-height:40px;padding:6px 12px;border:2px solid #19354B;border-radius:18px;background:#19354B;color:#fff;font-size:14px;">' + (es ? "Efectivo" : "Cash") + '</button>' +
            '<button type="button" class="pp-chip" data-mp="transferencia" style="min-height:40px;padding:6px 12px;border:2px solid #19354B;border-radius:18px;background:#fff;color:#19354B;font-size:14px;">' + (es ? "Transferencia" : "Transfer") + '</button>' +
            '<button type="button" class="pp-chip" data-mp="tarjeta" style="min-height:40px;padding:6px 12px;border:2px solid #19354B;border-radius:18px;background:#fff;color:#19354B;font-size:14px;">' + (es ? "Tarjeta" : "Card") + '</button>' +
          '</div></div>' +
        '<div class="pp-fg"><label for="pp-ab-nota">' + (es ? "Nota (opcional)" : "Note (optional)") + '</label>' +
          '<input id="pp-ab-nota" type="text" autocomplete="off" maxlength="160" placeholder="' + (es ? "Ej. Transferencia Pichincha" : "e.g. Bank transfer") + '"></div>' +
        /* 2026-10-21 (fiados de Belen, decision JFC): quien cobra toca los consumos que se pagan.
           Sin seleccion, el pago queda «sin asignar» (nunca se reparte solo). */
        '<div class="pp-fg" id="pp-ab-consumos-wrap" style="display:none;"><label id="pp-ab-consumos-lbl"></label>' +
          '<div id="pp-ab-consumos" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;"></div></div>' +
        '<div id="pp-ab-exceso-acciones" style="display:none;margin:0 0 10px;gap:8px;flex-wrap:wrap;"></div>' +
        '<button type="button" class="pp-btn" id="pp-ab-ok">' + (es ? "Registrar abono" : "Record payment") + '</button>' +
        '<button type="button" class="pp-btn gris" id="pp-ab-cancel">' + (es ? "Cancelar" : "Cancel") + '</button>' +
        '<p class="pp-msg" id="pp-ab-msg"></p>' +
      '</div>';`,
    'docs/plan-pagos-ui.js modalAbonar localized HTML + metodoPago + nota + excess helper'
  );

  out = replaceOnce(
    out,
    `    q("pp-ab-monto").addEventListener("input", function (ev) {
      montoEditadoPorOperador = ev.currentTarget.value !== "" || ev.currentTarget.validity.badInput;
      actualizarResumenAbono(centavosElegidos());
    });`,
    `    Array.prototype.forEach.call(m.querySelectorAll("#pp-ab-metodos button"), function (b) {
      b.addEventListener("click", function () {
        metodoPagoElegido = b.getAttribute("data-mp") || "efectivo";
        Array.prototype.forEach.call(m.querySelectorAll("#pp-ab-metodos button"), function (x) {
          var on = x === b;
          x.classList.toggle("pp-chip-on", on);
          x.style.background = on ? "#19354B" : "#fff";
          x.style.color = on ? "#fff" : "#19354B";
        });
      });
    });
    q("pp-ab-monto").addEventListener("input", function (ev) {
      permitirExcesoSinAsignar = false;
      var exBox = q("pp-ab-exceso-acciones");
      if (exBox) { exBox.style.display = "none"; exBox.textContent = ""; }
      montoEditadoPorOperador = ev.currentTarget.value !== "" || ev.currentTarget.validity.badInput;
      actualizarResumenAbono(centavosElegidos());
    });
    function onEnterAbono(ev) {
      if (ev.key !== "Enter" || ev.isComposing || ev.repeat) return;
      ev.preventDefault();
      if (!q("pp-ab-ok").disabled) q("pp-ab-ok").click();
    }
    q("pp-ab-monto").addEventListener("keydown", onEnterAbono);
    q("pp-ab-nota").addEventListener("keydown", onEnterAbono);`,
    'docs/plan-pagos-ui.js modalAbonar metodoPago chips + Enter key'
  );

  out = replaceOnce(
    out,
    `        var debe = info && info.saldo < 0 ? -info.saldo : 0;
        var estadoSeguro = Promise.resolve().then(function () {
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
    `        var debe = info && info.saldo < 0 ? -info.saldo : 0;
        saldoAntesDeAbonar = debe;
        if (info && info.telefono) clienteTelefono = String(info.telefono);
        var estadoSeguro = Promise.resolve().then(function () {
          return global.AMG && global.AMG.PlanPagos && global.AMG.PlanPagos.estadoDelPlan
            ? global.AMG.PlanPagos.estadoDelPlan(clienteId)
            : { hayPlan: false, estado: "sin_plan" };
        }).catch(function () { return { hayPlan: null, estado: "error_lectura" }; });
        return Promise.all([estadoSeguro, referenciasListas]).then(function (resultados) {
          var e = resultados[0] || { hayPlan: false, estado: "sin_plan" };
          var t = debe > 0
            ? (es ? "Debe " + fmt(debe) + "." : "Owes " + fmt(debe) + ".")
            : (es ? "Sin deuda pendiente." : "No outstanding balance.");
          if (e.estado === "error_lectura") {
            t += es ? " No se pudo leer el plan; puedes cobrar igual." : " Could not read the plan; you can still record payment.";
          } else if (e.hayPlan && e.estado === "en_revision") {
            var porFecha = !!(e.fechaAmbigua || e.razonProvisional === "fecha_ambigua");
            t += porFecha
              ? (es ? " Revisa las fechas del historial antes de marcar el plan al día." : " Check payment dates in history before marking the plan current.")
              : (es ? " Verifica el saldo en el historial antes de marcar el plan al día." : " Verify balance in history before marking the plan current.");
          } else if (e.hayPlan && e.diferencia < 0) {
            var falta = -e.diferencia;
            t += es ? (" Con " + fmt(falta) + " se pone al día.") : (" " + fmt(falta) + " would bring them current.");
            if (!anterior && !pendienteAsignacion && !elegidos.length && !q("pp-ab-monto").value) q("pp-ab-monto").value = falta.toFixed(2);
          } else if (e.hayPlan) {
            t += es ? (e.diferencia > 0 ? " Está adelantado en su plan." : " Está al día con su plan.")
                    : (" They are " + (e.diferencia > 0 ? "ahead of" : "on track with") + " their plan.");
          }`,
    'docs/plan-pagos-ui.js modalAbonar localized summary + error_lectura'
  );

  out = replaceOnce(
    out,
    '      }).catch(function () { q("pp-ab-ctx").textContent = ""; });',
    `      }).catch(function () {
        var ctxBox = q("pp-ab-ctx");
        ctxBox.textContent = (es ? "No se pudo leer el saldo. " : "Could not load balance. ");
        var rBtn = document.createElement("button");
        rBtn.type = "button";
        rBtn.className = "pp-anular";
        rBtn.style.marginTop = "6px";
        rBtn.textContent = es ? "Reintentar lectura" : "Retry read";
        rBtn.addEventListener("click", function () { cerrar(); modalAbonar(clienteId, nombre); });
        ctxBox.appendChild(rBtn);
      });`,
    'docs/plan-pagos-ui.js modalAbonar 1-tap retry on /cartera failure'
  );

  out = replaceOnce(
    out,
    `      btn.disabled = true;
      var bloqueoAlmacenamiento = false;
      var msg = q("pp-ab-msg"), monto = Number(q("pp-ab-monto").value);`,
    `      var textoBtnOriginal = btn.textContent;
      btn.disabled = true;
      btn.textContent = es ? "Guardando..." : "Saving...";
      var bloqueoAlmacenamiento = false;
      var msg = q("pp-ab-msg"), monto = Number(q("pp-ab-monto").value);`,
    'docs/plan-pagos-ui.js modalAbonar Guardando... indicator'
  );

  out = replaceOnce(
    out,
    `      function finalizar() {
        cerrar();
        if (global.pintarSaldoCartera) global.pintarSaldoCartera(clienteId);
        refrescarHoy();
      }`,
    `      function finalizar() {
        var montoFinal = monto;
        var saldoRest = saldoAntesDeAbonar != null ? Math.max(0, +(saldoAntesDeAbonar - montoFinal).toFixed(2)) : null;
        cerrar();
        mostrarReciboAbono({ monto: montoFinal, saldoRestante: saldoRest, telefono: clienteTelefono, nombre: nombre });
        if (global.pintarSaldoCartera) global.pintarSaldoCartera(clienteId);
        refrescarHoy();
      }`,
    'docs/plan-pagos-ui.js modalAbonar non-blocking receipt toast'
  );

  out = replaceOnce(
    out,
    `      if (elegidos.length && asignadoCentavos !== centavos) {
        btn.disabled = false; msg.style.color = "#B0183E";
        msg.textContent = es ? "El abono supera los consumos elegidos. Corrige el importe." : "Payment exceeds the selected purchases. Adjust the amount.";
        return;
      }`,
    `      if (elegidos.length && asignadoCentavos !== centavos && !permitirExcesoSinAsignar) {
        btn.disabled = false;
        btn.textContent = textoBtnOriginal;
        msg.style.color = "#B0183E";
        var sobraCents = centavos - asignadoCentavos;
        msg.textContent = es
          ? "El abono supera los consumos elegidos (" + fmt(asignadoCentavos / 100) + "). Elige qué hacer:"
          : "Payment exceeds selected purchases (" + fmt(asignadoCentavos / 100) + "). Choose how to proceed:";
        var exBox = q("pp-ab-exceso-acciones");
        if (exBox && sobraCents > 0 && asignadoCentavos > 0) {
          exBox.textContent = "";
          exBox.style.display = "flex";
          var bAjustar = document.createElement("button");
          bAjustar.type = "button";
          bAjustar.className = "pp-anular";
          bAjustar.textContent = es ? ("Ajustar abono a " + fmt(asignadoCentavos / 100)) : ("Adjust payment to " + fmt(asignadoCentavos / 100));
          bAjustar.addEventListener("click", function () {
            q("pp-ab-monto").value = (asignadoCentavos / 100).toFixed(2);
            exBox.style.display = "none";
            msg.textContent = "";
            actualizarResumenAbono(centavosElegidos());
          });
          var bDejar = document.createElement("button");
          bDejar.type = "button";
          bDejar.className = "pp-anular";
          bDejar.textContent = es
            ? ("Aplicar " + fmt(asignadoCentavos / 100) + " y dejar " + fmt(sobraCents / 100) + " sin asignar")
            : ("Apply " + fmt(asignadoCentavos / 100) + " and leave " + fmt(sobraCents / 100) + " unassigned");
          bDejar.addEventListener("click", function () {
            permitirExcesoSinAsignar = true;
            exBox.style.display = "none";
            msg.textContent = "";
            q("pp-ab-ok").click();
          });
          exBox.appendChild(bAjustar);
          exBox.appendChild(bDejar);
        }
        return;
      }`,
    'docs/plan-pagos-ui.js modalAbonar 2-button excess helper (no auto-FIFO)'
  );

  out = replaceOnce(
    out,
    '      var motivo = anterior ? anterior.motivo : "Abono";',
    '      var notaUsuario = (q("pp-ab-nota") && q("pp-ab-nota").value || "").trim();\n      var motivo = anterior ? anterior.motivo : (notaUsuario || "Abono");',
    'docs/plan-pagos-ui.js modalAbonar optional note'
  );

  out = replaceOnce(
    out,
    '        tarea = global.ocEnviarAbono(clienteId, monto, motivo, { contextoPago: observacionAsignacion.ctx, directResume: (anterior && anterior.opId) || recuperacionOriginal });',
    '        tarea = global.ocEnviarAbono(clienteId, monto, motivo, { contextoPago: observacionAsignacion.ctx, directResume: (anterior && anterior.opId) || recuperacionOriginal, metodoPago: metodoPagoElegido });',
    'docs/plan-pagos-ui.js modalAbonar pass metodoPago'
  );

  out = replaceOnce(
    out,
    `          msg.textContent = (e && e.message) || "Could not confirm the payment.";
        }
      }).finally(function () { btn.disabled = bloqueoAlmacenamiento; });`,
    `          msg.textContent = (e && e.message) || (es ? "No se pudo confirmar el abono." : "Could not confirm the payment.");
        }
      }).finally(function () { btn.disabled = bloqueoAlmacenamiento; if (!pendienteAsignacion && !bloqueoAlmacenamiento) btn.textContent = textoBtnOriginal; });`,
    'docs/plan-pagos-ui.js modalAbonar restore button text on error'
  );

  out = replaceOnce(
    out,
    'global.AMG.PlanPagosUI = { VERSION: "1.0.0", refrescarHoy: refrescarHoy, aplicarFiltro: aplicarFiltro, montar: montar };',
    'global.AMG.PlanPagosUI = { VERSION: "1.0.0", refrescarHoy: refrescarHoy, aplicarFiltro: aplicarFiltro, montar: montar, normalizarTelefonoWA: normalizarTelefonoWA, enlaceWhatsAppRecibo: enlaceWhatsAppRecibo };',
    'docs/plan-pagos-ui.js export PlanPagosUI helpers'
  );

  return out;
}

module.exports = {
  transformCarteraPaso3A,
  transformMockBackendPaso3A,
  transformPlanPagosPaso3A,
  transformPlanPagosUIPaso3A
};

if (require.main === module) {
  const productDir = path.resolve(process.env.PRODUCT_DIR);
  const targets = [
    ['docs/cartera.js', transformCarteraPaso3A],
    ['docs/mock-backend.js', transformMockBackendPaso3A],
    ['docs/plan-pagos.js', transformPlanPagosPaso3A],
    ['docs/plan-pagos-ui.js', transformPlanPagosUIPaso3A]
  ];
  for (const [rel, fn] of targets) {
    const full = path.join(productDir, rel);
    const before = fs.readFileSync(full, 'utf8');
    const after = fn(before);
    assert.notEqual(before, after, 'No-op transform on ' + rel);
    fs.writeFileSync(full, after);
  }
  console.log('Applied PASO 3A UX + auditable reversal transforms cleanly to 4 files (19-file allowlist preserved).');
}
