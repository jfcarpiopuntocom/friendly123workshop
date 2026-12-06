'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

function replaceOnce(src, from, to, label) {
  const parts = src.split(from);
  assert.equal(parts.length, 2, 'Anchor drift in ' + label + ': ' + from.slice(0, 100));
  return parts[0] + to + parts[1];
}

function transformSyncYjs(src) {
  return replaceOnce(
    src,
    '  function publicarOpLocal(op) {\n    if (!op || !op.opId || !API.opsMap) return;',
    `  function publicarOpLocal(op) {
    if (!op || !op.opId || !API.opsMap) return;
    // FIADO-FAILBACK-03: Self-contained cross-store provenance & CRDT custody fence.
    // Never publish another device's or another shop's op onto legacy opsMap, and
    // never re-emit an abono already authored by another instance in API.hechosMap.
    // Brand-new local offline operations pass immediately without remote queries.
    var _win = typeof window !== "undefined" ? window : null;
    var _mioOp = String((API && API.deviceId) || (_win && _win.OCSyncControl && typeof _win.OCSyncControl.deviceIdActual === "function" && _win.OCSyncControl.deviceIdActual()) || "");
    if (_mioOp && op.deviceId && String(op.deviceId) !== _mioOp) return;
    var _salaActiva = String((API && API.codigoCuaderno) || "").trim().toUpperCase();
    if (_salaActiva && op._salaOrigen && String(op._salaOrigen).trim().toUpperCase() !== _salaActiva) return;
    if (op.tipo === "abono" && API.hechosMap && typeof API.hechosMap.forEach === "function") {
      var _autorLocal = String((API && API.instanceId) || (_win && _win.AMG && _win.AMG.Hechos && typeof _win.AMG.Hechos.instanceId === "function" && _win.AMG.Hechos.instanceId()) || "");
      var _custodiaAjena = false;
      var _movId = op.payload && op.payload.movimientoId ? String(op.payload.movimientoId) : "";
      API.hechosMap.forEach(function (h) {
        if (_custodiaAjena || !h || h.tipo !== "cartera_abono") return;
        var d = (h.datos && h.datos.payload) ? h.datos.payload : ((h.datos) || {});
        var mismoOp = String(d.opId || "") === String(op.opId) || (_movId && String(h.id || "") === _movId);
        if (mismoOp && _autorLocal && h.instanceId && String(h.instanceId) !== _autorLocal) {
          _custodiaAjena = true;
        }
      });
      if (_custodiaAjena) return;
    }`,
    'docs/sync-yjs.js publicarOpLocal cross-store fence'
  );
}

function transformMockBackend(src) {
  return replaceOnce(
    src,
    `        let recibo;
        try {
          recibo = await window.AMG.Cartera.registrarMovimiento(c.id, tipo, monto, body.motivo || "", relacion);
        } catch (e) {
          return J({ error: (e && e.message) || "No se pudo registrar el movimiento." }, e && e.status === 409 ? 409 : 400);
        }
        if (!movimientos.some(m=>m.detalle && m.detalle.movimientoId===recibo.id)) {`,
    `        const _yaExistiaOpEnHechos = !!(relacion && relacion.opId && window.AMG.Hechos && typeof window.AMG.Hechos.todos === "function" &&
          (await window.AMG.Hechos.todos().catch(() => [])).some((h) => {
            const d = (h && h.datos && h.datos.payload) ? h.datos.payload : ((h && h.datos) || {});
            return String(d.opId || "") === String(relacion.opId);
          }));
        let recibo;
        try {
          recibo = await window.AMG.Cartera.registrarMovimiento(c.id, tipo, monto, body.motivo || "", relacion);
        } catch (e) {
          return J({ error: (e && e.message) || "No se pudo registrar el movimiento." }, e && e.status === 409 ? 409 : 400);
        }
        const _autorLocalHecho = (window.AMG.Hechos && typeof window.AMG.Hechos.instanceId === "function")
          ? String(window.AMG.Hechos.instanceId() || "") : "";
        const _reciboEsNuevoLocal = !_yaExistiaOpEnHechos &&
          (!_autorLocalHecho || !recibo || !recibo.instanceId || String(recibo.instanceId) === _autorLocalHecho);
        if (_reciboEsNuevoLocal && !movimientos.some(m=>m.detalle && m.detalle.movimientoId===recibo.id)) {`,
    'docs/mock-backend.js /abonar new-vs-replay custody guard'
  );
}

