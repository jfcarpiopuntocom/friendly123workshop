'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const product = process.env.PRODUCT_DIR || resolve(__dirname, '..', '..', '..', 'friendly-123');
const source = readFileSync(resolve(product, 'docs/plan-pagos.js'), 'utf8');
const anchor = 'var esperado = +(vencidas * plan.montoCuota).toFixed(2);';
assert.equal(source.split(anchor).length, 2);
const candidate = source.replace(anchor, [
  'var esperado = vencidas === plan.numCuotas ? plan.montoTotal :',
  '  Math.min(plan.montoTotal, +(vencidas * plan.montoCuota).toFixed(2));',
].join('\n        '));

async function projected(code, { total, regular, paid, date }) {
  const window = {};
  runInNewContext(code, { window });
  const client = 'synthetic';
  const todos = [
    { id: 'plan', ts: 1, tipo: 'plan_pago_creado', datos: {
      clienteId: client, montoTotal: total, montoCuota: regular, numCuotas: 3,
      primerVencimiento: new Date(2027, 0, 31).toISOString(), frecuencia: 'mensual', diaAncla: 31,
    } },
    { id: 'abono', ts: 2, tipo: 'cartera_abono', datos: { clienteId: client, monto: paid } },
  ];
  return window.AMG.PlanPagos.estadoDelPlan(client, date, { todos });
}

test('last payment uses the agreed total instead of three rounded installments', async () => {
  const data = { total: 100, regular: 33.33, paid: 99.99, date: new Date(2027, 2, 31) };
  const original = await projected(source, data);
  assert.equal(original.diferencia, 0);
  const fixed = await projected(candidate, data);
  assert.equal(fixed.esperadoAHoy, 100);
  assert.equal(fixed.diferencia, -0.01);
  assert.equal(fixed.estado, 'atrasado');
});

test('intermediate deadlines hold and rounded-up final installments cannot overstate debt', async () => {
  const data = { total: 100, regular: 33.33, paid: 40, date: new Date(2027, 1, 28) };
  assert.equal((await projected(candidate, data)).esperadoAHoy, 66.66);
  const roundedUp = { ...data, total: 100.01, regular: 33.34, paid: 100.01, date: new Date(2027, 2, 31) };
  const fixed = await projected(candidate, roundedUp);
  assert.equal(fixed.esperadoAHoy, 100.01);
  assert.equal(fixed.diferencia, 0);
});
