'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const Money = require('../money-core.js');

const BASE_DIR = path.resolve(__dirname, '..');
const patchedSalesAuditSrc = fs.readFileSync(path.join(BASE_DIR, 'staged/docs/core/sales-audit.js'), 'utf8');
const patchedPayoutLedgerSrc = fs.readFileSync(path.join(BASE_DIR, 'staged/docs/core/payout-ledger.js'), 'utf8');

function loadSalesAudit(withMoneyCore) {
  const ctx = { Intl, Date, Math, Number, String, Array, Object, Set, Map, JSON };
  ctx.globalThis = ctx;
  if (withMoneyCore) ctx.OCMoneyCore = Money;
  vm.createContext(ctx);
  vm.runInContext(patchedSalesAuditSrc, ctx);
  return ctx.OCSalesAudit;
}

const sale = (id, amount, extra = {}) => ({
  id,
  fecha: '2026-10-09T01:00:00Z',
  cantidad: 1,
  precioUnit: amount,
  productoNombre: 'Bar drink',
  ubicacionId: 'bar',
  ...extra,
});

for (const withCore of [false, true]) {
  const mode = withCore ? 'with OCMoneyCore (dinero-v2-bigint)' : 'standalone fallback';
  test(`sales-audit patched (${mode}): preserves prod contract + fixes float drift`, () => {
    const c = loadSalesAudit(withCore);
    const rows = [
      sale('a', 17, { formaPago: 'cash' }),
      sale('b', 17, { formaPago: 'efectivo' }),
      sale('c', 20, { formaPago: 'fiado' }),
      sale('d', 7, { formaPago: 'card' }),
      sale('e', 9),
      sale('f', 5, { formaPago: 'cash', devuelta: true }),
      sale('g', 80, { anulada: true }),
    ];
    const before = JSON.stringify(rows);
    const r = c.report(rows, { from: '2026-10-08', to: '2026-10-08', timeZone: 'America/Guayaquil' });
    assert.equal(r.salesCents, 7500);
    assert.equal(r.returnedCents, 500);
    assert.equal(r.netCents, 7000);
    assert.equal(r.cashCents, 3400);
    assert.equal(r.creditCents, 2000);
    assert.equal(r.nonCashCents, 700);
    assert.equal(r.unspecifiedCents, 900);
    assert.equal(r.rows.length, 6);
    assert.equal(JSON.stringify(rows), before);

    // Adversarial float vectors previously broken by Math.round(price * units * 100):
    const adv = c.report([
      sale('adv1', 1.005, { formaPago: 'cash' }),
      sale('adv2', 0.50, { cantidad: 1.15, formaPago: 'cash' }),
      sale('adv3', 0.335, { cantidad: 3, formaPago: 'cash' }),
      sale('adv4', 1e-7, { formaPago: 'cash' }),
    ], { from: '2026-10-08', to: '2026-10-08', timeZone: 'America/Guayaquil' });
    const byId = Object.fromEntries(adv.rows.map((x) => [x.id, x]));
    assert.equal(byId.adv1.amountCents, 101);
    assert.equal(byId.adv1.unitCents, 101);
    assert.equal(byId.adv2.amountCents, 58);
    assert.equal(byId.adv3.amountCents, 101);
    assert.equal(byId.adv4.amountCents, 0);
    assert.equal(adv.invalid, 0);
  });
}

test('payout-ledger patched: stableJSON emits valid RFC 8785 JSON and mergePaymentEvidence still works', () => {
  const ctx = { Math, Number, String, Array, Object, Set, Map, JSON, BigInt, console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(patchedPayoutLedgerSrc, ctx);
  const PL = ctx.OCPayoutLedger;

  // Verify patched stableJSON handles undefined cleanly
  const fnStart = patchedPayoutLedgerSrc.indexOf('function stableJSON(value)');
  const fnEnd = patchedPayoutLedgerSrc.indexOf('\n  function requestSignature', fnStart);
  const stableJSON = new Function(patchedPayoutLedgerSrc.slice(fnStart, fnEnd) + '\nreturn stableJSON;')();
  assert.equal(stableJSON({ b: 2, a: 1, u: undefined }), '{"a":1,"b":2}');
  assert.equal(stableJSON([1, undefined, 3]), '[1,null,3]');
  assert.equal(stableJSON({ x: -0, y: NaN }), '{"x":0,"y":null}');

  // Conflicting payment with undefined metadata must merge cleanly without invalid JSON keys
  const base = {
    id: 'p1', opId: 'op-1', status: 'paid', locationId: 'loc1', payeeId: 's1',
    period: '2026-12', amountCents: 1000, method: 'efectivo', note: undefined,
    items: [{ kind: 'sale', sourceId: 'v1', payeeId: 's1', amountCents: 1000 }],
  };
  const copySame = {
    id: 'p1', opId: 'op-1', status: 'paid', locationId: 'loc1', payeeId: 's1',
    period: '2026-12', amountCents: 1000, method: 'efectivo',
    items: [{ kind: 'sale', sourceId: 'v1', payeeId: 's1', amountCents: 1000 }],
  };
  const merged = PL.mergePaymentEvidence([base, copySame], []);
  assert.equal(merged.conflicts.length, 0);
  assert.equal(merged.payouts.length, 1);
});
