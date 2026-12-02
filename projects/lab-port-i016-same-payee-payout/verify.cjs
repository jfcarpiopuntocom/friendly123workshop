'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const [baselinePath, candidatePath, productRoot] = process.argv.slice(2);
assert.ok(baselinePath && candidatePath && productRoot,
  'Usage: node verify.cjs <baseline-payout-ledger.js> <candidate-payout-ledger.js> <friendly-123-dir>');

function loadLedger(file) {
  const m = { exports: {} };
  new Function('module', 'exports', 'globalThis', fs.readFileSync(file, 'utf8'))(m, m.exports, {});
  return m.exports;
}

const baseline = loadLedger(baselinePath);
const candidate = loadLedger(candidatePath);

test('I-016 RED->GREEN: same-payee two-role sale credits a $10 receipt once, preserving 2 obligation rows', () => {
  const sale = {
    id: 'v-same', fecha: '2026-11-15T10:00:00Z', ubicacionId: 'r1',
    split: { reparto: [{ rol: 'vendedor', promotoraId: 'pA', monto: 10 }, { rol: 'asistente', promotoraId: 'pA', monto: 10 }] }
  };
  const locations = [{ id: 'r1', promotoraId: 'pA' }];
  const payouts = [{
    id: 'pay1', opId: 'op1', status: 'paid', payeeId: 'pA', locationId: 'r1', period: '2026-11',
    amountCents: 1000, items: [{ kind: 'sale', sourceId: 'v-same', payeeId: 'pA', amountCents: 1000 }]
  }];
  const input = { sales: [sale], locations, payouts, month: '2026-11', locationId: 'r1' };

  const oldBal = baseline.balancesByPayee(input)[0];
  assert.equal(oldBal.paidCents, 2000, 'baseline should double-credit $10 as $20 (RED)');
  assert.equal(oldBal.dueCents, 0, 'baseline should erase remaining $10 due (RED)');

  const newObs = candidate.buildObligations(input);
  assert.equal(newObs.length, 2, 'must preserve row cardinality for both roles');
  const newBal = candidate.balancesByPayee(input)[0];
  assert.equal(newBal.earnedCents, 2000);
  assert.equal(newBal.paidCents, 1000);
  assert.equal(newBal.dueCents, 1000);
  assert.equal(newBal.overpaidCents, 0);
});

test('I-016 full multi-step lifecycle: partial ($10) -> partial ($6) -> final ($4) -> reverse ($6) -> overpaid ($25)', () => {
  const sale = {
    id: 'v1', fecha: '2026-11-10T10:00:00Z', ubicacionId: 'r1',
    split: { reparto: [{ rol: 'vendedor', promotoraId: 'pA', monto: 10 }, { rol: 'asistente', promotoraId: 'pA', monto: 10 }] }
  };
  const locations = [{ id: 'r1', promotoraId: 'pA' }];
  const payouts = [];
  const state = () => candidate.balancesByPayee({ sales: [sale], locations, payouts, month: '2026-11', locationId: 'r1' })[0];

  // Step 1: pay $10
  const p1 = candidate.planPayout({ sales: [sale], locations, payouts, month: '2026-11', locationId: 'r1', payeeId: 'pA', amountCents: 1000, opId: 'op1', id: 'pay1', method: 'efectivo' });
  assert.ok(p1.payout);
  payouts.push(p1.payout);
  assert.equal(state().paidCents, 1000);
  assert.equal(state().dueCents, 1000);

  // Step 2: pay $6
  const p2 = candidate.planPayout({ sales: [sale], locations, payouts, month: '2026-11', locationId: 'r1', payeeId: 'pA', amountCents: 600, opId: 'op2', id: 'pay2', method: 'efectivo' });
  assert.ok(p2.payout);
  payouts.push(p2.payout);
  assert.equal(state().paidCents, 1600);
  assert.equal(state().dueCents, 400);

  // Step 3: pay remaining $4 (and verify $5 is rejected)
  const tooMuch = candidate.planPayout({ sales: [sale], locations, payouts, month: '2026-11', locationId: 'r1', payeeId: 'pA', amountCents: 500, opId: 'op-over', id: 'pay-over', method: 'efectivo' });
  assert.equal(tooMuch.status, 409);
  const p3 = candidate.planPayout({ sales: [sale], locations, payouts, month: '2026-11', locationId: 'r1', payeeId: 'pA', amountCents: 400, opId: 'op3', id: 'pay3', method: 'efectivo' });
  assert.ok(p3.payout);
  payouts.push(p3.payout);
  assert.equal(state().paidCents, 2000);
  assert.equal(state().dueCents, 0);

  // Step 4: reverse middle $6 payout -> restores $6 due
  payouts.push({ ...p2.payout, id: 'rev2', opId: 'rev-op2', reversalOf: 'pay2' });
  assert.equal(state().paidCents, 1400);
  assert.equal(state().dueCents, 600);

  // Step 5: genuine overpayment ($25 total) records exact $5 overpaid on last row
  const overPayouts = [{ id: 'po', opId: 'opo', status: 'paid', payeeId: 'pA', locationId: 'r1', period: '2026-11',
    amountCents: 2500, items: [{ kind: 'sale', sourceId: 'v1', payeeId: 'pA', amountCents: 2500 }] }];
  const over = candidate.balancesByPayee({ sales: [sale], locations, payouts: overPayouts, month: '2026-11', locationId: 'r1' })[0];
  assert.equal(over.paidCents, 2500);
  assert.equal(over.dueCents, -500);
  assert.equal(over.overpaidCents, 500);
});

