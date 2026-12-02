'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const [repo, backup, browserName] = process.argv.slice(2);
const legacy = process.argv.includes('--legacy');
const exportPdf = process.argv.includes('--pdf');
const pdfAssets = exportPdf ? ['vendor/jspdf-4.2.1.umd.min.js', 'vendor/jspdf-autotable-5.0.9.min.js', 'pdf-report-layout.js'] : [];
const assets = new Set([...pdfAssets,
  'dashboard-finance.js', 'core/business-read-model.js', 'core/finance-report.js',
  'core/report-period.js', 'finance-report-worker.js'
]);
const document = '<!doctype html><div id="neg-nombre">Tienda de prueba</div><div id="finanzas-foto-contenido"></div>' +
  '<script>window.OCDashboardExports = { captureSession: () => () => true, prepare: async () => {} };</script>' +
  ['core/business-read-model.js', 'core/report-period.js', ...pdfAssets, 'dashboard-finance.js']
    .map(file => '<script src="./' + file + '"></script>').join('');
const metrics = new Map(), requests = new Map();
const server = http.createServer((req, res) => {
  const [, mode, file] = req.url.match(/^\/(old|new|old-count|new-count)\/([a-z0-9.\/-]*)$/) || [];
  if (file === 'measure') {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      const data = JSON.parse(Buffer.concat(chunks));
      metrics.set(mode, [...(metrics.get(mode) || []), data]);
      res.writeHead(204).end();
    });
    return;
  }
  if (file === '') return res.writeHead(200, {'content-type':'text/html; charset=utf-8'}).end(document);
  if (!assets.has(file)) return res.writeHead(404).end();
  if (file === 'finance-report-worker.js') requests.set(mode, (requests.get(mode) || 0) + 1);
  const from = mode.startsWith('old') && file === 'core/finance-report.js' ? backup : repo;
  let code = fs.readFileSync(path.join(from, 'docs', file), 'utf8');
  if (mode.endsWith('-count') && file === 'core/business-read-model.js') {
    code += '\nif (typeof document === "undefined") { self.inputRows = 0; const result = self.OCBusinessReadModel.businessResult; self.OCBusinessReadModel.businessResult = data => { inputRows += data.sales.length; return result(data); }; }';
  }
  if (mode.endsWith('-count') && file === 'finance-report-worker.js') {
    code += '\nconst handle = self.onmessage; self.onmessage = async e => { const post = self.postMessage.bind(self); let msg; self.postMessage = data => { msg = data; }; const start = performance.now(); handle(e); const ms = performance.now() - start; await fetch("./measure", {method:"POST", body:JSON.stringify({rows:inputRows, ms, events:e.data.events})}); post(msg); };';
  }
  return res.writeHead(200, {'content-type':'application/javascript; charset=utf-8', 'cache-control':'no-store'}).end(code);
});
const sale = (id, i, more = {}) => ({
  id, ubicacionId:'r'+i%40, ubicacionNombre:'Percha '+i%40, eventoId:'e'+i%40,
  eventoNombre:'Evento '+i%40, eventoFecha:'2026-11-14', fecha:i%3 ? '2026-11-14' : '2026-10-01',
  cantidad:1, precioUnit:35, costoUnit:10, noCommission:true, ...more
});
const rows = Array.from({length: 4000}, (_, i) => sale('s'+i, i));
const snapshot = {
  ventas: [...rows, sale('same', 1), sale('same', 2, {precioUnit:70})],
  gastos: [
    {id:'general', monto:12, fecha:'2026-11-14', ubicacionId:'todas'},
    {id:'direct', monto:3, fecha:'2026-11-14', ubicacionId:'r2', eventoId:'e2'}
  ],
  ajustesComision: [{id:'history', ventaId:'s0', fecha:'2026-11-14', montoComisionSocio:1, montoNetoDueno:-1}],
  cobertura: {ventas:true, gastos:true, ajustesComision:true, finanzasCoherentes:true}
};
if (legacy) snapshot.ventas.push({ id:'legacy', borrado:true, ubicacionId:{toString:null}, eventoId:{toString:null} });
async function main() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:'+server.address().port+'/';
  const browser = await ({chromium, webkit})[browserName].launch();
  try {
    const page = await browser.newPage({viewport:{width:1050,height:680}});
    const errors = [];
    const pdfText = new Map();
    page.on('pageerror', err => errors.push(String(err)));
    await page.route('**/*', route => route.request().url().startsWith(url) ? route.continue() : route.abort());
    async function calculate(mode) {
      await page.goto(url+mode+'/');
      await page.evaluate(value => {
        localStorage.setItem('f123_lang','es');
        window.OCFinanceReport.update(value, 'America/Guayaquil');
      },snapshot);
      await page.locator('#finance-month').fill('2026-11');
      const result = [];
      for (const group of ['shelves','events']) {
        await page.locator('#finance-group').selectOption(group);
        const started = Date.now();
        await page.getByRole('button',{name:'Calcular reporte'}).click();
        const count = result.length + 1;
        await page.waitForFunction(n => window.__finished === n || (window.__finished||0) === n-1 &&
          (document.querySelector('#finance-output tbody tr:nth-child(2) td')?.textContent || '').startsWith(n===1?'Percha':'Evento') &&
          (window.__finished = n), count);
        assert.match(await page.locator('#finance-status').textContent(), /Calculado con la última información/);
        const cells = await page.locator('#finance-output tbody tr').allTextContents();
        assert.equal(cells.length, 41);
        assert.ok(cells[0].startsWith('Negocio completo'));
        assert.ok(cells[0].includes('—'), 'conflicting sale should leave unresolved amounts');
        result.push({visible: await page.locator('#finance-output').innerText(), elapsed:Date.now()-started});
        if (exportPdf && !mode.endsWith('-count')) {
          const [download] = await Promise.all([page.waitForEvent('download', {timeout:8000}), page.getByRole('button',{name:'Descargar PDF'}).click()]);
          assert.equal(download.suggestedFilename(), 'house-result-2026-11-01-2026-11-30.pdf');
          const file = await download.path();
          assert.equal(fs.readFileSync(file).subarray(0, 5).toString(), '%PDF-');
          const pdf = fs.readFileSync(file).toString('latin1');
          // jsPDF generates a timestamp and random document ID per export.
          assert.match(pdf, /\/CreationDate \(D:[^)]+\)/);
          assert.match(pdf, /\/ID \[\s*<[0-9A-F]+>\s*<[0-9A-F]+>\s*\]/i);
          const body = pdf.replace(/(\/CreationDate \(D:)([^)]+)/, (_, prefix, date) => prefix + '0'.repeat(date.length))
            .replace(/(\/ID \[\s*<)([0-9A-F]+)(>\s*<)([0-9A-F]+)(>\s*\])/i,
              (_, start, first, middle, second, end) => start + '0'.repeat(first.length) + middle + '0'.repeat(second.length) + end);
          assert.match(body, /DETALLE POR .REA/);
          assert.match(body, group === 'shelves' ? /Percha 0/ : /Evento 0/);
          pdfText.set(mode, [...(pdfText.get(mode) || []), body]);
        }
      }
      assert.equal(requests.get(mode), exportPdf && !mode.endsWith('-count') ? 4 : 2, 'one Worker request per calculate or export click');
      return result;
    }
    const before = await calculate('old'), after = await calculate('new');
    assert.deepEqual(after.map(x=>x.visible),before.map(x=>x.visible));
    if (exportPdf) assert.deepEqual(pdfText.get('new'), pdfText.get('old'));
    const oldCount = await calculate('old-count'), newCount = await calculate('new-count');
    assert.deepEqual(oldCount.map(x=>x.visible),before.map(x=>x.visible));
    assert.deepEqual(newCount.map(x=>x.visible),after.map(x=>x.visible));
    const a = metrics.get('old-count'), b = metrics.get('new-count');
    for (let i=0;i<2;i++) {
      assert.equal(a[i].rows, legacy ? 164123 : 164082);
      assert.equal(b[i].rows, legacy ? 164123 : 8006);
      assert.equal(a[i].events, Boolean(i)); assert.equal(b[i].events, Boolean(i));
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({browserName, legacy, visibleRows:41, baseline:a, candidate:b, elapsedBefore:before.map(x=>x.elapsed), elapsedAfter:after.map(x=>x.elapsed)}));
  } finally { await browser.close(); }
}
main().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>server.close());
