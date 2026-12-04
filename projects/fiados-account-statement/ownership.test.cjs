'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const product = process.env.PRODUCT_DIR || resolve(__dirname, '..', '..', '..', 'friendly-123');
const { statement } = require('./statement.cjs');
const backend = readFileSync(resolve(product, 'docs/mock-backend.js'), 'utf8');
const start = backend.indexOf('async function _vistaCarteraConVinculos(');
const end = backend.indexOf('\n  }', start);
assert.ok(start >= 0 && end > start);
const original = backend.slice(start, end + 4);
const anchor = 'const pendientes = vista.historial.filter';
assert.equal(original.split(anchor).length, 2);
const candidate = original.replace(anchor, `const titulares = new Map();
      for (const sale of ventasVista) {
        if (!sale || !sale.id || !sale.clienteId) continue;
        const key = String(sale.id);
        const owners = titulares.get(key) || new Set();
        owners.add(String(sale.clienteId));
        titulares.set(key, owners);
      }
      const historialCruzado = vista.historial.some(m => {
        const owners = m.tipo === "cargo" && m.ventaId && titulares.get(String(m.ventaId));
        return owners && (owners.size !== 1 || !owners.has(String(clienteId)));
      });
      if (historialCruzado) vista.historialEnConflicto = true;
      const pendientes = vista.historial.filter`);

function project(source, owners, state = 'pagado') {
  const window = { AMG: { Cartera: { vistaCarteraSegunRol: () => ({
    puedeExportar: true, historial: [{ tipo: 'cargo', ventaId: 'sale', estado: state }],
    consumosPendientes: state === 'pagado' ? [] : [{ cargoKey: 'venta:sale' }],
  }) } } };
  const view = runInNewContext(source + '\n_vistaCarteraConVinculos', { window });
  return view('customer', {}, 'dueno', { ventas: owners.map(clienteId => ({ id: 'sale', clienteId })) });
}

test('settled cross-customer purchases remain in the ledger but block printing', async () => {
  assert.equal((await project(original, ['other'])).puedeExportar, true);
  const fixed = await project(candidate, ['other']);
  assert.equal(statement(fixed).status, 'pending');
  assert.equal(fixed.historial.length, 1);
  assert.equal((await project(candidate, ['customer', 'other'])).historialEnConflicto, true);
  assert.equal((await project(candidate, ['customer'])).historialEnConflicto, undefined);
});

test('the existing open-purchase selection guard continues to apply', async () => {
  const fixed = await project(candidate, ['other'], 'parcial');
  assert.equal(fixed.consumosPendientes.length, 0);
  assert.equal(fixed.consumosEnRevision, 1);
});
