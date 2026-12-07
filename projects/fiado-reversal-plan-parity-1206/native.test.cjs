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

const ORIGIN = 'https://paso3a-ux.synthetic.test';

for (const [engineName, engine] of Object.entries({ chromium, webkit })) {
  test(`${engineName}: compiled bundles verify PASO 3A (ES i18n, EC/US wa.me, 2-btn excess choice, metodoPago/nota, receipt toast, DEV ABONO reversal)`, { timeout: 120000 }, async () => {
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
            body: '<!doctype html><html><head><title>PASO 3A UX Test</title></head><body></body></html>'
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
        localStorage.setItem('f123_owned', JSON.stringify({ licenseCode: 'F123-SYNT-P3001', instanceId: 'inst-p3-A' }));
        window.OCI18n = { locale: () => 'es-EC' };
        window.OCAuth = { rolActual: () => 'dueno', usuarioActual: () => ({ id: 'u-belen', nombre: 'Belén' }) };
        window.OCTienda = { cuadernoId: () => 'inst-p3-A', licenciaActual: () => 'F123-SYNT-P3001' };
        window.__ABONAR_POSTS = [];
        window.fetch = async (url, opts = {}) => {
          const u = String(url);
          if (u.endsWith('/api/clientes/c1/cartera')) {
            return new Response(JSON.stringify({
              saldo: -35,
              telefono: '0991234567',
              consumosPendientes: [{ cargoKey: 'cargo:c-15', monto: 15, pendiente: 15, estado: 'pendiente', motivo: 'Collar' }]
            }), { status: 200, headers: { 'content-type': 'application/json' } });
          }
          if (u.endsWith('/api/clientes/c1/abonar')) {
            const body = JSON.parse(opts.body || '{}');
            window.__ABONAR_POSTS.push(body);
            return new Response(JSON.stringify({ ok: true, opId: body.opId, movimientoId: 'mov-ok-1' }), { status: 200, headers: { 'content-type': 'application/json' } });
          }
          return new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } });
        };
      });

      await page.addScriptTag({ content: hechosSrc });
      await page.addScriptTag({ content: carteraMinSrc });
      await page.addScriptTag({ content: planMinSrc });
      await page.addScriptTag({ content: planUiMinSrc });

      const out = await page.evaluate(async () => {
        // 1. Localized Spanish date & EC/US phone normalizer
        const fechaEs = AMG.PlanPagos.fechaEnPalabras('2026-01-15T12:00:00Z');
        const telEc = AMG.PlanPagosUI.normalizarTelefonoWA('099 123-4567');
        const telUs = AMG.PlanPagosUI.normalizarTelefonoWA('+1 (305) 555-0199');
        const waLink = AMG.PlanPagosUI.enlaceWhatsAppRecibo('0991234567', 'Abono $10');

        // 2. Open modalAbonar in Spanish, verify labels, excess 2-button helper, real ocEnviarAbono metodoPago + nota + receipt toast
        window.abonarCliente('c1', 'María');
        await new Promise((r) => setTimeout(r, 250));
        const modalText = document.getElementById('pp-modal-abono').textContent;
        document.querySelector('#pp-ab-consumos .pp-chip').click();
        document.getElementById('pp-ab-monto').value = '20';
        document.getElementById('pp-ab-monto').dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById('pp-ab-ok').click();
        const excessButtons = Array.from(document.querySelectorAll('#pp-ab-exceso-acciones button')).map((b) => b.textContent);

        document.querySelector('#pp-ab-consumos .pp-chip').click();
        document.querySelector('#pp-ab-metodos button[data-mp="transferencia"]').click();
        document.getElementById('pp-ab-nota').value = 'Transferencia Pichincha';
        document.getElementById('pp-ab-monto').value = '10';
        document.getElementById('pp-ab-monto').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        await new Promise((r) => setTimeout(r, 250));
        const toast = document.getElementById('pp-recibo-toast');
        const toastText = toast ? toast.textContent : '';
        const toastWaHref = toast && toast.querySelector('a') ? toast.querySelector('a').getAttribute('href') : '';

        // 3. Auditable owner-only DEV ABONO reversal on real IDB
        const cargo = await AMG.Cartera.registrarMovimiento('c2', 'cargo', 50, 'Fiado 50', { opId: 'p3-c50' });
        const abono = await AMG.Cartera.registrarMovimiento('c2', 'abono', 50, 'Abono 50', { opId: 'p3-a50', metodoPago: 'transferencia' });
        await AMG.Cartera.aplicarAbono('c2', abono.id, [{ cargoKey: 'cargo:' + cargo.id, monto: 50 }], null, 'p3-ap50');
        await AMG.Cartera.revertirAbono('c2', abono.id, 'Era $5 no $50', { opId: 'p3-rev50' });
        const afterRev = await AMG.Cartera.saldoDeCliente('c2');
        const cargoAfter = afterRev.movimientos.find((m) => m.id === cargo.id);

        // Independent partial-payment plan, real native IDB and public APIs.
        const cargoPlan=await AMG.Cartera.registrarMovimiento('c3','cargo',50,'Synthetic plan',{opId:'p3-plan-cargo'});
        await AMG.PlanPagos.crearPlan('c3',{montoTotal:50,numCuotas:5,frecuencia:'mensual',primerVencimiento:new Date().toISOString()});
        const planPayment=await AMG.Cartera.registrarMovimiento('c3','abono',20,'Synthetic partial',{opId:'p3-plan-abono'});
        await AMG.Cartera.aplicarAbono('c3',planPayment.id,[{cargoKey:'cargo:'+cargoPlan.id,monto:20}],null,'p3-plan-apply');
        const cutoff=Date.now()+86400000;
        const planBefore=await AMG.PlanPagos.estadoDelPlan('c3',cutoff);
        await AMG.Cartera.revertirAbono('c3',planPayment.id,'Synthetic reversal',{opId:'p3-plan-reversal'});
        const planAfter=await AMG.PlanPagos.estadoDelPlan('c3',cutoff);
        const batchAfter=(await AMG.PlanPagos.estadosDePlanes(['c3'],cutoff))[0];
        const walletAfter=await AMG.Cartera.saldoDeCliente('c3');
        return {
          planParity:{before:planBefore.abonadoDesdeElPlan,after:planAfter.abonadoDesdeElPlan,batch:batchAfter.abonadoDesdeElPlan,saldo:walletAfter.saldo,integrity:walletAfter.integridad.ok,estado:planAfter.estado},
          fechaEs, telEc, telUs, waLink,
          modalHasEs: modalText.includes('Monto del abono') && modalText.includes('Medio de pago') && modalText.includes('Transferencia') && modalText.includes('Registrar abono'),
          excessButtons,
          abonarPost: window.__ABONAR_POSTS[0],
          toastText,
          toastWaHref,
          saldoAfterRev: afterRev.saldo,
          integridadAfterRev: afterRev.integridad.ok,
          cargoEstadoAfterRev: cargoAfter.estado
        };
      });

      assert.equal(out.fechaEs, '15 de enero');
      assert.equal(out.telEc, '593991234567');
      assert.equal(out.telUs, '13055550199');
      assert.ok(out.waLink.startsWith('https://wa.me/593991234567?text='));
      assert.equal(out.modalHasEs, true, `${engineName}: Spanish labels rendered`);
      assert.equal(out.excessButtons.length, 2, `${engineName}: 2 helpful excess buttons shown`);
      assert.match(out.excessButtons[0], /Ajustar abono a \$15\.00/);
      assert.match(out.excessButtons[1], /Aplicar \$15\.00 y dejar \$5\.00 sin asignar/);
      assert.ok(out.abonarPost, `${engineName}: real POST /abonar sent via Enter key`);
      assert.equal(out.abonarPost.motivo, 'Transferencia Pichincha');
      assert.equal(out.abonarPost.metodoPago, 'transferencia');
      assert.match(out.toastText, /Abono de \$10\.00 registrado/);
      assert.match(out.toastText, /Saldo restante: \$25\.00/);
      assert.ok(out.toastWaHref.startsWith('https://wa.me/593991234567?text='));
      assert.equal(out.saldoAfterRev, -50, `${engineName}: DEV ABONO restored -$50.00 balance`);
      assert.equal(out.integridadAfterRev, true, `${engineName}: hash chain valid after reversal`);
      assert.equal(out.cargoEstadoAfterRev, 'pendiente', `${engineName}: allocation released back to pendiente`);

      assert.deepEqual(out.planParity,{before:20,after:0,batch:0,saldo:-50,integrity:true,estado:'atrasado'});
      await context.close();
    } finally {
      if (browser) await browser.close();
    }
  });
}
