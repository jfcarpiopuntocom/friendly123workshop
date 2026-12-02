'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const [product, engine = 'chromium', mode] = process.argv.slice(2);
const assets = [
  'core/business-read-model.js', 'core/report-period.js', 'dashboard-finance.js',
  'vendor/jspdf-4.2.1.umd.min.js', 'vendor/jspdf-autotable-5.0.9.min.js', 'pdf-report-layout.js'
];
const worker = 'finance-report-worker.js';
const fixture = '<div id="neg-nombre">Synthetic shop</div><div id="finanzas-foto-contenido"></div>' +
  assets.map(name => '<script src="/' + name + '"></script>').join('');
let releaseA, startedA;
const started = new Promise(resolve => { startedA = resolve; });
const server = http.createServer((req, res) => {
  const file = new URL(req.url, 'http://localhost').pathname.slice(1);
  if (!file) { res.writeHead(200, { 'content-type': 'text/html' }).end(fixture); return; }
  if (file === 'hold-a') { releaseA = () => { if (!res.writableEnded) res.writeHead(204).end(); }; startedA(); return; }
  if (!assets.includes(file) && file !== worker && file !== 'core/finance-report.js') { res.writeHead(404).end(); return; }
  let script = fs.readFileSync(path.join(product, 'docs', file), 'utf8');
  if (file === worker) script += "\nconst actual = self.onmessage; self.onmessage = async function(event) { if (event.data.input.sales[0].id === 'A') await fetch('/hold-a'); actual(event); };";
  if (file === 'dashboard-finance.js' && mode === '--mutant') {
    const guard = 'if (revision !== sourceRevision) throw';
    assert.equal(script.split(guard).length, 2);
    script = script.replace(guard, 'if (false) throw');
  }
  res.writeHead(200, { 'content-type': 'text/javascript' }).end(script);
});
const snap = id => ({
  ventas: [{ id, fecha: '2026-11-15', cantidad: 1, precioUnit: id === 'A' ? 19 : 80,
    costoUnit: 3, noCommission: true, ubicacionId: id, ubicacionNombre: 'Shelf-' + id }],
  gastos: [], ajustesComision: [],
  cobertura: { ventas: true, gastos: true, ajustesComision: true, finanzasCoherentes: true }
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await ({ chromium, webkit })[engine].launch();
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    page.setDefaultTimeout(6000);
    await page.goto('http://127.0.0.1:' + server.address().port, { waitUntil: 'domcontentloaded' });
    await page.evaluate(data => {
      localStorage.setItem('f123_lang', 'en');
      window.OCDashboardExports = { captureSession: () => () => true, prepare: async () => {} };
      OCFinanceReport.update(data, 'America/Guayaquil');
    }, snap('A'));
    await page.locator('#finance-month').fill('2026-11');
    await page.getByRole('button', { name: 'Calculate report' }).click();
    await Promise.race([started, new Promise((_, reject) => setTimeout(() => reject(Error('Worker did not request gate A')), 4000).unref())]);
    await page.evaluate(data => OCFinanceReport.update(data), snap('B'));
    await page.getByRole('button', { name: 'Calculate report' }).click();
    assert.match(await page.locator('#finance-status').textContent(), /being calculated/);
    releaseA();
    await page.waitForFunction(() => {
      const status = document.getElementById('finance-status').textContent;
      return status.includes('New data arrived') || status.includes('Calculated from');
    });
    assert.ok(!(await page.locator('#finance-output').textContent()).includes('Shelf-A'), 'old A must not paint after snapshot B');
    assert.match(await page.locator('#finance-status').textContent(), /New data arrived/);
    await page.getByRole('button', { name: 'Calculate report' }).click();
    await page.locator('#finance-output td', { hasText: /^Shelf-B$/ }).waitFor();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const pdf = fs.readFileSync(await (await download).path()).toString('latin1');
    assert.ok(pdf.startsWith('%PDF-'));
    assert.ok(pdf.includes('Shelf-B') && pdf.includes('$80.00'));
    assert.ok(!pdf.includes('Shelf-A') && !pdf.includes('$19.00'));
    console.log(engine + ': A discarded, B visible and exported as PDF.');
  } finally {
    if (releaseA) releaseA();
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => { server.closeAllConnections(); server.close(); });