function transformCarteraAllocationOrder(src) {
  let out = src;

  out = replaceOnce(
    out,
    `  function _partesAplicacion(d) {
    return Array.isArray(d.partes) ? d.partes : [{ cargoKey: d.cargoKey, monto: d.monto }];
  }`,
    `  function _partesAplicacion(d) {
    return Array.isArray(d.partes) ? d.partes : [{ cargoKey: d.cargoKey, monto: d.monto }];
  }
  function _firmaPartesAplicacion(partes) {
    if (!Array.isArray(partes) || !partes.length) return null;
    var vistos = Object.create(null), items = [];
    for (var i = 0; i < partes.length; i++) {
      var p = partes[i];
      if (!p || typeof p !== "object" || Array.isArray(p)) return null;
      var keys = Object.keys(p);
      for (var j = 0; j < keys.length; j++) {
        if (keys[j] !== "cargoKey" && keys[j] !== "monto") return null;
      }
      var ck = String(p.cargoKey || "");
      var n = Number(p.monto), cent = Math.round(n * 100);
      if (!ck || vistos[ck] || !Number.isFinite(n) || !Number.isSafeInteger(cent) || cent < 1 || Math.abs(cent / 100 - n) > 0.000001) return null;
      vistos[ck] = true;
      items.push(JSON.stringify([ck, cent]));
    }
    items.sort();
    return "[" + items.join(",") + "]";
  }`,
    'docs/cartera.js _firmaPartesAplicacion'
  );

  out = replaceOnce(
    out,
    `      var opId = String(d.opId || "");
      if (opId && opIds[opId]) {
        if (opIds[opId] !== JSON.stringify([ab, _partesAplicacion(d)])) conflictos++;
        else aceptadas.push(String(h.id)); // mismo comando remoto: un efecto, ambos ACK válidos
        return;
      }`,
    `      var opId = String(d.opId || "");
      if (opId && opIds[opId]) {
        var firmaRep = _firmaPartesAplicacion(_partesAplicacion(d));
        if (!firmaRep || opIds[opId] !== ab + "|" + firmaRep) conflictos++;
        else aceptadas.push(String(h.id)); // mismo comando remoto: un efecto, ambos ACK válidos
        return;
      }`,
    'docs/cartera.js _aplicaciones replay equivalence'
  );

  out = replaceOnce(
    out,
    '      if (opId) opIds[opId] = JSON.stringify([ab, partes]);',
    '      if (opId) opIds[opId] = ab + "|" + _firmaPartesAplicacion(partes);',
    'docs/cartera.js _aplicaciones store canonical opId signature'
  );

  out = replaceOnce(
    out,
    `  function _mismaAplicacion(h, clienteId, abonoId, partes) {
    var d = _d(h);
    var prev = _partesAplicacion(d);
    return h.tipo === APLICACION && d.accion === "aplicar" &&
      String(d.clienteId) === String(clienteId) && String(d.abonoId) === String(abonoId) &&
      JSON.stringify(prev) === JSON.stringify(partes);
  }`,
    `  function _mismaAplicacion(h, clienteId, abonoId, partes) {
    var d = _d(h);
    var fPrev = _firmaPartesAplicacion(_partesAplicacion(d));
    var fNue = _firmaPartesAplicacion(partes);
    return h.tipo === APLICACION && d.accion === "aplicar" &&
      String(d.clienteId) === String(clienteId) && String(d.abonoId) === String(abonoId) &&
      !!(fPrev && fPrev === fNue);
  }`,
    'docs/cartera.js _mismaAplicacion canonical set equivalence'
  );

  return out;
}

module.exports = {
  transformSyncYjs,
  transformMockBackend,
  transformCarteraAllocationOrder
};

if (require.main === module) {
  const productDir = path.resolve(process.env.PRODUCT_DIR);
  const targets = [
    ['docs/sync-yjs.js', transformSyncYjs],
    ['docs/mock-backend.js', transformMockBackend],
    ['docs/cartera.js', transformCarteraAllocationOrder]
  ];
  for (const [rel, fn] of targets) {
    const full = path.join(productDir, rel);
    const before = fs.readFileSync(full, 'utf8');
    const after = fn(before);
    assert.notEqual(before, after, 'No-op transform on ' + rel);
    fs.writeFileSync(full, after);
  }
  console.log('Applied FIADO-FAILBACK-03 + FIADO-ALLOCATION-ORDER-01 exact transforms cleanly.');
}
