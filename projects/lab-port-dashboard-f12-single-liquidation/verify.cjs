'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const [baselineFile, candidateFile] = process.argv.slice(2);
assert.ok(baselineFile && candidateFile, 'Usage: node verify.cjs <baseline-dashboard-main.js> <candidate-dashboard-main.js>');

const beforeSrc = fs.readFileSync(baselineFile, 'utf8');
const afterSrc = fs.readFileSync(candidateFile, 'utf8');

const cut = (src, a, b) => {
  const i = src.indexOf(a), j = src.indexOf(b, i + 1);
  assert.ok(i >= 0 && j > i, 'slice not found: ' + a);
  return src.slice(i, j);
};

function loadSaldos(src) {
  return new Function(
    cut(src, '  function cmPendienteVenta(', '  function cmPendienteDe(') +
    cut(src, '  function cmSaldos(filas)', '  function cmSaldosPeriodo(') +
    '\nreturn cmSaldos;'
  )();
}

function loadLiquidation(src) {
  const code =
    cut(src, '  function cmAjustes(', '  function cmFilas(mes)') +
    cut(src, '  function cmSaldos(filas)', '  function cmSaldosPeriodo(') +
    cut(src, '  function cmPendienteVenta(', '  function cmPendienteDe(');
  const block = cut(src, '    var liqPorPercha = ', '    return {\n      productos: productos,');
  return new Function(
    'ventas', 'e', '_ledgerObs', '_ledgerCore', '_ledgerDueRackMes', '_ledgerHeldRackMes', 'ubic', 'mesActual',
    'function mesLocalDe(x){return String(x||"").slice(0,7)};function cmMesActual(){return mesActual};\n' +
    code +
    '\nlet calls=0;const original=cmFilasDesde;cmFilasDesde=(...args)=>{calls++;return original(...args)};\n' +
    block + '\nreturn { liquidaciones, calls };'
  );
}

const oldSaldos = loadSaldos(beforeSrc);
const newSaldos = loadSaldos(afterSrc);
const oldLiq = loadLiquidation(beforeSrc);
const newLiq = loadLiquidation(afterSrc);

const row = (r, p, n) => ({
  mes: '2026-11',
  ubicacionId: r,
  _obligations: [{ payeeId: p, dueCents: n, paidCents: n + 1, heldCents: n + 2, signedAmountCents: 1000 }]
});

test('F12 RED->GREEN: delimiter collision merges distinct tuples in baseline, stays separate in candidate', () => {
  const rows = [row('a|b', 'c', 100), row('a', 'b|c', 200)];
  assert.equal(oldSaldos(rows).length, 1, 'baseline RED: collides a|b + c with a + b|c');
  for (const input of [rows, rows.slice().reverse()]) {
    const res = newSaldos(input);
    assert.equal(res.length, 2, 'candidate GREEN: distinct rack/payee tuples stay separate');
    for (const v of input) {
      const o = v._obligations[0];
      const hit = res.find((x) => x.ubicacionId === v.ubicacionId && x.payeeId === o.payeeId);
      assert.equal(hit.dueCents, o.dueCents);
      assert.equal(hit.paidCents, o.paidCents);
      assert.equal(hit.heldCents, o.heldCents);
    }
  }
});

test('F12: 3000 ordinary histories preserve exact output/order + 1000 colliding pairs stay separate', () => {
  let seed = 959;
  const rnd = (n) => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
  for (let i = 0; i < 3000; i++) {
    const rows = Array.from({ length: rnd(25) }, () => ({
      mes: ['2026-11', '2026-10', null][rnd(3)],
      ubicacionId: ['r1', 'r2', 1, '1', null, 0][rnd(6)],
      ubicacionNombre: ['a', 'b', ''][rnd(3)],
      comisionPendiente: rnd(100),
      comisionPct: rnd(2) ? 20 : null,
      _obligations: Array.from({ length: rnd(4) }, () => ({
        payeeId: ['p1', 'p2', 1, '1', null, ''][rnd(6)],
        dueCents: rnd(1000) - 500,
        paidCents: rnd(1000),
        heldCents: rnd(1000),
        signedAmountCents: rnd(1000) - 500
      }))
    }));
    assert.deepEqual(newSaldos(rows), oldSaldos(rows), 'history ' + i);
  }
  for (let i = 0; i < 1000; i++) {
    const x = 'r' + i, y = 'x' + i, z = 'p' + i;
    const rows = [row(x + '|' + y, z, 100), row(x, y + '|' + z, 200)];
    assert.equal(newSaldos(rows).length, 2);
    assert.equal(newSaldos(rows.slice().reverse()).length, 2);
  }
});

test('Single liquidation projection RED->GREEN: cmFilasDesde called once instead of 1+R times with identical output', () => {
  const money = (c) => c / 100;
  const sale = (id, rack) => ({
    id, ubicacionId: rack, ubicacionNombre: 'Rack ' + rack, fecha: '2026-11-10', mes: '2026-11',
    precioUnit: 35, cantidad: 1, comisionPct: 20, comisionAsociado: 7, netoCasa: 28, promotoraId: 'p1'
  });
  const obs = (id, rack) => ({
    kind: 'sale', sourceId: String(id), locationId: rack, payeeId: 'p1', order: '2026-11-10|' + id,
    signedAmountCents: 700, dueCents: 700, paidCents: 0, heldCents: 0
  });
  for (const groups of [1, 10, 50]) {
    const ventas = Array.from({ length: 400 }, (_, i) => sale('s' + i, 'r' + (i % groups)));
    const obligations = ventas.map((v) => obs(v.id, v.ubicacionId));
    const ubic = Object.fromEntries(Array.from({ length: groups }, (_, i) => ['r' + i, { id: 'r' + i, nombre: 'Rack r' + i, promotoraId: 'p1' }]));
    const e = { ubicaciones: Object.values(ubic), ajustesComision: [], payoutConflicts: [] };
    const dueMap = Object.fromEntries(Object.keys(ubic).map((r) => ['2026-11|' + r, 700]));
    const a = oldLiq(ventas, e, obligations, { money }, dueMap, {}, ubic, '2026-11');
    const b = newLiq(ventas, e, obligations, { money }, dueMap, {}, ubic, '2026-11');
    assert.equal(a.calls, 1 + groups, 'baseline RED: calls cmFilasDesde 1+R times');
    assert.equal(b.calls, 1, 'candidate GREEN: calls cmFilasDesde exactly once');
    assert.deepEqual(b.liquidaciones, a.liquidaciones, 'exact liquidation parity for groups=' + groups);
  }
});
