'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const [baselineFile, candidateFile, appRepo] = process.argv.slice(2);
assert.ok(baselineFile && candidateFile && appRepo, 'Usage: node verify.cjs <baseline> <candidate> <appRepo>');

const RM = require(path.join(appRepo, 'docs/core/business-read-model.js'));
const load = (src, rm = RM) => new Function('module', 'globalThis', 'require', src + '\nreturn module.exports')({ exports: {} }, {}, () => rm);

const beforeSrc = fs.readFileSync(baselineFile, 'utf8');
const afterSrc = fs.readFileSync(candidateFile, 'utf8');
const old = load(beforeSrc);
const now = load(afterSrc);

const sale = (i, key = 'r' + i, extra = {}) => ({
  id: 's' + i, ubicacionId: key, eventoId: 'e' + i, fecha: '2026-11-01',
  cantidad: 1, precioUnit: 35, costoUnit: 5, noCommission: true, ...extra
});
const expense = (id, extra = {}) => ({ id, ubicacionId: 'r1', fecha: '2026-11-01', monto: 2, ...extra });
const adj = (id, ventaId, extra = {}) => ({
  id, ventaId, fecha: '2026-11-10', montoComisionSocio: 0, montoNetoDueno: -1, tipo: 'devolucion', ...extra
});
const period = { from: '2026-11-01', to: '2026-11-30' };

test('L02 RED->GREEN: disjoint expenses and adjustments scan 2N entries instead of (1+S)*N', () => {
  const n = 500, scopes = 50;
  const sales = Array.from({ length: n }, (_, i) => sale(i, 'r' + (i % scopes)));
  const expenses = Array.from({ length: n }, (_, i) => expense('g' + i, { ubicacionId: 'r' + (i % scopes) }));
  const adjustments = Array.from({ length: n }, (_, i) => adj('a' + i, 's' + i));
  const input = { sales, expenses, adjustments, period };

  let oldExpScanned = 0, oldAdjScanned = 0, newExpScanned = 0, newAdjScanned = 0;
  const oldP = load(beforeSrc, { ...RM, businessResult(x) { oldExpScanned += (x.expenses || []).length; oldAdjScanned += (x.adjustments || []).length; return RM.businessResult(x); } });
  const newP = load(afterSrc, { ...RM, businessResult(x) { newExpScanned += (x.expenses || []).length; newAdjScanned += (x.adjustments || []).length; return RM.businessResult(x); } });

  const oldRes = oldP.build(input, false);
  const newRes = newP.build(input, false);
  assert.deepEqual(newRes, oldRes, 'full report parity on 500 disjoint sales/expenses/adjustments');
  assert.equal(oldExpScanned, (1 + scopes) * n, 'baseline RED: scans all expenses per scope');
  assert.equal(oldAdjScanned, (1 + scopes) * n, 'baseline RED: scans all adjustments per scope');
  assert.equal(newExpScanned, 2 * n, 'candidate GREEN: 2N expense scans');
  assert.equal(newAdjScanned, 2 * n, 'candidate GREEN: 2N adjustment scans');
});

