'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const { statement } = require('./statement.cjs');

const product = process.env.PRODUCT_DIR || resolve(__dirname, '..', '..', '..', 'friendly-123');
const window = { AMG: {} };
runInNewContext(readFileSync(resolve(product, 'docs/cartera.js'), 'utf8'), { window });
const cartera = window.AMG.Cartera;
const client = 'synthetic-customer';
const sales = [{ id: 'synthetic-sale', clienteId: client, cantidad: 1, precioUnit: 35,
  fecha: '2026-12-01T16:00:00Z', info: { formaPago: 'fiado', fiadoAtomico: true } }];
const payment = amount => ({ id: 'synthetic-payment', tipo: 'cartera_abono', ts: 1796230800000,
  datos: { clienteId: client, monto: amount, motivo: 'Abono' } });

function view(amount, role = 'dueno') {
  return cartera.vistaCarteraSegunRol({
    ...cartera.calcularSaldo([payment(amount)], client, sales), integridad: { ok: true },
  }, role);
}

test('unapplied money lowers net debt without marking a purchase paid', () => {
  const projected = view(10);
  const result = statement(projected);
  assert.equal(result.status, 'ready');
  assert.equal(result.chargesOpen, 3500);
  assert.equal(result.unapplied, 1000);
  assert.equal(result.due, 2500);
  assert.equal(result.credit, 0);
  assert.equal(result.rows.length, 2);
  assert.equal(statement(view(36)).credit, 100);
});

test('employees cannot export and incomplete evidence never yields a final statement', () => {
  assert.deepEqual(statement(view(10, 'empleado')), { status: 'restricted' });
  assert.deepEqual(statement({ ...view(10), saldo: -24 }), { status: 'pending' });
  assert.deepEqual(statement({ ...view(10), saldoProvisional: true }), { status: 'pending' });
  assert.deepEqual(statement({ ...view(10), integridad: { ok: false } }), { status: 'pending' });
});

test('applying an abono changes the breakdown while preserving net debt and cash', () => {
  const allocation = { id: 'synthetic-allocation', tipo: 'cartera_aplicacion', ts: 1796230800001,
    datos: { clienteId: client, abonoId: 'synthetic-payment', cargoKey: 'venta:synthetic-sale',
      monto: 7, accion: 'aplicar' } };
  const projected = cartera.vistaCarteraSegunRol({
    ...cartera.calcularSaldo([payment(10), allocation], client, sales), integridad: { ok: true },
  }, 'dueno');
  const result = statement(projected);
  assert.equal(result.status, 'ready');
  assert.equal(result.chargesOpen, 2800);
  assert.equal(result.unapplied, 300);
  assert.equal(result.payments, 1000);
  assert.equal(result.due, 2500);
  assert.equal(result.rows.find(row => row.tipo === 'cargo').applied, 700);
  assert.equal(result.rows.find(row => row.tipo === 'abono').applied, 700);
});
