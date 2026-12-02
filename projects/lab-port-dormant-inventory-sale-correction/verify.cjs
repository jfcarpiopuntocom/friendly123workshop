'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const [baselineFile, candidateFile, appRepo] = process.argv.slice(2);
assert.ok(baselineFile && candidateFile && appRepo, 'Usage: node verify.cjs <baseline-mock-backend.js> <candidate-mock-backend.js> <appRepo>');

const { browser } = require(path.join(appRepo, 'test/helpers/browser.cjs'));

function loadBackendAt(backendFile, time) {
  const w = browser({ backendFile });
  w.OCAuth = { rolActual: () => 'dueno' };
  w.fixtureTime = time;
  vm.runInContext(`const FixtureDate = Date;
    Date = class extends FixtureDate {
      constructor(...args) { super(...(args.length ? args : [fixtureTime])); }
      static now() { return fixtureTime; }
    };`, w);
  return w;
}

// Check if browser helper accepts backendFile; if not, load manually with vm
const helperSrc = fs.readFileSync(path.join(appRepo, 'test/helpers/browser.cjs'), 'utf8');
const supportsOpt = helperSrc.includes('backendFile');

function makeSandboxAt(backendFile, time) {
  if (supportsOpt) return loadBackendAt(backendFile, time);
  const w = browser();
  // Re-evaluate backendFile in a clean clone using browser.cjs logic
  const patchedHelper = helperSrc.replace(
    "path.join(__dirname, '../../docs/mock-backend.js')",
    JSON.stringify(path.resolve(backendFile))
  );
  assert.notEqual(patchedHelper, helperSrc, 'helper mock-backend path replacement failed');
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__dirname', '__filename', patchedHelper);
  const helpersDir = path.join(appRepo, 'test/helpers');
  fn((id) => require(id.startsWith('.') ? path.resolve(helpersDir, id) : id), mod, mod.exports, helpersDir, path.join(helpersDir, 'browser.cjs'));
  const w2 = mod.exports.browser();
  w2.OCAuth = { rolActual: () => 'dueno' };
  w2.fixtureTime = time;
  vm.runInContext(`const FixtureDate = Date;
    Date = class extends FixtureDate {
      constructor(...args) { super(...(args.length ? args : [fixtureTime])); }
      static now() { return fixtureTime; }
    };`, w2);
  return w2;
}

async function runScenario(backendFile) {
  const now = Date.parse('2026-11-30T17:00:00Z');
  const w = makeSandboxAt(backendFile, now - 90 * 86400000);
  const { id } = await w.request('/api/productos', 'POST', {
    nombre: 'Synthetic stock recency', barcode: 'LAB-STOCK-RECENCY', precio: 10, costo: 7,
    stockInicial: 20, umbralRojo: 1, umbralAmarillo: 2
  });
  const inv = async () => (await w.request('/api/productos')).find((r) => r.id === id);
  w.fixtureTime = now;
  const beforeSale = (await inv()).estado;
  const sale = await w.request('/api/productos/' + id + '/venta', 'POST', { cantidad: 1, info: { formaPago: 'efectivo' } });
  const afterSale = (await inv()).estado;
  const lenBefore = w.catalog().ventas.length;
  await w.request('/api/ventas/' + sale.ventaId + '/anular', 'POST', {});
  const lenAfter = w.catalog().ventas.length;
  const afterVoid = await inv();
  return { beforeSale, afterSale, lenBefore, lenAfter, afterVoidEstado: afterVoid.estado, afterVoidStock: afterVoid.stockActual };
}

async function runSyncScenario(backendFile) {
  const now = Date.parse('2026-11-30T17:00:00Z');
  const w = makeSandboxAt(backendFile, now - 90 * 86400000);
  const { id } = await w.request('/api/productos', 'POST', {
    nombre: 'Sync recency item', barcode: 'LAB-SYNC-RECENCY', precio: 10, costo: 7,
    stockInicial: 20, umbralRojo: 1, umbralAmarillo: 2
  });
  const inv = async () => (await w.request('/api/productos')).find((r) => r.id === id);
  w.fixtureTime = now;
  const sale = await w.request('/api/productos/' + id + '/venta', 'POST', { cantidad: 1, info: { formaPago: 'efectivo' } });
  assert.equal((await inv()).estado, 'verde');
  const replica = makeSandboxAt(backendFile, now);
  await replica.receive(w);
  await replica.request('/api/ventas/' + sale.ventaId + '/anular', 'POST', {});
  await w.receive(replica);
  const after = await inv();
  return { estado: after.estado, stockActual: after.stockActual };
}

test('RED->GREEN: annulling a sale at the same history length restores dormant (negro) status', async () => {
  const oldR = await runScenario(baselineFile);
  const newR = await runScenario(candidateFile);
  assert.equal(oldR.beforeSale, 'negro');
  assert.equal(oldR.afterSale, 'verde');
  assert.equal(oldR.lenBefore, oldR.lenAfter);
  assert.equal(oldR.afterVoidEstado, 'verde', 'baseline RED: stale cacheUltimaVenta keeps item verde after void');

  assert.equal(newR.beforeSale, 'negro');
  assert.equal(newR.afterSale, 'verde');
  assert.equal(newR.lenBefore, newR.lenAfter);
  assert.equal(newR.afterVoidEstado, 'negro', 'candidate GREEN: annulled sale excluded from recency');
  assert.equal(newR.afterVoidStock, 20);
});

test('RED->GREEN: receiving an annulment via sync recalculates dormant inventory cleanly', async () => {
  const oldS = await runSyncScenario(baselineFile);
  const newS = await runSyncScenario(candidateFile);
  assert.equal(oldS.estado, 'verde', 'baseline RED: sync annulment leaves stale verde');
  assert.equal(newS.estado, 'negro', 'candidate GREEN: sync annulment restores negro');
  assert.equal(newS.stockActual, 20);
});
