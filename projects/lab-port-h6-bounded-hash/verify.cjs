'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createHash, webcrypto } = require('node:crypto');

const [baselinePath, candidatePath] = process.argv.slice(2);
assert.ok(baselinePath && candidatePath, 'Pass baseline and candidate hechos-chain-readonly.js paths');

const beforeSrc = fs.readFileSync(baselinePath, 'utf8');
const afterSrc = fs.readFileSync(candidatePath, 'utf8');

function load(src, cryptoObj = webcrypto) {
  const w = { crypto: cryptoObj, TextEncoder };
  w.window = w;
  vm.runInNewContext(src, w);
  return w.F123HechosChain.verificarCadenas;
}

function weak(s) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = (h1 ^ c) >>> 0;
    h1 = (h1 * 0x01000193) >>> 0;
    h2 = (h2 + c * (i + 1)) >>> 0;
  }
  return 'w:' + h1.toString(16) + h2.toString(16);
}

function makeFact(author, num, prev, mode = 'strong', pad = 0) {
  const h = {
    id: author + '-' + num,
    instanceId: author,
    autor: 'dueno',
    reloj: { [author]: num },
    ts: 1763400000000 + num,
    tipo: 'cartera_abono',
    datos: { monto: num, marker: 'é'.repeat(pad) },
    hashPrevio: prev
  };
  const raw = JSON.stringify(h);
  h.hash = mode === 'weak' ? weak(raw) : createHash('sha256').update(raw).digest('hex');
  return h;
}

function corpus(n, mode = 'strong', pad = 0) {
  const heads = new Map();
  const rows = [];
  for (let i = 0; i < n; i++) {
    const author = 'author' + (i % 4);
    const seq = Math.floor(i / 4) + 1;
    const fact = makeFact(author, seq, heads.get(author) || '', mode === 'mixed' && i % 3 === 0 ? 'weak' : 'strong', pad);
    heads.set(author, fact.hash);
    rows.push(fact);
  }
  return rows;
}

const plain = x => JSON.parse(JSON.stringify(x));

function tracker(onStart) {
  let active = 0, peak = 0, calls = 0;
  return {
    crypto: {
      subtle: {
        digest(...args) {
          calls++;
          active++;
          peak = Math.max(peak, active);
          if (onStart) onStart(calls);
          return webcrypto.subtle.digest(...args).finally(() => { active--; });
        }
      }
    },
    stats: () => ({ active, peak, calls })
  };
}

test('H6 RED->GREEN concurrency bound: baseline fans out unbounded, candidate caps at 64', async () => {
  const rows = corpus(256, 'strong', 128);
  const tOld = tracker();
  const resOld = plain(await load(beforeSrc, tOld.crypto)(rows));
  assert.deepEqual(resOld, { ok: true, origenes: 4, hechos: 256 });
  assert.equal(tOld.stats().peak, 256, 'baseline should exhibit unbounded fan-out (RED proof)');

  const rowsLarge = corpus(2048, 'strong', 128);
  const saved = structuredClone(rowsLarge);
  const tNew = tracker();
  const resNew = plain(await load(afterSrc, tNew.crypto)(rowsLarge));
  assert.deepEqual(resNew, { ok: true, origenes: 4, hechos: 2048 });
  assert.equal(tNew.stats().calls, 2048);
  assert.equal(tNew.stats().active, 0);
  assert.ok(tNew.stats().peak <= 64 && tNew.stats().peak > 0, 'candidate must bound concurrency to <= 64, got ' + tNew.stats().peak);
  assert.deepEqual(rowsLarge, saved);
});

test('H6 boundary sizes around window=64 match v0.9.50 oracle identically', async () => {
  const oldFn = load(beforeSrc);
  const newFn = load(afterSrc);
  for (const n of [0, 1, 63, 64, 65, 127, 128, 129, 256]) {
    const rows = corpus(n, 'mixed');
    assert.deepEqual(plain(await newFn(rows)), plain(await oldFn(rows)), 'valid boundary n=' + n);
    if (n > 0) {
      const tampered = structuredClone(rows);
      tampered[n - 1].datos.monto += 1;
      assert.deepEqual(plain(await newFn(tampered)), plain(await oldFn(tampered)), 'tail tamper n=' + n);
    }
  }
});

