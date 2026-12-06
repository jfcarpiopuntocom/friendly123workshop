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
        window.__ENVIADOS = [];
        window.ocEnviarAbono = async (cid, monto, motivo, opts) => {
          window.__ENVIADOS.push({ cid, monto, motivo, opts });
          return { ok: true };
        };
        window.fetch = async (url) => {
          if (String(url).endsWith('/api/clientes/c1/cartera')) {
            return new Response(JSON.stringify({
              saldo: -35,
              telefono: '0991234567',
              consumosPendientes: [{ cargoKey: 'cargo:c-15', monto: 15, pendiente: 15, estado: 'pendiente', motivo: 'Collar' }]
            }), { status: 200, headers: { 'content-type': 'application/json' } });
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

        // 2. Open modalAbonar in Spanish, verify labels, excess 2-button helper, metodoPago + nota + receipt toast
        window.abonarCliente('c1', 'María');
        await new Promise((r) => setTimeout(r, 200));
        const modalText = document.getElementById('pp-modal-abono').textContent;
        // Tap purchase ($15) and type $20 -> 2 helpful buttons appear (zero auto-FIFO)
        document.querySelector('#pp-ab-consumos .pp-chip').click();
        document.getElementById('pp-ab-monto').value = '20';
        document.getElementById('pp-ab-monto').dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById('pp-ab-ok').click();
        const excessButtons = Array.from(document.querySelectorAll('#pp-ab-exceso-acciones button')).map((b) => b.textContent);

        // Deselect purchase, choose Transferencia + note, submit via Enter -> receipt toast with WhatsApp link
        document.querySelector('#pp-ab-consumos .pp-chip').click();
        document.querySelector('#pp-ab-metodos button[data-mp="transferencia"]').click();
        document.getElementById('pp-ab-nota').value = 'Transferencia Pichincha';
        document.getElementById('pp-ab-monto').value = '10';
        document.getElementById('pp-ab-monto').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        await new Promise((r) => setTimeout(r, 200));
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

        return {
          fechaEs, telEc, telUs, waLink,
          modalHasEs: modalText.includes('Monto del abono') && modalText.includes('Medio de pago') && modalText.includes('Transferencia') && modalText.includes('Registrar abono'),
          excessButtons,
          enviado: window.__ENVIADOS[0],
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
      assert.equal(out.enviado.motivo, 'Transferencia Pichincha');
      assert.equal(out.enviado.opts.metodoPago, 'transferencia');
      assert.match(out.toastText, /Abono de \$10\.00 registrado/);
      assert.match(out.toastText, /Saldo restante: \$25\.00/);
      assert.ok(out.toastWaHref.startsWith('https://wa.me/593991234567?text='));
      assert.equal(out.saldoAfterRev, -50, `${engineName}: DEV ABONO restored -$50.00 balance`);
      assert.equal(out.integridadAfterRev, true, `${engineName}: hash chain valid after reversal`);
      assert.equal(out.cargoEstadoAfterRev, 'pendiente', `${engineName}: allocation released back to pendiente`);

      await context.close();
    } finally {
      if (browser) await browser.close();
    }
  });
}
