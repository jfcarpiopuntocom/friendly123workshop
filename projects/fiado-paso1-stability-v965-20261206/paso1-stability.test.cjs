'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const {
  transformCarteraUndoReplay,
  transformPlanPagosPaso1,
  transformPagoIntentoIdb,
  transformPlanPagosUIPaso1
} = require('./apply-paso1-stability.cjs');

const productDir = path.resolve(process.env.PRODUCT_DIR);
const loadSource = (rel) => fs.readFileSync(path.join(productDir, rel), 'utf8');

function loadCartera(src, { author = 'Belén', fatos = [] } = {}) {
  const hechos = fatos.slice();
  const emitted = [];
  let seq = 100;
  const ctx = {
    console, Date, Math, JSON, Object, Array, Number, String, Boolean, Error, Map, Set, Promise,
    OCAuth: { usuarioActual: () => ({ id: 'u-belen', nombre: author }), rolActual: () => 'dueno' },
    AMG: {
      EventBus: { emit: (ev, data) => emitted.push({ ev, data }) },
      Hechos: {
        todos: async () => hechos.slice(),
        verificarCadena: async () => ({ ok: true, rotos: 0, cadena: hechos.length }),
        registrar: async (tipo, datos) => {
          const h = { id: 'f-' + (++seq), tipo, ts: 1733500000000 + seq * 1000, datos };
          hechos.push(h);
          return h;
        }
      }
    }
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.runInNewContext(src, ctx);
  return { Cartera: ctx.AMG.Cartera, hechos, emitted };
}

test('1. FIADO-UNDO-REPLAY-01: RED on base -> GREEN on PASO 1 (undo replay never wipes later re-application + desaplicarAbono author/opId/EventBus)', async () => {
  const baseSrc = loadSource('docs/cartera.js');
  const candSrc = transformCarteraUndoReplay(baseSrc);

  const facts = [
    { id: 'c1', tipo: 'cartera_cargo', ts: 1000, datos: { clienteId: 'cli-1', monto: 10, motivo: 'Fiado' } },
    { id: 'a1', tipo: 'cartera_abono', ts: 2000, datos: { clienteId: 'cli-1', monto: 5, motivo: 'Abono', opId: 'pay-1' } },
    { id: 'ap1', tipo: 'cartera_aplicacion', ts: 3000, datos: { clienteId: 'cli-1', abonoId: 'a1', accion: 'aplicar', opId: 'apply-1', partes: [{ cargoKey: 'cargo:c1', monto: 5 }] } },
    { id: 'u1', tipo: 'cartera_aplicacion', ts: 4000, datos: { clienteId: 'cli-1', abonoId: 'a1', cargoKey: 'cargo:c1', monto: 0, accion: 'desaplicar', opId: 'undo-1', targetAplicacionId: 'ap1' } },
    { id: 'ap2', tipo: 'cartera_aplicacion', ts: 5000, datos: { clienteId: 'cli-1', abonoId: 'a1', accion: 'aplicar', opId: 'apply-2', partes: [{ cargoKey: 'cargo:c1', monto: 5 }] } },
    { id: 'u2', tipo: 'cartera_aplicacion', ts: 6000, datos: { clienteId: 'cli-1', abonoId: 'a1', cargoKey: 'cargo:c1', monto: 0, accion: 'desaplicar', opId: 'undo-1', targetAplicacionId: 'ap1' } }
  ];

  const baseEnv = loadCartera(baseSrc, { fatos: facts });
  const baseRes = baseEnv.Cartera.calcularSaldo(facts, 'cli-1');
  assert.equal(baseRes.movimientos.find((m) => m.id === 'c1').aplicado, 0, 'RED confirmed on base: replayed undo-1 wiped ap2 to $0');

  const candEnv = loadCartera(candSrc, { fatos: facts });
  const candRes = candEnv.Cartera.calcularSaldo(facts, 'cli-1');
  assert.equal(candRes.movimientos.find((m) => m.id === 'c1').aplicado, 5, 'GREEN: replayed undo-1 preserved valid $5 re-application');
  assert.equal(candRes.conflictosAplicacion, 0, 'GREEN: exact idempotent replay produces 0 conflicts');

  const factsStaleTarget = facts.concat([
    { id: 'u3', tipo: 'cartera_aplicacion', ts: 7000, datos: { clienteId: 'cli-1', abonoId: 'a1', cargoKey: 'cargo:c1', monto: 0, accion: 'desaplicar', opId: 'undo-stale', targetAplicacionId: 'ap1' } }
  ]);
  const staleRes = candEnv.Cartera.calcularSaldo(factsStaleTarget, 'cli-1');
  assert.equal(staleRes.movimientos.find((m) => m.id === 'c1').aplicado, 5, 'stale targetAplicacionId ap1 does not wipe active ap2');

  const uFact1 = await candEnv.Cartera.desaplicarAbono('cli-1', 'a1', 'cargo:c1', { opId: 'undo-live-1', targetAplicacionId: 'ap2' });
  assert.equal(uFact1.datos.quien, 'Belén', 'real OCAuth author recorded');
  assert.equal(uFact1.datos.opId, 'undo-live-1');
  assert.equal(uFact1.datos.targetAplicacionId, 'ap2');
  assert.equal(candEnv.emitted.length, 1);
  assert.equal(candEnv.emitted[0].ev, 'cartera_aplicacion:registrado');

  const uFactDup = await candEnv.Cartera.desaplicarAbono('cli-1', 'a1', 'cargo:c1', { opId: 'undo-live-1', targetAplicacionId: 'ap2' });
  assert.equal(uFactDup.id, uFact1.id, 'idempotent retry returns same undo fact');
  await assert.rejects(
    () => candEnv.Cartera.desaplicarAbono('cli-1', 'a1', 'cargo:OTHER', { opId: 'undo-live-1', targetAplicacionId: 'ap2' }),
    (err) => err && err.status === 409
  );
});

test('2. plan-pagos.js: RED on base -> GREEN on PASO 1 (no _sinDuplicados + IDB read error returns error_lectura)', async () => {
  const baseSrc = loadSource('docs/plan-pagos.js');
  const candSrc = transformPlanPagosPaso1(baseSrc);
  assert.equal(candSrc.includes('function _sinDuplicados'), false, 'bifurcated _sinDuplicados removed');

  function runPlan(src) {
    const ctx = {
      console: { error: () => {} },
      Date, Math, JSON, Object, Array, Number, String, Boolean, Error, Promise,
      AMG: { Hechos: { todos: async () => { throw new Error('IDB disk I/O error'); } } }
    };
    ctx.window = ctx;
    vm.runInNewContext(src, ctx);
    return ctx.AMG.PlanPagos;
  }

  const baseState = await runPlan(baseSrc).estadoDelPlan('cli-1', Date.now());
  assert.equal(baseState.estado, 'sin_plan', 'RED confirmed on base: IDB error disguised as sin_plan');

  const candState = await runPlan(candSrc).estadoDelPlan('cli-1', Date.now());
  assert.equal(candState.estado, 'error_lectura', 'GREEN: IDB read failure returns explicit error_lectura');
  assert.equal(candState.hayPlan, null);
  assert.match(candState.error, /IDB disk I\/O error/);
});

test('3. pago-intento-idb.mjs + plan-pagos-ui.js: credit kind allowed + modalFiar opId custody & error_lectura UI', () => {
  const idbCand = transformPagoIntentoIdb(loadSource('src/pago-intento-idb.mjs'));
  assert.match(idbCand, /\['payment','allocation','credit'\]/);

  const uiCand = transformPlanPagosUIPaso1(loadSource('docs/plan-pagos-ui.js'));
  assert.match(uiCand, /error_lectura:\s*\{\s*bg:\s*"#19354B"/);
  assert.match(uiCand, /opId:\s*intentoActual\.opId/);
  assert.match(uiCand, /btn\.disabled\s*=\s*false;/);
  assert.match(uiCand, /kind:\s*"credit"/);
  new Function(uiCand);
});
