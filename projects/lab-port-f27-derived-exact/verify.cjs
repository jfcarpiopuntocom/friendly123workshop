'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const [baselinePath, candidatePath] = process.argv.slice(2);
assert.ok(baselinePath && candidatePath, 'Pass baseline and candidate business-read-model.js paths');

function loadModule(file) {
  const src = fs.readFileSync(file, 'utf8');
  const mod = { exports: {} };
  new Function('module', 'exports', 'globalThis', src)(mod, mod.exports, {});
  return mod.exports;
}

const baseline = loadModule(baselinePath);
const candidate = loadModule(candidatePath);
const M = Number.MAX_SAFE_INTEGER;
const bigSale = { id: 'a', fecha: '2026-11-01', cantidad: 1, precioUnit: 90071992547409.9, costoUnit: 0, noCommission: true, ubicacionId: 'r' };
const priorReturn = i => ({ id: 'b', fecha: '2026-10-01', cantidad: 1, precioUnit: 0, costoUnit: i / 100, noCommission: true, devuelta: true, fechaDevolucion: '2026-11-02', ubicacionId: 'r' });
const directExp = i => ({ id: 'g', fecha: '2026-11-01', monto: i / 100, ubicacionId: 'r' });
const evalWith = (MObj, sales, expenses, extra = {}) => MObj.businessResult({ sales, expenses, month: '2026-11', scope: { locationId: 'r' }, ...extra });

test('F27 derived RED->GREEN: intermediate overflow erases safe contribution on baseline, preserved on candidate', () => {
  assert.equal(baseline.saleAmounts(bigSale).houseCents, M);
  const red = evalWith(baseline, [bigSale, priorReturn(100)], [directExp(100)]);
  assert.equal(red.contributionCents, null, 'baseline should lose representable contribution on intermediate overflow (RED)');
  assert.equal(red.houseAfterExpensesCents, null, 'baseline should lose representable houseAfterExpenses (RED)');

  for (let i = 1; i <= 1000; i++) {
    for (const sales of [[bigSale, priorReturn(i)], [priorReturn(i), bigSale]]) {
      const r = evalWith(candidate, sales, [directExp(i)]);
      assert.equal(r.costCents, -i);
      assert.equal(r.directExpensesCents, i);
      assert.equal(r.contributionCents, M);
      assert.equal(r.houseAfterExpensesCents, M);
      assert.doesNotThrow(() => JSON.stringify(r));
    }
  }
});

test('F27 derived: genuine overflow, missing evidence, incoherent cut, and inventory expense stay null', () => {
  assert.equal(evalWith(candidate, [bigSale, priorReturn(100)], [directExp(99)]).contributionCents, null);
  assert.equal(evalWith(candidate, [bigSale, priorReturn(100)], [directExp(101)]).contributionCents, M - 1);
  assert.equal(evalWith(candidate, [bigSale, priorReturn(100)], [{ ...directExp(100), monto: null }]).contributionCents, null);
  assert.equal(evalWith(candidate, [bigSale, priorReturn(100)], [directExp(100)], { coverage: { coherent: false } }).contributionCents, null);
  assert.equal(evalWith(candidate, [bigSale, priorReturn(100)], [{ ...directExp(100), categoria: 'inventory' }]).houseAfterExpensesCents, null);
  assert.equal(evalWith(candidate, [bigSale, priorReturn(100)], [directExp(100)], { coverage: { adjustments: false } }).contributionCents, null);
});

test('F27 derived: 3000 seeded ordinary histories match v0.9.51 oracle identically without mutating input', () => {
  let seed = 952;
  const rnd = n => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
  for (let i = 0; i < 3000; i++) {
    const sales = Array.from({ length: rnd(30) }, () => ({
      ...bigSale,
      id: 's' + rnd(24),
      cantidad: 1 + rnd(3),
      precioUnit: rnd(2000) / 100,
      costoUnit: rnd(3) ? rnd(500) / 100 : null,
      fecha: rnd(2) ? '2026-11-01' : '2026-10-01',
      devuelta: rnd(3) === 0,
      fechaDevolucion: rnd(3) ? '2026-11-10' : null
    }));
    const expenses = Array.from({ length: rnd(15) }, (_, j) => ({
      id: 'g' + j,
      fecha: rnd(3) ? '2026-11-01' : null,
      monto: rnd(4) ? rnd(1000) / 100 : null,
      ubicacionId: rnd(3) ? 'r' : 'todas',
      categoria: rnd(5) ? 'general' : 'inventory'
    }));
    const input = {
      sales,
      expenses,
      month: '2026-11',
      scope: rnd(2) ? { locationId: 'r' } : {},
      coverage: { coherent: rnd(10) !== 0 }
    };
    const saved = structuredClone(input);
    assert.deepEqual(candidate.businessResult(input), baseline.businessResult(input), 'history ' + i);
    assert.deepEqual(input, saved);
  }
});