test('H6 240 seeded randomized mixed histories match v0.9.50 oracle and never mutate input', async () => {
  const oldFn = load(beforeSrc);
  const newFn = load(afterSrc);
  let seed = 950;
  const rnd = n => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
  for (let i = 0; i < 240; i++) {
    const rows = corpus(64 + rnd(96), 'mixed');
    if (i % 3 === 0) rows.reverse();
    const j = rnd(rows.length);
    switch (i % 6) {
      case 0: break;
      case 1: rows[j].datos.monto++; break;
      case 2: rows.splice(j, 1); break;
      case 3: rows.push(rows[j]); break;
      case 4: rows[j].hashPrevio = 'broken'; break;
      case 5: rows[j].id = 'bad'; break;
    }
    const saved = structuredClone(rows);
    assert.deepEqual(plain(await newFn(rows)), plain(await oldFn(rows)), 'history ' + i);
    assert.deepEqual(rows, saved);
  }
});

test('H6 preserves exact first failure in input order across windows and short-circuits later windows', async () => {
  const rows = corpus(160);
  rows[63].datos.monto = -1;
  rows[64].datos.monto = -2;
  for (const failAt of [1, 65]) {
    const makeMock = () => ({
      subtle: {
        digest(alg, bytes) {
          const monto = JSON.parse(new TextDecoder().decode(bytes)).datos.monto;
          if (monto === failAt) return Promise.reject(new Error('synthetic digest error'));
          return webcrypto.subtle.digest(alg, bytes);
        }
      }
    });
    assert.deepEqual(plain(await load(afterSrc, makeMock())(rows)), plain(await load(beforeSrc, makeMock())(rows)));
  }
  const bad = corpus(160);
  bad[5].datos.monto = -9;
  const t = tracker();
  assert.deepEqual(plain(await load(afterSrc, t.crypto)(bad)), { ok: false, razon: 'hash alterado' });
  assert.equal(t.stats().calls, 64, 'should stop after first failing window');
});

test('H6 adversarial edge cases: non-array, missing crypto, prototype authors, unserializable, mid-await mutation', async () => {
  const oldFn = load(beforeSrc);
  const newFn = load(afterSrc);

  for (const badInput of [null, undefined, {}, 'abc', 42]) {
    assert.deepEqual(plain(await newFn(badInput)), plain(await oldFn(badInput)));
  }

  // Prototype property names as author instanceId
  const protoChain = [];
  for (const name of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) {
    const f1 = makeFact(name, 1, '');
    const f2 = makeFact(name, 2, f1.hash);
    protoChain.push(f1, f2);
  }
  assert.deepEqual(plain(await newFn(protoChain)), plain(await oldFn(protoChain)));
  assert.equal((await newFn(protoChain)).ok, true);

  // Missing crypto fails closed for SHA-256, keeps weak legacy readable
  for (const rows of [corpus(130, 'mixed'), Array.from({ length: 130 }, (_, i) => makeFact('w' + i, 1, '', 'weak')), []]) {
    assert.deepEqual(plain(await load(afterSrc, null)(rows)), plain(await load(beforeSrc, null)(rows)));
  }

  // Circular / unserializable payload fails closed cleanly
  const circ = makeFact('c', 1, '');
  circ.datos.self = circ.datos;
  assert.deepEqual(plain(await newFn([circ])), { ok: false, razon: 'hash no verificable en este navegador' });

  // Concurrent mutation of caller array between batches cannot desync or crash candidate
  const mutable = corpus(130);
  const tMut = tracker(callCount => {
    if (callCount === 1) mutable.length = 0;
  });
  const resMut = plain(await load(afterSrc, tMut.crypto)(mutable));
  assert.deepEqual(resMut, { ok: true, origenes: 4, hechos: 130 });
  assert.equal(tMut.stats().calls, 130);
});
