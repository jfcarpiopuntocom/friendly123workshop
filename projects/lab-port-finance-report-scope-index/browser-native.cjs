'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH ||
  path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');

const { chromium, webkit } = require('playwright');

const [baselineFile, candidateFile, appRepo, browserName] = process.argv.slice(2);
assert.ok(baselineFile && candidateFile && appRepo && (browserName === 'chromium' || browserName === 'webkit'));

const brmSrc = fs.readFileSync(path.join(appRepo, 'docs/core/business-read-model.js'), 'utf8');
const oldFrSrc = fs.readFileSync(baselineFile, 'utf8');
const newFrSrc = fs.readFileSync(candidateFile, 'utf8');

async function main() {
  const browser = await ({ chromium, webkit })[browserName].launch({ headless: true });
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', (err) => errors.push(String(err)));
    await page.setContent('<!doctype html><meta charset="utf-8">');
    await page.addScriptTag({ content: brmSrc });

    const out = await page.evaluate(({ oldFrSrc, newFrSrc }) => {
      const load = (src, rm) => {
        const prev = window.OCBusinessReadModel;
        window.OCBusinessReadModel = rm;
        const g = { OCBusinessReadModel: rm };
        new Function('globalThis', src)(g);
        window.OCBusinessReadModel = prev;
        return g.OCFinanceProjection;
      };
      const RM = window.OCBusinessReadModel;
      const n = 400, scopes = 40;
      const sales = Array.from({ length: n }, (_, i) => ({
        id: 's' + i, ubicacionId: 'r' + (i % scopes), eventoId: 'e' + (i % scopes),
        fecha: '2026-11-05', cantidad: 1, precioUnit: 35, costoUnit: 5, noCommission: true
      }));
      const expenses = Array.from({ length: n }, (_, i) => ({
        id: 'g' + i, ubicacionId: i % 20 === 0 ? 'todas' : 'r' + (i % scopes), fecha: '2026-11-05', monto: 2
      }));
      const adjustments = Array.from({ length: n }, (_, i) => ({
        id: 'a' + i, ventaId: 's' + i, fecha: '2026-11-10', montoComisionSocio: 0, montoNetoDueno: -1, tipo: 'devolucion'
      }));
      const input = { sales, expenses, adjustments, period: { from: '2026-11-01', to: '2026-11-30' } };

      let oldExp = 0, oldAdj = 0, newExp = 0, newAdj = 0;
      const oldFr = load(oldFrSrc, { ...RM, businessResult(x) { oldExp += (x.expenses || []).length; oldAdj += (x.adjustments || []).length; return RM.businessResult(x); } });
      const newFr = load(newFrSrc, { ...RM, businessResult(x) { newExp += (x.expenses || []).length; newAdj += (x.adjustments || []).length; return RM.businessResult(x); } });

      const t0 = performance.now(); const rOld = oldFr.build(input, false); const oldMs = +(performance.now() - t0).toFixed(2);
      const t1 = performance.now(); const rNew = newFr.build(input, false); const newMs = +(performance.now() - t1).toFixed(2);
      return { equal: JSON.stringify(rOld) === JSON.stringify(rNew), oldExp, newExp, oldAdj, newAdj, oldMs, newMs, rows: rNew.length };
    }, { oldFrSrc, newFrSrc });

    assert.equal(out.equal, true, 'browser finance-report parity mismatch');
    assert.ok(out.newExp < out.oldExp && out.newAdj < out.oldAdj);
    assert.deepEqual(errors, [], 'unexpected browser pageerrors');
    console.log(JSON.stringify({ browser: browserName, ...out }));
  } finally {
    await browser.close();
  }
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
