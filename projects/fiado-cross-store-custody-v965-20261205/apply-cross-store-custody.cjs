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

module.exports = {
  transformSyncYjs,
  transformMockBackend
};

if (require.main === module) {
  const productDir = path.resolve(process.env.PRODUCT_DIR);
  const targets = [
    ['docs/sync-yjs.js', transformSyncYjs],
    ['docs/mock-backend.js', transformMockBackend]
  ];
  for (const [rel, fn] of targets) {
    const full = path.join(productDir, rel);
    const before = fs.readFileSync(full, 'utf8');
    const after = fn(before);
    assert.notEqual(before, after, 'No-op transform on ' + rel);
    fs.writeFileSync(full, after);
  }
  console.log('Applied FIADO-FAILBACK-03 cross-store custody transforms cleanly to docs/sync-yjs.js and docs/mock-backend.js.');
}