test('I-016 voided same-payee sale emits one void recovery equal to actual cash paid, never doubled', () => {
  const voidSale = {
    id: 'v-void', fecha: '2026-11-10T10:00:00Z', anulada: true, anuladaEn: '2026-11-12T10:00:00Z', ubicacionId: 'r1',
    split: { reparto: [{ rol: 'vendedor', promotoraId: 'pA', monto: 10 }, { rol: 'asistente', promotoraId: 'pA', monto: 10 }] }
  };
  const payouts = [{
    id: 'pay1', opId: 'op1', status: 'paid', payeeId: 'pA', locationId: 'r1', period: '2026-11',
    amountCents: 1000, items: [{ kind: 'sale', sourceId: 'v-void', payeeId: 'pA', amountCents: 1000 }]
  }];
  const obs = candidate.buildObligations({ sales: [voidSale], locations: [{ id: 'r1', promotoraId: 'pA' }], payouts, month: '2026-11', locationId: 'r1' });
  const voids = obs.filter(o => o.kind === 'void');
  assert.equal(voids.length, 1);
  assert.equal(voids[0].amountCents, -1000);
  assert.equal(voids[0].dueCents, -1000);
});

test('I-016 same-payee multi-role return adjustment consumes credit once', () => {
  const sale = { id: 'v2', fecha: '2026-11-01T10:00:00Z', ubicacionId: 'r1', split: { montoComisionSocio: 20 } };
  const adj = {
    id: 'aj-dev-v2', tipo: 'devolucion', ventaId: 'v2', fecha: '2026-11-05T10:00:00Z', ubicacionId: 'r1',
    reparto: [{ promotoraId: 'pA', monto: -10 }, { promotoraId: 'pA', monto: -10 }]
  };
  const payouts = [{
    id: 'pay1', opId: 'op1', status: 'paid', payeeId: 'pA', locationId: 'r1', period: '2026-11',
    amountCents: 1000, items: [{ kind: 'adjustment', sourceId: 'aj-dev-v2', payeeId: 'pA', amountCents: 1000, offset: true }]
  }];
  const obs = candidate.buildObligations({ sales: [sale], adjustments: [adj], locations: [{ id: 'r1', promotoraId: 'pA' }], payouts, month: '2026-11', locationId: 'r1' });
  const adjRows = obs.filter(o => o.kind === 'adjustment');
  assert.equal(adjRows.length, 2);
  assert.equal(adjRows.reduce((s, r) => s + r.paidCents, 0), 1000);
  assert.equal(adjRows.reduce((s, r) => s + r.dueCents, 0), -1000);
});

test('I-016 100% parity with baseline on all distinct-payee histories (1000 seeded histories)', () => {
  let seed = 955;
  const rnd = n => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
  const payees = ['ana', 'beto', 'caro', 'dani'];
  const locations = [{ id: 'r1', promotoraId: 'ana' }, { id: 'r2', promotoraId: 'beto' }];
  for (let i = 0; i < 1000; i++) {
    const sales = Array.from({ length: rnd(8) }, (_, j) => {
      const p1 = payees[rnd(2)], p2 = payees[2 + rnd(2)]; // always distinct
      return {
        id: 's' + j, fecha: '2026-11-10T10:00:00Z', ubicacionId: rnd(2) ? 'r1' : 'r2',
        anulada: rnd(5) === 0, anuladaEn: '2026-11-12T10:00:00Z', liquidada: rnd(6) === 0,
        split: rnd(2) ? { reparto: [{ promotoraId: p1, monto: 5 + rnd(20) }, { promotoraId: p2, monto: 3 + rnd(10) }] } : { montoComisionSocio: 5 + rnd(20) }
      };
    });
    const payouts = Array.from({ length: rnd(6) }, (_, k) => {
      const pid = payees[rnd(4)];
      const amt = 100 + rnd(1500);
      return {
        id: 'p' + k, opId: 'op' + k, status: 'paid', payeeId: pid, locationId: 'r1', period: '2026-11',
        amountCents: amt, items: [{ kind: rnd(4) ? 'sale' : 'void', sourceId: 's' + rnd(8), payeeId: pid, amountCents: amt }]
      };
    });
    const input = { sales, locations, payouts, month: '2026-11' };
    assert.deepEqual(candidate.buildObligations(input), baseline.buildObligations(input), 'distinct history ' + i);
  }
});
