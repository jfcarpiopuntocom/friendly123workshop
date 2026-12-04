'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const { schedule } = require('./plan-schedule.cjs');

const product = process.env.PRODUCT_DIR || resolve(__dirname, '..', '..', '..', 'friendly-123');
const window = {};
runInNewContext(readFileSync(resolve(product, 'docs/plan-pagos.js'), 'utf8'), { window });
const engine = window.AMG.PlanPagos;

test('replays the real plan calendar and keeps the final cent on the final installment', async () => {
  const payload = { clienteId: 'synthetic', montoTotal: 100, montoCuota: 33.33,
    primerVencimiento: new Date(2027, 0, 31).toISOString(), frecuencia: 'mensual',
    numCuotas: 3, diaAncla: 31 };
  const facts = [{ id: 'plan', tipo: 'plan_pago_creado', ts: 1, datos: payload }];
  const plan = await engine.planActivo('synthetic', { todos: facts });
  const projection = schedule(plan, engine._sumarPeriodos);
  assert.deepEqual(projection, { status: 'ready', total: 10000, installments: [
    { due: '2027-01-31', cents: 3333 }, { due: '2027-02-28', cents: 3333 },
    { due: '2027-03-31', cents: 3334 },
  ] });
  facts.push({ id: 'cancel', tipo: 'plan_pago_anulado', ts: 2, datos: { clienteId: 'synthetic' } });
  assert.deepEqual(schedule(await engine.planActivo('synthetic', { todos: facts }),
    engine._sumarPeriodos), { status: 'no-plan' });
});

test('applies recognized plan payments oldest first for reporting and separates due today', async () => {
  const { planBalance } = require('./plan-schedule.cjs');
  const facts = [
    { id: 'plan', tipo: 'plan_pago_creado', ts: 2, datos: { clienteId: 'synthetic', montoTotal: 100,
      montoCuota: 33.33, primerVencimiento: new Date(2027, 0, 31).toISOString(),
      frecuencia: 'mensual', numCuotas: 3, diaAncla: 31 } },
    { id: 'prior', tipo: 'cartera_abono', ts: 1, datos: { clienteId: 'synthetic', monto: 99 } },
    { id: 'included', tipo: 'cartera_abono', ts: 3, datos: { clienteId: 'synthetic', monto: 40 } },
    { id: 'other', tipo: 'cartera_abono', ts: 4, datos: { clienteId: 'other', monto: 99 } },
  ];
  const context = { todos: facts };
  const calendar = schedule(await engine.planActivo('synthetic', context), engine._sumarPeriodos);
  const state = await engine.estadoDelPlan('synthetic', new Date(2027, 2, 31), context);
  assert.equal(state.abonadoDesdeElPlan, 40);
  assert.deepEqual(planBalance(calendar, state, '2027-03-31'), {
    status: 'ready', overdue: 2666, dueToday: 3334, future: 0,
    oldestOverdue: '2027-02-28', excessPayments: 0,
  });
  assert.deepEqual(planBalance(calendar, state, '2027-02-30'), { status: 'pending' });
  assert.deepEqual(planBalance(calendar, { ...state, abonadoDesdeElPlan: 101 }, '2027-03-31'), {
    status: 'ready', overdue: 0, dueToday: 0, future: 0, oldestOverdue: null, excessPayments: 100,
  });
});
