'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const productDir = path.resolve(process.env.PRODUCT_DIR);
const { chromium, webkit } = createRequire(path.join(productDir, 'package.json'))('playwright');

const readDoc = (rel) => fs.readFileSync(path.join(productDir, 'docs', rel), 'utf8');
const hechosSrc = readDoc('hechos.js');
const carteraMinSrc = readDoc('cartera.min.js');
const planMinSrc = readDoc('plan-pagos.min.js');
const planUiMinSrc = readDoc('plan-pagos-ui.min.js');
const pagoIdbSrc = readDoc('pago-intento-idb.mjs');

const ORIGIN = 'https://paso2-speed.synthetic.test';

for (const [engineName, engine] of Object.entries({ chromium, webkit })) {
  test(`${engineName}: compiled bundles meet PASO 2 speed index budget (200 clients / 5,000 facts / 3,000 sales) & single SHA-256 _pagoIDB memoization`, { timeout: 120000 }, async () => {
    let browser;
    try {
      browser = await engine.launch();
      const context = await browser.newContext();
      const page = await context.newPage();

      await page.route('**/*', (route) => {
        const u = route.request().url();
        if (u === ORIGIN + '/' || u === ORIGIN) {
          return route.fulfill({
            status: 200,
            contentType: 'text/html',
            body: '<!doctype html><html><head><title>PASO 2 Speed Benchmark</title></head><body></body></html>'
          });
        }
        if (u === ORIGIN + '/pago-intento-idb.mjs') {
          return route.fulfill({ status: 200, contentType: 'application/javascript', body: pagoIdbSrc });
        }
        return route.abort();
      });

      await page.goto(ORIGIN);
      await page.evaluate(() => {
        localStorage.setItem('f123_hechos_migrado_v1', '1');
        localStorage.setItem('f123_owned', JSON.stringify({ licenseCode: 'F123-SYNT-P2001', instanceId: 'inst-p2-A' }));
        window.OCI18n = { locale: () => 'es-EC' };
        window.OCAuth = { rolActual: () => 'dueno', usuarioActual: () => ({ id: 'u-belen', nombre: 'Belén' }) };
        window.OCTienda = { cuadernoId: () => 'inst-p2-A', licenciaActual: () => 'F123-SYNT-P2001' };
        window.__DIGEST_CALLS = 0;
        const origDigest = crypto.subtle.digest.bind(crypto.subtle);
        crypto.subtle.digest = function (...args) {
          window.__DIGEST_CALLS++;
          return origDigest(...args);
        };
      });

      await page.addScriptTag({ content: hechosSrc });
      await page.addScriptTag({ content: carteraMinSrc });
      await page.addScriptTag({ content: planMinSrc });
      await page.addScriptTag({ content: planUiMinSrc });

      const metrics = await page.evaluate(async () => {
        // Build 200 clients / 5,000 facts / 3,000 sales in browser
        const clients = 200, facts = 5000, sales = 3000;
        const clientIds = Array.from({ length: clients }, (_, i) => 'cli-' + String(i + 1).padStart(3, '0'));
        const t0 = Date.UTC(2026, 9, 1, 12, 0, 0);
        const ventas = [];
        for (let i = 0; i < sales; i++) {
          const cid = clientIds[i % clients];
          const isFiado = i % 3 === 0;
          ventas.push({
            id: 'v-' + (i + 1),
            clienteId: cid,
            precioUnit: 10 + (i % 7) * 2.5,
            cantidad: 1 + (i % 2),
            fecha: new Date(t0 + i * 3600000).toISOString(),
            anulada: i % 40 === 0,
            devuelta: false,
            info: { formaPago: isFiado ? 'fiado' : 'efectivo', fiadoAtomico: isFiado && i % 9 === 0 }
          });
        }
        const todos = [];
        let seq = 0;
        for (let i = 0; i < clients; i++) {
          todos.push({
            id: 'f-' + String(++seq).padStart(5, '0'),
            tipo: 'plan_pago_creado',
            ts: t0 + seq * 1000,
            datos: { clienteId: clientIds[i], montoTotal: 60, numCuotas: 3, montoCuota: 20, primerVencimiento: new Date(t0 + 10 * 86400000).toISOString(), frecuencia: 'mensual', avisarDesdeDias: 0 }
          });
        }
        while (todos.length < facts) {
          const cid = clientIds[seq % clients];
          const isCargo = seq % 2 === 0;
          todos.push({
            id: 'f-' + String(++seq).padStart(5, '0'),
            tipo: isCargo ? 'cartera_cargo' : 'cartera_abono',
            ts: t0 + seq * 1000,
            datos: { clienteId: cid, monto: isCargo ? 25 : 10, motivo: isCargo ? 'Fiado' : 'Abono', opId: (isCargo ? 'c-' : 'p-') + seq }
          });
        }

        const origHechos = AMG.Hechos;
        AMG.ventasActuales = () => ventas;
        AMG.Hechos = Object.assign({}, origHechos, {
          todos: async () => todos,
          verificarCadenas: async () => ({ ok: true, rotos: 0, cadena: todos.length })
        });

        const now = t0 + 45 * 86400000;
        const times = [];
        let firstStats = null;
        let plansCount = 0;
        for (let run = 0; run < 3; run++) {
          const tStart = performance.now();
          const res = await AMG.PlanPagos.estadosDePlanes(clientIds, now);
          times.push(performance.now() - tStart);
          plansCount = res.length;
          if (run === 0) firstStats = Object.assign({}, AMG.Cartera._snapshotStats);
        }

        // Verify _pagoIDB memoization: open modalFiar 3 times -> crypto.subtle.digest called ONCE for the whole session!
        window.fetch = async () => new Response(JSON.stringify({ ok: true, movimientoId: 'm-1' }), { status: 200, headers: { 'content-type': 'application/json' } });
        const digestsBefore = window.__DIGEST_CALLS;
        for (let k = 0; k < 3; k++) {
          window.fiarCliente('cli-001', 'Cliente 1');
          document.getElementById('pp-monto').value = String(10 + k);
          document.getElementById('pp-ok').click();
          await new Promise((r) => setTimeout(r, 80));
        }
        const digestsDelta = window.__DIGEST_CALLS - digestsBefore;

        AMG.Hechos = origHechos;
        return { times, firstStats, plansCount, digestsDelta };
      });

      const minMs = Math.min(...metrics.times);
      const maxMs = Math.max(...metrics.times);
      console.log(`[${engineName}] PASO 2 compiled benchmark (200/5000/3000): runs=${metrics.times.map((x) => x.toFixed(1) + 'ms').join(', ')} | stats=${JSON.stringify(metrics.firstStats)} | SHA-256 digests=${metrics.digestsDelta}`);

      assert.equal(metrics.plansCount, 200);
      assert.equal(metrics.firstStats.sorts, 1, `${engineName}: exact 1 sort across 200 clients`);
      assert.equal(metrics.firstStats.dagBuilds, 1, `${engineName}: exact 1 DAG build across 200 clients`);
      assert.equal(metrics.firstStats.hits, 199, `${engineName}: 199 WeakMap snapshot hits across 200 clients`);
      assert.ok(minMs < 250, `${engineName}: expected <250ms on 200/5000/3000, got min=${minMs.toFixed(1)}ms max=${maxMs.toFixed(1)}ms`);
      assert.equal(metrics.digestsDelta, 1, `${engineName}: _pagoIDB memoized to exact 1 SHA-256 across 3 credit submissions`);

      await context.close();
    } finally {
      if (browser) await browser.close();
    }
  });
}
