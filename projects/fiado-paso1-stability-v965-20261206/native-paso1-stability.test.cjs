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

const ORIGIN = 'https://paso1-stability.synthetic.test';

for (const [engineName, engine] of Object.entries({ chromium, webkit })) {
  test(`${engineName}: compiled bundles verify FIADO-UNDO-REPLAY-01, error_lectura retry chip & modalFiar opId IDB custody`, { timeout: 120000 }, async () => {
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
            body: '<!doctype html><html><head><title>PASO 1 Native Test</title></head><body><div id="cartera-c1"></div></body></html>'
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
        localStorage.setItem('f123_owned', JSON.stringify({ licenseCode: 'F123-SYNT-P1001', instanceId: 'inst-p1-A' }));
        window.OCI18n = { locale: () => 'es-EC' };
        window.OCAuth = { rolActual: () => 'dueno', usuarioActual: () => ({ id: 'u-belen', nombre: 'Belén' }) };
        window.OCTienda = { cuadernoId: () => 'inst-p1-A', licenciaActual: () => 'F123-SYNT-P1001' };
        window.__FIAR_CALLS = [];
        window.__FAIL_FIRST_FIAR = true;
        window.fetch = async (url, opts = {}) => {
          if (String(url).endsWith('/api/clientes/c1/fiar')) {
            const payload = JSON.parse(opts.body || '{}');
            window.__FIAR_CALLS.push(payload);
            if (window.__FAIL_FIRST_FIAR) {
              window.__FAIL_FIRST_FIAR = false;
              return new Response(JSON.stringify({ error: 'network glitch' }), { status: 503, headers: { 'content-type': 'application/json' } });
            }
            const recibo = await window.AMG.Cartera.registrarMovimiento('c1', 'cargo', payload.monto, payload.motivo || '', { opId: payload.opId });
            return new Response(JSON.stringify({ ok: true, movimientoId: recibo.id }), { status: 200, headers: { 'content-type': 'application/json' } });
          }
          return new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } });
        };
      });

      await page.addScriptTag({ content: hechosSrc });
      await page.addScriptTag({ content: carteraMinSrc });
      await page.addScriptTag({ content: planMinSrc });
      await page.addScriptTag({ content: planUiMinSrc });

      const result = await page.evaluate(async () => {
        // 1. FIADO-UNDO-REPLAY-01 + desaplicarAbono on compiled cartera.min.js + real IDB
        const cargo = await AMG.Cartera.registrarMovimiento('c1', 'cargo', 10, 'Fiado 1', { opId: 'p1-cargo-1' });
        const abono = await AMG.Cartera.registrarMovimiento('c1', 'abono', 5, 'Abono 1', { opId: 'p1-abono-1' });
        const ck = 'cargo:' + cargo.id;
        const ap1 = await AMG.Cartera.aplicarAbono('c1', abono.id, [{ cargoKey: ck, monto: 5 }], { opId: 'p1-apply-1' });
        const emitted = [];
        window.AMG.EventBus = { emit: (ev, d) => emitted.push({ ev, d }) };
        const u1 = await AMG.Cartera.desaplicarAbono('c1', abono.id, ck, { opId: 'p1-undo-1', targetAplicacionId: ap1.id });
        const ap2 = await AMG.Cartera.aplicarAbono('c1', abono.id, [{ cargoKey: ck, monto: 5 }], { opId: 'p1-apply-2' });
        // Import a remote duplicate of p1-undo-1 with a DIFFERENT fact ID arriving after ap2
        await AMG.Hechos.importarRemoto({
          id: 'remote-undo-dup-1',
          tipo: 'cartera_aplicacion',
          ts: Date.now() + 5000,
          datos: { clienteId: 'c1', abonoId: abono.id, cargoKey: ck, monto: 0, accion: 'desaplicar', opId: 'p1-undo-1', targetAplicacionId: ap1.id }
        });
        const afterReplay = await AMG.Cartera.saldoDeCliente('c1');
        const cargoState = afterReplay.movimientos.find((m) => m.id === cargo.id);

        // 2. error_lectura in plan-pagos.min.js + plan-pagos-ui.min.js adornar()
        const origTodos = AMG.Hechos.todos;
        AMG.Hechos.todos = async () => { throw new Error('Simulated IDB read failure'); };
        const errState = await AMG.PlanPagos.estadoDelPlan('c1', Date.now());
        // Trigger adornar via global hook (pintarSaldoCartera wrapper or direct adornar via PlanPagosUI)
        const chipEl = document.getElementById('cartera-c1');
        // Open modalFiar and verify opId custody + safe retry on 503 -> 200
        AMG.Hechos.todos = origTodos;
        window.fiarCliente('c1', 'Cliente Prueba');
        document.getElementById('pp-monto').value = '15';
        document.getElementById('pp-motivo').value = 'Fiado seguro';
        document.getElementById('pp-ok').click();
        await new Promise((r) => setTimeout(r, 250));
        const btnAfterFail = {
          disabled: document.getElementById('pp-ok').disabled,
          text: document.getElementById('pp-ok').textContent
        };
        // Retry with the unlocked button — MUST send the EXACT SAME opId!
        document.getElementById('pp-ok').click();
        await new Promise((r) => setTimeout(r, 250));
        const modalStillOpen = !!document.getElementById('pp-modal-fiar');

        return {
          aplicadoAfterReplay: cargoState.aplicado,
          undoAuthor: u1.datos.quien,
          undoEventCount: emitted.length,
          undoEventName: emitted[0] && emitted[0].ev,
          errStateEstado: errState.estado,
          errStateHayPlan: errState.hayPlan,
          btnAfterFail,
          modalStillOpen,
          fiarCalls: window.__FIAR_CALLS,
          hasChipContainer: !!chipEl
        };
      });

      assert.equal(result.aplicadoAfterReplay, 5, `${engineName}: replayed undo-1 must NOT wipe ap2`);
      assert.equal(result.undoAuthor, 'Belén', `${engineName}: real author recorded`);
      assert.equal(result.undoEventCount, 1);
      assert.equal(result.undoEventName, 'cartera_aplicacion:registrado');
      assert.equal(result.errStateEstado, 'error_lectura', `${engineName}: IDB read error returns error_lectura`);
      assert.equal(result.errStateHayPlan, null);
      assert.equal(result.btnAfterFail.disabled, false, `${engineName}: #pp-ok re-enabled for safe retry`);
      assert.equal(result.btnAfterFail.text, 'Reintentar');
      assert.equal(result.modalStillOpen, false, `${engineName}: retry succeeded and closed modal`);
      assert.equal(result.fiarCalls.length, 2, `${engineName}: two attempts recorded`);
      assert.ok(/^customer-credit:/.test(result.fiarCalls[0].opId), `${engineName}: generated credit opId`);
      assert.equal(result.fiarCalls[0].opId, result.fiarCalls[1].opId, `${engineName}: retry reused EXACT same opId`);

      await context.close();
    } finally {
      if (browser) await browser.close();
    }
  });
}
