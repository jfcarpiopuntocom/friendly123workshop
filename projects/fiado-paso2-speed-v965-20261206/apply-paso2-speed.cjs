'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const labSpeedDir = path.resolve(process.env.LAB_SPEED_DIR);
const {
  transformCarteraSpeed,
  transformPlanPagosUISpeed
} = require(path.join(labSpeedDir, 'projects/fiado-paso2-speed-index-20261206/paso2-speed.cjs'));

function replaceOnce(src, from, to, label) {
  const parts = src.split(from);
  assert.equal(parts.length, 2, 'Anchor drift in ' + label + ': ' + from.slice(0, 100));
  return parts[0] + to + parts[1];
}

function transformPlanPagosSpeedPostPaso1(src) {
  let out = src;

  out = replaceOnce(
    out,
    'if (contexto) return Promise.resolve(_dedupPorId(contexto.todos.filter(function (h) { return String(_d(h).clienteId || "") === String(clienteId); })));',
    'if (contexto) {\n      var listaCtx = contexto.porCliente ? (contexto.porCliente.get(String(clienteId)) || []) : contexto.todos.filter(function (h) { return String(_d(h).clienteId || "") === String(clienteId); });\n      return Promise.resolve(_dedupPorId(listaCtx));\n    }',
    'docs/plan-pagos.js hechosDe use contexto.porCliente Map (post-PASO 1)'
  );

  out = replaceOnce(
    out,
    'C.saldoDesdeHechos(contexto.todos, duenoId, undefined, contexto.verificar)',
    'C.saldoDesdeHechos(contexto.todos, duenoId, contexto.ventas, contexto.verificar)',
    'docs/plan-pagos.js saldoActual pass shared contexto.ventas snapshot'
  );

  out = replaceOnce(
    out,
    `      var verificacion;
      var contexto = { todos: todos, verificar: function () {
        if (!verificacion) verificacion = Promise.resolve().then(function () { return H.verificarCadenas(todos); });
        return verificacion;
      } };`,
    `      var porCliente = new Map();
      for (var i = 0; i < todos.length; i++) {
        var h = todos[i], cid = String(_d(h).clienteId || "");
        if (!cid) continue;
        var arr = porCliente.get(cid);
        if (!arr) { arr = []; porCliente.set(cid, arr); }
        arr.push(h);
      }
      var C = global.AMG && global.AMG.Cartera;
      var ventasSnap = C && typeof C._ventasActuales === "function" ? C._ventasActuales() : undefined;
      var verificacion;
      var contexto = { todos: todos, porCliente: porCliente, ventas: ventasSnap, verificar: function () {
        if (!verificacion) verificacion = Promise.resolve().then(function () { return H.verificarCadenas(todos); });
        return verificacion;
      } };`,
    'docs/plan-pagos.js estadosDePlanes single-pass porCliente + single ventas snapshot'
  );

  return out;
}

function transformRefrescarHoyDebounce(src) {
  return replaceOnce(
    src,
    `  var resumenEnCurso = null;
  function refrescarHoy() {
    var identidad = identidadPlanes();
    if (identidad === null || !esDueno()) { revisionResumenHoy++; limpiarResumenHoy(); return Promise.resolve(); }
    if (resumenEnCurso && resumenEnCurso.identidad === identidad) {
      resumenEnCurso.trailing = true;
      revisionResumenHoy++;
      return resumenEnCurso.promise;
    }
    var trabajo = { identidad: identidad, trailing: false };
    resumenEnCurso = trabajo;
    trabajo.promise = Promise.resolve().then(function repetir() {
      if (resumenEnCurso !== trabajo || identidad !== identidadPlanes() || !esDueno()) return;
      trabajo.trailing = false;
      return Promise.resolve(ejecutarResumenHoy()).then(function () {
        if (trabajo.trailing) return repetir();
      });
    }).finally(function () {
      if (resumenEnCurso === trabajo) resumenEnCurso = null;
    });
    return trabajo.promise;
  }`,
    `  var resumenEnCurso = null;
  var _debounceHoyTimer = null;
  var _debounceHoyPendiente = null;
  function _ejecutarRefrescarHoyAhora(identidad) {
    if (identidad === null || !esDueno()) { revisionResumenHoy++; limpiarResumenHoy(); return Promise.resolve(); }
    if (resumenEnCurso && resumenEnCurso.identidad === identidad) {
      resumenEnCurso.trailing = true;
      revisionResumenHoy++;
      return resumenEnCurso.promise;
    }
    var trabajo = { identidad: identidad, trailing: false };
    resumenEnCurso = trabajo;
    trabajo.promise = Promise.resolve().then(function repetir() {
      if (resumenEnCurso !== trabajo || identidad !== identidadPlanes() || !esDueno()) return;
      trabajo.trailing = false;
      return Promise.resolve(ejecutarResumenHoy()).then(function () {
        if (trabajo.trailing) return repetir();
      });
    }).finally(function () {
      if (resumenEnCurso === trabajo) resumenEnCurso = null;
    });
    return trabajo.promise;
  }
  function refrescarHoy() {
    var identidad = identidadPlanes();
    if (identidad === null || !esDueno()) {
      if (_debounceHoyTimer) { clearTimeout(_debounceHoyTimer); _debounceHoyTimer = null; }
      if (_debounceHoyPendiente) { var r = _debounceHoyPendiente.resolve; _debounceHoyPendiente = null; r(); }
      revisionResumenHoy++;
      limpiarResumenHoy();
      return Promise.resolve();
    }
    if (_debounceHoyTimer) { clearTimeout(_debounceHoyTimer); _debounceHoyTimer = null; }
    if (!_debounceHoyPendiente || _debounceHoyPendiente.identidad !== identidad) {
      var resFn;
      var p = new Promise(function (resolve) { resFn = resolve; });
      _debounceHoyPendiente = { identidad: identidad, promise: p, resolve: resFn };
    }
    var actual = _debounceHoyPendiente;
    _debounceHoyTimer = setTimeout(function () {
      _debounceHoyTimer = null;
      if (_debounceHoyPendiente === actual) _debounceHoyPendiente = null;
      _ejecutarRefrescarHoyAhora(identidadPlanes()).then(actual.resolve, actual.resolve);
    }, 150);
    return actual.promise;
  }`,
    'docs/plan-pagos-ui.js debounce 150ms refrescarHoy'
  );
}

if (require.main === module) {
  const productDir = path.resolve(process.env.PRODUCT_DIR);
  const targets = [
    ['docs/cartera.js', transformCarteraSpeed],
    ['docs/plan-pagos.js', transformPlanPagosSpeedPostPaso1],
    ['docs/plan-pagos-ui.js', (s) => transformRefrescarHoyDebounce(transformPlanPagosUISpeed(s))]
  ];
  for (const [rel, fn] of targets) {
    const full = path.join(productDir, rel);
    const before = fs.readFileSync(full, 'utf8');
    const after = fn(before);
    assert.notEqual(before, after, 'No-op transform on ' + rel);
    fs.writeFileSync(full, after);
  }
  console.log('Applied Lab-verified PASO 2 speed transforms cleanly on top of PASO 1 (19-file allowlist preserved).');
}
