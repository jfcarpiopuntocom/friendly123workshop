'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { aging } = require('./aging.cjs');
const dates = ['2026-12-04','2026-11-04','2026-11-03','2026-10-05',
  '2026-10-04','2026-09-05','2026-09-04',null,'2026-02-30'];
const dueDates = new Map(dates.map((date, id) => [id, date]));
const view = {
  puedeExportar: true, integridad: { ok: true }, saldo: -7,
  historial: [
    ...dates.map((_, id) => ({ id, tipo: 'cargo', monto: 1, pendiente: 1 })),
    { id: 'payment', tipo: 'abono', monto: 2, sinAsignar: 2 },
  ],
};

test('uses calendar-day boundaries and separates balance from unallocated cash', () => {
  const result = aging(view, '2026-12-04', dueDates);
  assert.deepEqual(result.buckets, {
    current: 100, days1to30: 100, days31to60: 200, days61to90: 200, over90: 100, undated: 200,
  });
  assert.equal(result.chargesOpen, 900);
  assert.equal(result.unapplied, 200);
  assert.equal(result.due, 700);
});
test('legacy purchases have unknown due dates, and unverified data has no buckets', () => {
  assert.equal(aging(view, '2026-12-04').buckets.undated, 900);
  assert.deepEqual(aging(view, '2026-02-30'), { status: 'pending' });
  assert.deepEqual(aging({ ...view, saldoProvisional: true }, '2026-12-04'), { status: 'pending' });
});
