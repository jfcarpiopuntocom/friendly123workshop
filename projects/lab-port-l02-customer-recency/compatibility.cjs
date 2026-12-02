'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');

const [baselinePath, candidatePath] = process.argv.slice(2);
assert.ok(baselinePath && candidatePath, 'Pass baseline and candidate dashboard-main.js paths');

function projection(file) {
  const source = fs.readFileSync(file, 'utf8');
  const from = source.indexOf('  function ventaEsDeCliente(');
  const to = source.indexOf('  /* ---------------------------------------------------------------- VISTAS', from);
  assert.ok(from >= 0 && to > from, 'Customer projection not found in ' + file);
  const run = new Function('datos', 'Date', source.slice(from, to) + '; return clientesConCompras();');
  return data => run(structuredClone(data), class extends Date {
    static now() { return Date.UTC(2026, 11, 1); }
  });
}

const baseline = projection(baselinePath);
const candidate = projection(candidatePath);
const customer = { id: 'a', nombre: 'Ada' };
const sale = { clienteId: 'a', fecha: '2026-11-30' };
const uncoercible = { toString: null };

const cases = [
  ['unmatched sale date', [customer], [sale, { clienteId: 'orphan', fecha: uncoercible }], 1],
  ['customer name unused for ID matching', [{ ...customer, nombre: uncoercible }], [sale], 1],
  ['no purchases and no name matching', [{ ...customer, nombre: uncoercible }], [], undefined]
];
for (const [name, clientes, ventas, days] of cases) {
  test(name, () => {
    const data = { clientes, ventas };
    const expected = baseline(data);
    assert.equal(expected[0].recencia, days);
    assert.deepEqual(candidate(data), expected);
  });
}

test('a matched non-convertible sale date still raises the historical error', () => {
  const data = { clientes: [customer], ventas: [{ ...sale, fecha: uncoercible }] };
  assert.throws(() => baseline(data), TypeError);
  assert.throws(() => candidate(data), TypeError);
});
