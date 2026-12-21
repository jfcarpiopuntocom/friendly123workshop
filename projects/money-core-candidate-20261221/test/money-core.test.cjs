'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Money = require('../money-core.js');

const PROD_ROOT = '/home/antigravity/jfcarpiopuntocom/friendly-123';

test('RED reproduction: actual friendly-123 payout-ledger stableJSON emits invalid JSON on undefined', () => {
  const plPath = path.join(PROD_ROOT, 'docs/core/payout-ledger.js');
  if (!fs.existsSync(plPath)) return; // skip cleanly if prod repo not mounted
  const plSrc = fs.readFileSync(plPath, 'utf8');
  const start = plSrc.indexOf('function stableJSON(value)');
  const end = plSrc.indexOf('\n  function requestSignature', start);
  const stableJSON = new Function(plSrc.slice(start, end) + '\nreturn stableJSON;')();

  assert.throws(() => JSON.parse(stableJSON({ a: 1, b: undefined, c: 3 })), SyntaxError);
  assert.throws(() => JSON.parse(stableJSON([1, undefined, 3])), SyntaxError);
});

test('GREEN: Money.canonicalJson always emits valid RFC 8785-aligned JSON', () => {
  const objOut = Money.canonicalJson({ z: 1, a: 2, b: undefined, m: { y: -0, x: 4 } });
  assert.equal(objOut, '{"a":2,"m":{"x":4,"y":0},"z":1}');
  assert.deepEqual(JSON.parse(objOut), { a: 2, m: { x: 4, y: 0 }, z: 1 });

  const arrOut = Money.canonicalJson([1, undefined, () => {}, 3]);
  assert.equal(arrOut, '[1,null,null,3]');
  assert.deepEqual(JSON.parse(arrOut), [1, null, null, 3]);

  assert.equal(Money.canonicalJson({ a: NaN, b: Infinity }), '{"a":null,"b":null}');
  assert.equal(Money.canonicalJson({ big: 9007199254740993n }), '{"big":"9007199254740993"}');
});

test('RED/GREEN: exact decimal parsing and commercial half-away-from-zero rounding', () => {
  // Naive JS float bugs confirmed in benchmark:
  assert.equal(Math.round(1.005 * 100), 100); // RED baseline
  assert.equal(Math.round(35.855 * 100), 3585); // RED baseline
  assert.equal(Math.round(0.50 * 1.15 * 100), 57); // RED baseline (IVA 15% Ecuador)

  // GREEN candidate:
  assert.equal(Money.toCents('1.005'), 101);
  assert.equal(Money.toCents(1.005), 101);
  assert.equal(Money.toCents('35.855'), 3586);
  assert.equal(Money.toCents('1e-7'), 0);
  assert.equal(Money.toCents(1e-7), 0);
  assert.equal(Money.toCents('-0'), 0);

  // Symmetric reversal rounding:
  assert.equal(Money.toCents('-1.005'), -101);
  assert.equal(Money.mulHalfUpCents('0.50', '1.15'), 58);
  assert.equal(Money.mulHalfUpCents('-0.50', '1.15'), -58);
  assert.equal(Money.mulHalfUpCents('19.99', '1.15'), 2299);
  assert.equal(Money.mulHalfUpCents('0.10', '0.15'), 2); // assistant 15% of 10¢
  assert.equal(Money.mulHalfUpCents('0.335', '3'), 101); // avoids currency.js pre-round bug (102)
});

test('GREEN: safe bigint precision beyond 2^53 and explicit RangeError on unsafe JS number cast', () => {
  assert.equal(Money.toCentsBig('90071992547409.93') + 1n, 9007199254740994n);
  assert.throws(() => Money.toCents('90071992547409.93'), RangeError);
});

test('GREEN: exact allocation conservation across 1,900 installment cases + negative reversals', () => {
  assert.deepEqual(Money.allocateCents(10000, [1, 1, 1]), [3334, 3333, 3333]);
  assert.deepEqual(Money.allocateCents(-10000, [1, 1, 1]), [-3334, -3333, -3333]);
  for (let c = 1; c <= 100; c++) {
    for (let n = 2; n <= 20; n++) {
      const parts = Money.allocateCents(c, Array(n).fill(1));
      assert.equal(parts.reduce((a, b) => a + b, 0), c);
      assert.ok(parts.every((p) => Number.isInteger(p) && p >= 0));
    }
  }
});

test('GREEN: formatUSD display helper', () => {
  assert.match(Money.formatUSD(1999, 'es-EC'), /19[.,]99/);
  assert.equal(Money.ENGINE, 'dinero-2.0.2-bigint-half-up');
});
