'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const {
  transformCarteraPaso3A,
  transformMockBackendPaso3A,
  transformPlanPagosPaso3A,
  transformPlanPagosUIPaso3A
} = require('./apply-paso3a-ux.cjs');

const productDir = path.resolve(process.env.PRODUCT_DIR);
const loadSource = (rel) => fs.readFileSync(path.join(productDir, rel), 'utf8');

test('1. Cartera.revertirAbono (DEV ABONO): owner-only 403, mandatory motivo, saldo restored, allocations released, append-only', async () => {
  const candCartera = transformCarteraPaso3A(loadSource('docs/cartera.js'));

  const hechos = [];
  const emitted = [];
  let seq = 0, rol = 'empleado';
  const ctx = {
    console, Date, Math, JSON, Object, Array, Number, String, Boolean, Error, Map, Set, WeakMap, Promise,
    OCAuth: { rolActual: () => rol, usuarioActual: () => ({ id: 'u1', nombre: 'Belén' }) },
    AMG: {
      EventBus: { emit: (ev, d) => emitted.push({ ev, d }) },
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
  vm.runInNewContext(candCartera, ctx);
  const C = ctx.AMG.Cartera;

  const cargo = await C.registrarMovimiento('c1', 'cargo', 50, 'Fiado collar', { opId: 'c-50' });
  const abono = await C.registrarMovimiento('c1', 'abono', 50, 'Abono mal digitado', { opId: 'p-50', metodoPago: 'transferencia' });
  assert.equal(abono.datos.metodoPago, 'transferencia');
  await C.aplicarAbono('c1', abono.id, [{ cargoKey: 'cargo:' + cargo.id, monto: 50 }], null, 'ap-50');
  const before = C.calcularSaldo(hechos, 'c1');
  assert.equal(before.saldo, 0);
  assert.equal(before.movimientos.find((m) => m.id === cargo.id).estado, 'pagado');

  await assert.rejects(() => C.revertirAbono('c1', abono.id, 'Error de dedo'), (e) => e && e.status === 403);
  rol = 'dueno';
  await assert.rejects(() => C.revertirAbono('c1', abono.id, '   '), (e) => e && e.status === 400);

  const rev = await C.revertirAbono('c1', abono.id, 'Era $5 no $50', { opId: 'rev-1' });
  assert.equal(rev.datos.etiqueta, 'DEV ABONO');
  assert.equal(rev.datos.quien, 'Belén');
  assert.equal(rev.datos.metodoPago, 'transferencia');
  const revDup = await C.revertirAbono('c1', abono.id, 'Era $5 no $50', { opId: 'rev-1' });
  assert.equal(revDup.id, rev.id);
  await assert.rejects(() => C.revertirAbono('c1', abono.id, 'Otro', { opId: 'rev-2' }), (e) => e && e.status === 409);

  const after = C.calcularSaldo(hechos, 'c1');
  assert.equal(after.saldo, -50);
  assert.equal(after.movimientos.find((m) => m.id === cargo.id).estado, 'pendiente');
  assert.ok(after.movimientos.some((m) => m.tipo === 'reverso_abono' && m.motivo.includes('DEV ABONO')));
  assert.ok(hechos.some((h) => h.id === abono.id));
});

test('2. plan-pagos.js fechaEnPalabras EN/ES + mock-backend.js /revertir-abono & metodoPago + plan-pagos-ui.js phone normalizer & i18n', () => {
  const planCand = transformPlanPagosPaso3A(loadSource('docs/plan-pagos.js'));
  let loc = 'es-EC';
  const ctxP = { Date, Math, JSON, Object, Array, Number, String, Boolean, Error, Promise, OCI18n: { locale: () => loc } };
  ctxP.window = ctxP;
  vm.runInNewContext(planCand, ctxP);
  assert.equal(ctxP.AMG.PlanPagos.fechaEnPalabras('2026-01-15T12:00:00Z'), '15 de enero');
  loc = 'en-US';
  assert.equal(ctxP.AMG.PlanPagos.fechaEnPalabras('2026-01-15T12:00:00Z'), 'January 15');

  const mbCand = transformMockBackendPaso3A(loadSource('docs/mock-backend.js'));
  assert.match(mbCand, /revertir-abono/);
  assert.match(mbCand, /metodoPago: body\.metodoPago/);

  const uiCand = transformPlanPagosUIPaso3A(loadSource('docs/plan-pagos-ui.js'));
  assert.match(uiCand, /normalizarTelefonoWA/);
  assert.match(uiCand, /mostrarReciboAbono/);
  assert.match(uiCand, /Guardando\.\.\./);
  assert.match(uiCand, /Reintentar lectura/);
  new Function(uiCand);
});
