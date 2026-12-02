'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const [repoDir, candidateBrmFile, browserName] = process.argv.slice(2);
assert.ok(repoDir && candidateBrmFile && (browserName === 'chromium' || browserName === 'webkit'),
  'Usage: node browser-native.cjs <friendly-123-dir> <candidate-business-read-model.js> <chromium|webkit>');

const assets = new Set([
  'dashboard-finance.js', 'core/business-read-model.js', 'core/finance-report.js',
  'core/report-period.js', 'finance-report-worker.js'
]);
const docHtml = '<!doctype html><div id="neg-nombre">Tienda prueba</div><div id="finanzas-foto-contenido"></div>' +
  '<script>window.OCDashboardExports = { captureSession: () => () => true, prepare: async () => {} };</script>' +
  ['core/business-read-model.js', 'core/report-period.js', 'dashboard-finance.js']
    .map(f => '<script src="./' + f + '"></script>').join('');

const server = http.createServer((req, res) => {
  const [, mode, file] = req.url.match(/^\/(old|new)\/([a-z0-9.\/-]*)$/) || [];
  if (!mode) return res.writeHead(404).end();
  if (file === '') return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(docHtml);
  if (!assets.has(file)) return res.writeHead(404).end();
  const fullPath = mode === 'new' && file === 'core/business-read-model.js'
    ? candidateBrmFile
    : path.join(repoDir, 'docs', file);
  return res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' })
    .end(fs.readFileSync(fullPath, 'utf8'));
});

const overflowSnapshot = {
  ventas: [
    { id: 'a', fecha: '2026-11-01', cantidad: 1, precioUnit: 90071992547409.9, costoUnit: 0, noCommission: true, ubicacionId: 'r', ubicacionNombre: 'Percha R' },
    { id: 'b', fecha: '2026-10-01', cantidad: 1, precioUnit: 0, costoUnit: 1, noCommission: true, devuelta: true, fechaDevolucion: '2026-11-02', ubicacionId: 'r', ubicacionNombre: 'Percha R' }
  ],
  gastos: [{ id: 'g', fecha: '2026-11-01', monto: 1, ubicacionId: 'r' }],
  ajustesComision: [],
  cobertura: { ventas: true, gastos: true, ajustesComision: true, finanzasCoherentes: true }
};

const ordinarySnapshot = {
  ventas: [
    { id: 's1', fecha: '2026-11-05', cantidad: 2, precioUnit: 25, costoUnit: 10, noCommission: true, ubicacionId: 'r1', ubicacionNombre: 'Percha 1' },
    { id: 's2', fecha: '2026-11-06', cantidad: 1, precioUnit: 40, costoUnit: 15, noCommission: true, ubicacionId: 'r2', ubicacionNombre: 'Percha 2' }
  ],
  gastos: [
    { id: 'g1', fecha: '2026-11-05', monto: 5, ubicacionId: 'r1' },
    { id: 'g2', fecha: '2026-11-06', monto: 8, ubicacionId: 'todas' }
  ],
  ajustesComision: [],
  cobertura: { ventas: true, gastos: true, ajustesComision: true, finanzasCoherentes: true }
};

async function runMode(page, url, mode, snap) {
  await page.goto(url + '/' + mode + '/');
  await page.evaluate(val => {
    localStorage.setItem('f123_lang', 'es');
    window.OCFinanceReport.update(val, 'America/Guayaquil');
  }, snap);
  await page.locator('#finance-month').fill('2026-11');
  await page.locator('#finance-group').selectOption('shelves');
  await page.getByRole('button', { name: 'Calcular reporte' }).click();
  await page.waitForFunction(() => /Calculado con la última información/.test(document.querySelector('#finance-status')?.textContent || ''), null, { timeout: 10000 });
  return page.locator('#finance-output').innerText();
}

async function main() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  const browser = await ({ chromium, webkit })[browserName].launch({ headless: true });
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', err => errors.push(String(err)));
    await page.route('**/*', route => route.request().url().startsWith(url) ? route.continue() : route.abort());

    const oldOrd = await runMode(page, url, 'old', ordinarySnapshot);
    const newOrd = await runMode(page, url, 'new', ordinarySnapshot);
    assert.equal(newOrd, oldOrd, 'ordinary table must match identically');

    const oldOvf = await runMode(page, url, 'old', overflowSnapshot);
    const newOvf = await runMode(page, url, 'new', overflowSnapshot);
    const countDash = s => (s.match(/—/g) || []).length;
    assert.equal(countDash(oldOvf), 6, 'expected 4 table — cells + 2 chrome — on baseline');
    assert.equal(countDash(newOvf), 2, 'expected 0 table — cells + 2 chrome — on candidate');
    assert.ok(/90[.,]071[.,]992[.,]547[.,]409[.,]90/.test(newOvf), 'candidate must render exact M contribution in table: ' + newOvf);
    assert.deepEqual(errors, [], 'unexpected browser pageerrors');

    console.log(JSON.stringify({ browser: browserName, ordinaryParity: true, oldDash: countDash(oldOvf), newDash: countDash(newOvf) }));
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(err => { console.error(err); process.exitCode = 1; });
