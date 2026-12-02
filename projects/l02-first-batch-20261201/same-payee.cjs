'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const product = path.resolve(process.argv[2]);
const { browser } = require(path.join(product, 'test/helpers/browser.cjs'));
const ledger = require(path.join(product, 'docs/core/payout-ledger.js'));
const entries = new Map();
const storage = {
  get length() { return entries.size; },
  key: i => [...entries.keys()][i],
  getItem: key => entries.get(key) ?? null,
  setItem: (key, value) => entries.set(key, String(value)),
  removeItem: key => entries.delete(key)
};
function open() { const app = browser(storage); app.OCAuth = { rolActual: () => 'dueno' }; return app; }
async function balance(app, scope) {
  const state = await app.request('/api/respaldo/exportar');
  const rows = ledger.buildObligations({ ...scope, payouts: state.payouts });
  const summary = (await app.request('/api/liquidaciones')).find(row => row.ubicacionId === scope.locationId);
  return {
    paid: rows.reduce((sum, row) => sum + row.paidCents, 0),
    due: rows.reduce((sum, row) => sum + row.dueCents, 0),
    dashboardDue: Math.round(summary.stillDue * 100)
  };
}
(async () => {
  let app = open();
  const a = await app.request('/api/promotoras', 'POST', { nombre: 'Synthetic payee', comisionBase: 20 });
  const rack = await app.request('/api/ubicaciones', 'POST', { nombre: 'Synthetic rack', tipo: 'socio' });
  await app.request('/api/ubicaciones/' + rack.id, 'PUT', { promotoraId: a.id });
  const p = await app.request('/api/productos', 'POST', {
    nombre: 'Synthetic', sku: 'PAYEE-GATE', barcode: 'PAYEE-GATE', precio: 100, costo: 20, stockInicial: 2, ubicacionId: rack.id
  });
  await app.request('/api/productos/' + p.id + '/venta', 'POST', {
    cantidad: 1, modoComision: 'associate', promotoraId: a.id, asistenteId: a.id, asistentePct: 50
  });
  const state = await app.request('/api/respaldo/exportar');
  const sale = state.ventas.find(row => row.productoId === p.id);
  assert.deepEqual(sale.split.reparto.map(r => [r.rol, r.promotoraId, r.monto]), [
    ['vendedor', a.id, 10], ['asistente', a.id, 10]
  ]);
  const scope = { sales: [sale], locations: [rack], month: sale.fecha.slice(0, 7), locationId: rack.id };
  const original = { paid: 0, due: 2000, dashboardDue: 2000 };
  assert.deepEqual(await balance(app, scope), original);
  const request = { ubicacionId: rack.id, payeeId: a.id, amountCents: 1000, medioPago: 'efectivo', opId: 'payout-synthetic' };
  const payment = await app.request('/api/payouts', 'POST', request);
  const paid = await balance(app, scope);
  assert.equal(payment.payout.amountCents, 1000);
  app = open();
  const reopened = await balance(app, scope);
  await app.request('/api/payouts/' + payment.payout.id + '/reverse', 'POST', { reason: 'Synthetic correction' });
  const reversed = await balance(app, scope);
  console.log(JSON.stringify({ paid, reopened, reversed }));
  assert.deepEqual(reopened, paid, 'the same stored receipt must survive reopening');
  assert.deepEqual(reversed, original, 'reversal must restore the original outstanding commission');
  assert.deepEqual(paid, { paid: 1000, due: 1000, dashboardDue: 1000 }, 'one receipt must be credited once per beneficiary');
})().catch(error => { console.error(error); process.exitCode = 1; });
