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

async function openAppPage(context, instanceId) {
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
  await page.evaluate((inst) => {
    localStorage.setItem('f123_hechos_migrado_v1', '1');
    localStorage.setItem('f123_owned', JSON.stringify({ licenseCode: 'F123-SYNT-P1001', instanceId: inst }));
    window.OCI18n = { locale: () => 'es-EC' };
    window.OCAuth = { rolActual: () => 'dueno', usuarioActual: () => ({ id: 'u-belen', nombre: 'Belén' }) };
    window.OCTienda = { cuadernoId: () => inst, licenciaActual: () => 'F123-SYNT-P1001' };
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
  }, instanceId);

  await page.addScriptTag({ content: hechosSrc });
  await page.addScriptTag({ content: carteraMinSrc });
  await page.addScriptTag({ content: planMinSrc });
  await page.addScriptTag({ content: planUiMinSrc });
  return page;
}

for (const [engineName, engine] of Object.entries({ chromium, webkit })) {
  test(`${engineName}: compiled bundles verify FIADO-UNDO-REPLAY-01, error_lectura & modalFiar opId IDB custody`, { timeout: 120000 }, async () => {
    let browser;
    try {
      browser = await engine.launch();
      const ctxA = await browser.newContext();
      const ctxB = await browser.newContext();
      const pageA = await openAppPage(ctxA, 'inst-p1-A');
      const pageB = await openAppPage(ctxB, 'inst-p1-B');

      // 1. Device A: cargo $10, abono $5, apply $5 (ap1), desaplicar (u1, opId p1-undo-1), re-apply $5 (ap2)
      const setupA = await pageA.evaluate(async () => {
        const tick = () => new Promise((r) => setTimeout(r, 15));
        const cargo = await AMG.Cartera.registrarMovimiento('c1', 'cargo', 10, 'Fiado 1', { opId: 'p1-cargo-1' });
        await tick();
        const abono = await AMG.Cartera.registrarMovimiento('c1', 'abono', 5, 'Abono 1', { opId: 'p1-abono-1' });
        await tick();
        const ck = 'cargo:' + cargo.id;
        const ap1 = await AMG.Cartera.aplicarAbono('c1', abono.id, [{ cargoKey: ck, monto: 5 }], null, 'p1-apply-1');
        await tick();
        const emitted = [];
        window.AMG.EventBus = { emit: (ev, d) => emitted.push({ ev, d }) };
        const u1 = await AMG.Cartera.desaplicarAbono('c1', abono.id, ck, { opId: 'p1-undo-1', targetAplicacionId: ap1.id });
        const undoEventsAfterDesaplicar = emitted.slice();
        await tick();
        await AMG.Cartera.aplicarAbono('c1', abono.id, [{ cargoKey: ck, monto: 5 }], null, 'p1-apply-2');
        await tick();
        const allFactsA = await AMG.Hechos.todos();
        return {
          cargoId: cargo.id,
          abonoId: abono.id,
          ck,
          ap1Id: ap1.id,
          allFactsA,
          undoAuthor: u1.datos.quien,
          undoEventCount: undoEventsAfterDesaplicar.length,
          undoEventName: undoEventsAfterDesaplicar[0] && undoEventsAfterDesaplicar[0].ev,
          undoEventAccion: undoEventsAfterDesaplicar[0] && undoEventsAfterDesaplicar[0].d && undoEventsAfterDesaplicar[0].d.payload && undoEventsAfterDesaplicar[0].d.payload.accion
        };
      });

      // Device B syncs Device A's ledger and seals a duplicate undo fact with a DIFFERENT fact ID and same opId p1-undo-1
      const remoteUndo = await pageB.evaluate(async ({ allFactsA, abonoId, ck, ap1Id }) => {
        for (const h of allFactsA) await AMG.Hechos.importarRemoto(h);
        return AMG.Hechos.registrar('cartera_aplicacion', {
          clienteId: 'c1',
          abonoId,
          cargoKey: ck,
          monto: 0,
          accion: 'desaplicar',
          opId: 'p1-undo-1',
          targetAplicacionId: ap1Id,
          quien: 'Belén'
        });
      }, setupA);

      // Device A imports genuine remote duplicate undo + verifies error_lectura + verifies modalFiar opId IDB custody
      const result = await pageA.evaluate(async ({ remoteUndo, cargoId }) => {
        await AMG.Hechos.importarRemoto(remoteUndo);
        const afterReplay = await AMG.Cartera.saldoDeCliente('c1');
        const cargoState = afterReplay.movimientos.find((m) => m.id === cargoId);

        // 2. error_lectura in plan-pagos.min.js (swap frozen AMG.Hechos cleanly for read-error injection)
        const origHechos = AMG.Hechos;
        AMG.Hechos = Object.assign({}, origHechos, {
          todos: async () => { throw new Error('Simulated IDB read failure'); }
        });
        const errState = await AMG.PlanPagos.estadoDelPlan('c1', Date.now());
        AMG.Hechos = origHechos;

        // 3. modalFiar opId IDB custody + safe retry on 503 -> 200
        window.fiarCliente('c1', 'Cliente Prueba');
        document.getElementById('pp-monto').value = '15';
        document.getElementById('pp-motivo').value = 'Fiado seguro';
        document.getElementById('pp-ok').click();
        await new Promise((r) => setTimeout(r, 250));
        const btnAfterFail = {
          disabled: document.getElementById('pp-ok').disabled,
          text: document.getElementById('pp-ok').textContent
        };
        document.getElementById('pp-ok').click();
        await new Promise((r) => setTimeout(r, 250));
        const modalStillOpen = !!document.getElementById('pp-modal-fiar');

        return {
          aplicadoAfterReplay: cargoState.aplicado,
          conflictosAplicacion: afterReplay.conflictosAplicacion,
          errStateEstado: errState.estado,
          errStateHayPlan: errState.hayPlan,
          btnAfterFail,
          modalStillOpen,
          fiarCalls: window.__FIAR_CALLS
        };
      }, { remoteUndo, cargoId: setupA.cargoId });

      assert.equal(result.aplicadoAfterReplay, 5, `${engineName}: replayed remote undo-1 must NOT wipe ap2`);
      assert.equal(result.conflictosAplicacion, 0, `${engineName}: exact idempotent replay has 0 conflicts`);
      assert.equal(setupA.undoAuthor, 'Belén', `${engineName}: real author recorded`);
      assert.equal(setupA.undoEventCount, 1);
      assert.equal(setupA.undoEventName, 'cartera_aplicacion:registrado');
      assert.equal(setupA.undoEventAccion, 'desaplicar');
      assert.equal(result.errStateEstado, 'error_lectura', `${engineName}: IDB read error returns error_lectura`);
      assert.equal(result.errStateHayPlan, null);
      assert.equal(result.btnAfterFail.disabled, false, `${engineName}: #pp-ok re-enabled for safe retry`);
      assert.equal(result.btnAfterFail.text, 'Reintentar');
      assert.equal(result.modalStillOpen, false, `${engineName}: retry succeeded and closed modal`);
      assert.equal(result.fiarCalls.length, 2, `${engineName}: two attempts recorded`);
      assert.ok(/^customer-credit:/.test(result.fiarCalls[0].opId), `${engineName}: generated credit opId`);
      assert.equal(result.fiarCalls[0].opId, result.fiarCalls[1].opId, `${engineName}: retry reused EXACT same opId`);

      await ctxA.close();
      await ctxB.close();
    } finally {
      if (browser) await browser.close();
    }
  });
}
