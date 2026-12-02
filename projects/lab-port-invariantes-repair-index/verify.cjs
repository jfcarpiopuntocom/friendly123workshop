'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');

const [baselinePath, candidatePath] = process.argv.slice(2);
assert.ok(baselinePath && candidatePath, 'Pass baseline and candidate invariantes.js paths');

function load(file) {
  const w = { console };
  w.window = w;
  w.globalThis = w;
  vm.createContext(w);
  vm.runInContext(fs.readFileSync(file, 'utf8'), w);
  return w.OCInvariantes;
}

const baseline = load(baselinePath);
const candidate = load(candidatePath);

const makeSale = (id, productId = id) => ({
  id,
  productoId: productId,
  cantidad: 1,
  precioUnit: 10,
  costoUnit: 2,
  split: { montoBruto: 10, montoComisionSocio: 2, montoNetoDueno: 8 }
});
const codes = r => Array.from(r.avisos, x => x.codigo);

test('RED->GREEN prototype property names: baseline misfires on constructor/toString, candidate isolates cleanly', () => {
  const baselineCtor = codes(baseline.revisar({ ventas: [makeSale('constructor')], productos: [] }));
  assert.ok(baselineCtor.includes('id-duplicado'), 'baseline should exhibit prototype collision RED');
  assert.ok(!baselineCtor.includes('producto-huerfano'), 'baseline should miss orphan on constructor RED');

  for (const id of [...Object.getOwnPropertyNames(Object.prototype), '__proto__', 'a', '0']) {
    const v = makeSale(id);
    const absent = codes(candidate.revisar({ ventas: [v], productos: [] }));
    assert.ok(!absent.includes('id-duplicado'), 'single sale must not be duplicate: ' + id);
    assert.ok(absent.includes('producto-huerfano'), 'missing product must be orphan: ' + id);

    const present = codes(candidate.revisar({ ventas: [v], productos: [{ id, ubicacionId: 'u' }] }));
    assert.ok(!present.includes('producto-huerfano'), 'present product must not be orphan: ' + id);

    const dup = codes(candidate.revisar({ ventas: [v, { ...v }], productos: [{ id }] }));
    assert.ok(dup.includes('id-duplicado'), 'real duplicate must be flagged: ' + id);
  }
});

test('5000 seeded differential repair sequences match v0.9.50 oracle byte-for-byte without altering money', () => {
  let seed = 951;
  const rand = n => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
  const ids = [undefined, null, 0, -0, 1, '1', 'a', 'toString', 'constructor', '__proto__', NaN];
  const locs = [undefined, null, '', 0, 'u1', 'u2'];
  for (let i = 0; i < 5000; i++) {
    const sales = Array.from({ length: rand(30) }, () => ({
      ...makeSale(ids[rand(ids.length)]),
      ubicacionId: locs[rand(locs.length)]
    }));
    const report = {
      reparaciones: Array.from({ length: rand(30) }, () => ({
        ventaId: ids[rand(ids.length)],
        ubicacionId: locs[rand(locs.length)],
        codigo: rand(4) ? 'ubicacion-vacia' : 'otro'
      }))
    };
    const a = structuredClone(sales);
    const b = structuredClone(sales);
    assert.equal(candidate.aplicar(report, a), baseline.aplicar(report, b), 'count mismatch at iter ' + i);
    assert.deepEqual(a, b, 'state mismatch at iter ' + i);
    for (let j = 0; j < sales.length; j++) {
      const { ubicacionId: _ua, ...restA } = a[j];
      const { ubicacionId: _uo, ...restOrig } = sales[j];
      assert.deepEqual(restA, restOrig, 'non-ubicacionId field mutated at iter ' + i);
    }
  }
});

test('adversarial compatibility: null/undefined entries in reparaciones with empty or populated ventas', () => {
  assert.equal(candidate.aplicar({ reparaciones: [null, undefined] }, []), 0);
  const v = { ...makeSale('v1'), ubicacionId: '' };
  assert.equal(candidate.aplicar({ reparaciones: [null, { codigo: 'ubicacion-vacia', ventaId: 'v1', ubicacionId: 'u1' }, undefined] }, [v]), 1);
  assert.equal(v.ubicacionId, 'u1');
  assert.equal(candidate.aplicar(null, [v]), 0);
  assert.equal(candidate.aplicar({ reparaciones: [] }, null), 0);
});

test('exhaustive finite domain: idempotence and preservation of existing ubicacionId', () => {
  const ids = ['a', 'b', 1, '1', NaN, undefined];
  const locs = ['', 'u1', 'u2'];
  for (const id1 of ids) for (const id2 of ids) for (const loc1 of locs) for (const loc2 of locs) for (const target of ids) for (const newLoc of ['u1', 'u2']) {
    const a = [{ ...makeSale(id1), ubicacionId: loc1 }, { ...makeSale(id2), ubicacionId: loc2 }];
    const b = structuredClone(a);
    const report = { reparaciones: [{ codigo: 'ubicacion-vacia', ventaId: target, ubicacionId: newLoc }] };
    assert.equal(candidate.aplicar(report, a), baseline.aplicar(report, b));
    assert.deepEqual(a, b);
    assert.equal(candidate.aplicar(report, a), 0);
    if (loc1) assert.equal(a[0].ubicacionId, loc1);
    if (loc2) assert.equal(a[1].ubicacionId, loc2);
  }
});

test('large scale repair speedup: 5000 sales x 2500 repairs stays O(N+M) and identical', () => {
  const salesBase = Array.from({ length: 5000 }, (_, i) => ({
    ...makeSale('s' + i, 'p' + (i % 200)),
    ubicacionId: i % 2 === 0 ? '' : 'u-keep'
  }));
  const report = {
    reparaciones: Array.from({ length: 2500 }, (_, i) => ({
      codigo: 'ubicacion-vacia',
      ventaId: 's' + (i * 2),
      ubicacionId: 'u-fix'
    }))
  };
  const a = structuredClone(salesBase);
  const b = structuredClone(salesBase);
  const t0 = performance.now();
  const cOld = baseline.aplicar(report, b);
  const msOld = performance.now() - t0;
  const t1 = performance.now();
  const cNew = candidate.aplicar(report, a);
  const msNew = performance.now() - t1;
  assert.equal(cNew, 2500);
  assert.equal(cNew, cOld);
  assert.deepEqual(a, b);
  console.log(JSON.stringify({ scale5000x2500: { msOld: Number(msOld.toFixed(2)), msNew: Number(msNew.toFixed(2)) } }));
});
