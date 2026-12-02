'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH ||
  path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');

const { chromium, webkit } = require('playwright');

const [baselineFile, candidateFile, appRepo, browserName] = process.argv.slice(2);
assert.ok(baselineFile && candidateFile && appRepo && (browserName === 'chromium' || browserName === 'webkit'));

const estadoAbSrc = fs.readFileSync(path.join(appRepo, 'docs/estado-ab.js'), 'utf8');
const estadoIdbSrc = fs.readFileSync(path.join(appRepo, 'docs/estado-idb.js'), 'utf8');
const brmSrc = fs.readFileSync(path.join(appRepo, 'docs/core/business-read-model.js'), 'utf8');
const ledgerSrc = fs.readFileSync(path.join(appRepo, 'docs/core/ledger.js'), 'utf8');
const payoutSrc = fs.readFileSync(path.join(appRepo, 'docs/core/payout-ledger.js'), 'utf8');
const baseSrc = fs.readFileSync(baselineFile, 'utf8');
const candSrc = fs.readFileSync(candidateFile, 'utf8');

async function runMode(browser, backendSrc) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err)));
  await page.route('https://sandbox.local/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>v961</title>' })
  );
  await page.goto('https://sandbox.local/app/');
  await page.addScriptTag({ content: `
    window.__nowMs = Date.parse('2026-11-30T17:00:00Z') - 90 * 86400000;
    const OrigDate = Date;
    window.Date = class extends OrigDate {
      constructor(...a) { super(...(a.length ? a : [window.__nowMs])); }
      static now() { return window.__nowMs; }
    };
    window.OCAuth = { rolActual: () => 'dueno', puedeGestionar: () => true };
    window.OCSecure = { estadoSecreto: () => 'ok', coincidePin: async () => false, leerPinsVisibles: () => null };
    localStorage.clear();
  ` });
  await page.addScriptTag({ content: estadoAbSrc });
  await page.addScriptTag({ content: estadoIdbSrc });
  await page.addScriptTag({ content: payoutSrc });
  await page.addScriptTag({ content: brmSrc });
  await page.addScriptTag({ content: backendSrc });

  const out = await page.evaluate(async () => {
    const req = async (url, method = 'GET', body) => {
      const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      return r.json();
    };
    const created = await req('/api/productos', 'POST', {
      nombre: 'Dormant Browser Item', barcode: 'BR-DORM-1', precio: 10, costo: 7,
      stockInicial: 20, umbralRojo: 1, umbralAmarillo: 2
    });
    const inv = async () => (await req('/api/productos')).find((p) => p.id === created.id);
    window.__nowMs = Date.parse('2026-11-30T17:00:00Z');
    const before = (await inv()).estado;
    const sale = await req('/api/productos/' + created.id + '/venta', 'POST', { cantidad: 1, info: { formaPago: 'efectivo' } });
    const sold = (await inv()).estado;
    await req('/api/ventas/' + sale.ventaId + '/anular', 'POST', {});
    const afterVoid = await inv();
    return { before, sold, afterVoidEstado: afterVoid.estado, stock: afterVoid.stockActual };
  });
  await ctx.close();
  assert.deepEqual(errors, [], 'unexpected browser pageerrors');
  return out;
}

async function main() {
  const browser = await ({ chromium, webkit })[browserName].launch({ headless: true });
  try {
    const oldRes = await runMode(browser, baseSrc);
    const newRes = await runMode(browser, candSrc);
    assert.equal(oldRes.before, 'negro');
    assert.equal(oldRes.sold, 'verde');
    assert.equal(oldRes.afterVoidEstado, 'verde', 'baseline RED in ' + browserName);
    assert.equal(newRes.before, 'negro');
    assert.equal(newRes.sold, 'verde');
    assert.equal(newRes.afterVoidEstado, 'negro', 'candidate GREEN in ' + browserName);
    assert.equal(newRes.stock, 20);
    console.log(JSON.stringify({ browser: browserName, oldRes, newRes }));
  } finally {
    await browser.close();
  }
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
