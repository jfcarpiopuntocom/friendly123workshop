'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const [baselineFile, candidateFile] = process.argv.slice(2);
assert.ok(baselineFile && candidateFile, 'Usage: node verify.cjs <baseline> <candidate>');

const beforeSrc = fs.readFileSync(baselineFile, 'utf8');
const afterSrc = fs.readFileSync(candidateFile, 'utf8');

function load(src, hist, histCheckpoints, measure = false) {
  const a = src.indexOf('historyHashes: async (id) => {');
  const b = src.indexOf('readPerId: async (id) => {', a);
  assert.ok(a >= 0 && b > a, 'historyHashes slice not found');
  const block = src.slice(a, b).trim().replace(/,$/, '');
  const ctx = vm.createContext({ hist, histCheckpoints });
  if (measure) {
    vm.runInContext('globalThis.scans=0;const old=Array.prototype.indexOf;Array.prototype.indexOf=function(...a){scans+=this.length;return old.apply(this,a)};', ctx);
  }
  const fn = vm.runInContext('({' + block + '}).historyHashes', ctx);
  return { fn, scans: () => ctx.scans || 0 };
}

const plain = (x) => JSON.parse(JSON.stringify(x));

test('RED->GREEN: historyHashes eliminates O(N^2) Array.prototype.indexOf scans while keeping exact order', async () => {
  const n = 1000, values = Array.from({ length: n }, (_, i) => 'h' + i);
  const oldP = load(beforeSrc, { s: values }, { s: [] }, true);
  const newP = load(afterSrc, { s: values }, { s: [] }, true);
  const expected = values.slice().reverse();
  assert.deepEqual(plain(await oldP.fn('s')), expected);
  assert.ok(oldP.scans() > 400000, 'baseline RED: quadratic indexOf scans (' + oldP.scans() + ')');
  assert.deepEqual(plain(await newP.fn('s')), expected);
  assert.equal(newP.scans(), 0, 'candidate GREEN: zero Array.prototype.indexOf scans');
});

test('4000 generated inputs preserve exact order, dedup, prototype safety and shelf scope', async () => {
  let seed = 962;
  const rnd = (n) => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
  const pool = ['a', 'b', 'c', 'constructor', '__proto__', '0', 0, false, true, null, undefined, '', 42, '  '];
  for (let i = 0; i < 4000; i++) {
    const h = Array.from({ length: rnd(60) }, () => pool[rnd(pool.length)]);
    const c = Array.from({ length: rnd(60) }, () => pool[rnd(pool.length)]);
    if (i % 5 === 0 && h.length) delete h[0];
    if (i % 7 === 0 && c.length) delete c[0];
    const hist = { s: h, other: ['never-other'] };
    const checks = { s: c, other: ['never-check'] };
    const a = await load(beforeSrc, hist, checks).fn('s');
    const b = await load(afterSrc, hist, checks).fn('s');
    assert.deepEqual(plain(b), plain(a), 'history ' + i);
  }
});