test('L02 conflicts, general expenses, adversarial cap, and TypeError legacy fallback', () => {
  // General expense conflict quarantines all scopes; direct conflict only affected scopes
  const sales = [sale(1), sale(2), sale(3)];
  const a = expense('g'), b = expense('g', { ubicacionId: 'r2', monto: 3 });
  for (const expenses of [[a, b], [a, { ...b, ubicacionId: 'todas' }], [a, { ...b, borrado: true }], [a, { ...b, fecha: '2026-10-01' }]]) {
    for (const ordered of [expenses, expenses.slice().reverse()]) {
      const input = { sales, expenses: ordered, period };
      assert.deepEqual(now.build(input, false), old.build(input, false));
    }
  }

  // Linked historical sale & cross-scope adjustment conflicts
  const sHist = [sale('old', 'a', { fecha: '2026-10-01' }), sale('new', 'b'), sale('c', 'c')];
  const adjs = [adj('same', 'old'), adj('same', 'new', { montoNetoDueno: -2 }), adj('orphan', 'missing')];
  for (const mode of [false, true]) {
    for (const ordered of [adjs, adjs.slice().reverse()]) {
      assert.deepEqual(now.build({ sales: sHist, adjustments: ordered, period }, mode), old.build({ sales: sHist, adjustments: ordered, period }, mode));
    }
  }

  // Adversarial cross-scope conflict hits cap and falls back safely
  const advSales = Array.from({ length: 40 }, (_, i) => sale(i));
  const advExp = Array.from({ length: 40 }, (_, i) => expense('collision', { ubicacionId: 'r' + i, monto: i }));
  let origPassed = 0;
  const p = load(afterSrc, { ...RM, businessResult(x) { if (x.expenses === advExp) origPassed++; return RM.businessResult(x); } });
  assert.deepEqual(p.build({ sales: advSales, expenses: advExp, period }, false), old.build({ sales: advSales, expenses: advExp, period }, false));
  assert.equal(origPassed, 41);

  // Skipped legacy record with Symbol ubicacionId (throws TypeError on String(...)) falls back cleanly
  const sym = Symbol('legacy');
  const legacyExp = [expense('ok', { ubicacionId: 'r1' }), { id: 'bad', ubicacionId: sym, fecha: '2026-11-01', monto: 5, borrado: true }];
  assert.deepEqual(now.build({ sales: [sale(1), sale(2)], expenses: legacyExp, period }, false), old.build({ sales: [sale(1), sale(2)], expenses: legacyExp, period }, false));
});

test('L02 differential parity: 3000 randomized rack & event histories match baseline bit-for-bit', () => {
  let seed = 960;
  const rnd = (n) => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
  const ids = ['a', 'b', 'c', null, '', 0, '0', '__proto__'];
  const loc = ['r1', 'r2', 'r3', null, '', 0, 'todas'];
  const dates = ['2026-11-01', '2026-10-01', null, 'bad', '2026-11-30'];
  const money = [0, 1, 3.51, -2, null, 'invalid', 90071992547409.9];

  for (let i = 0; i < 3000; i++) {
    const sales = Array.from({ length: rnd(18) }, () => ({
      id: ids[rnd(ids.length)], ubicacionId: loc[rnd(loc.length)], eventoId: loc[rnd(loc.length)],
      fecha: dates[rnd(dates.length)], cantidad: 1, precioUnit: rnd(50), costoUnit: rnd(10),
      noCommission: true, borrado: rnd(8) === 0, anulada: rnd(8) === 0, devuelta: rnd(4) === 0,
      fechaDevolucion: dates[rnd(dates.length)]
    }));
    sales.push(sale('k1', 'r1'), sale('k2', 'r2'));
    const adjustments = Array.from({ length: rnd(18) }, () => ({
      id: ids[rnd(ids.length)], ventaId: [...ids, 'sk1', 'sk2', 'missing'][rnd(ids.length + 3)],
      fecha: dates[rnd(dates.length)], montoComisionSocio: money[rnd(money.length)],
      montoNetoDueno: money[rnd(money.length)],
      tipo: ['devolucion', 'recalculo-retroactivo', 'normal', undefined][rnd(4)],
      borrado: rnd(8) === 0
    }));
    const expenses = Array.from({ length: rnd(14) }, () => ({
      id: rnd(5) ? 'g' + rnd(6) : null, ubicacionId: loc[rnd(loc.length)], eventoId: loc[rnd(loc.length)],
      eventKey: rnd(3) ? undefined : 'id:e' + rnd(3), fecha: dates[rnd(dates.length)],
      monto: money[rnd(money.length)], categoria: rnd(4) ? 'general' : 'inventory', borrado: rnd(8) === 0
    }));
    const input = { sales, adjustments, expenses, period, coverage: { expenses: rnd(10) !== 0, adjustments: rnd(10) !== 0 } };
    for (const mode of [false, true]) {
      assert.deepEqual(now.build(input, mode), old.build(input, mode), 'seed ' + i + ' mode=' + mode);
    }
  }
});
