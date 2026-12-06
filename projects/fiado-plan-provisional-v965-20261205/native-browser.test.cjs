'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const productDir = path.resolve(process.env.PRODUCT_DIR);
const { chromium, webkit } = createRequire(path.join(productDir, 'package.json'))('playwright');

const readDoc = (rel) => fs.readFileSync(path.join(productDir, 'docs', rel), 'utf8');
const appInlineSrc = fs.readFileSync(path.join(productDir, 'src/app/app-inline-01.js'), 'utf8');

function extractPintarSaldoCartera(src) {
  const start = src.indexOf('async function pintarSaldoCartera(');
  assert.ok(start > 0);
  let depth = 0;
  let end = -1;
  for (let i = src.indexOf('{', start); i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) {
      end = i + 1;
      break;
    }
  }
  assert.ok(end > start);
  return src.slice(start, end);
}

const pintarFnSrc = extractPintarSaldoCartera(appInlineSrc);
const hechosSrc = readDoc('hechos.js');
const carteraMinSrc = readDoc('cartera.min.js');
const planMinSrc = readDoc('plan-pagos.min.js');
const planUiMinSrc = readDoc('plan-pagos-ui.min.js');
const pagoIdbMjsSrc = readDoc('pago-intento-idb.mjs');

const ORIGIN = 'https://provisional-plan.synthetic.test';

async function openSyntheticPage(context, deviceIndex, locale) {
  const page = await context.newPage();
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url === ORIGIN + '/' || url === ORIGIN) {
      return route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: `<!doctype html><html><head><title>Synthetic Plan Gate</title></head>
          <body>
            <div id="vista-hoy"></div>
            <div id="vista-clientes">
              <details><summary>Filter anchor</summary></details>
              <div class="cliente-card"><div id="cartera-c1"></div></div>
            </div>
          </body></html>`
      });
    }
    if (url === ORIGIN + '/pago-intento-idb.mjs') {
      return route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: pagoIdbMjsSrc
      });
    }
    return route.abort();
  });
  await page.goto(ORIGIN);
  await page.evaluate(({ deviceIndex, locale, pintarFnSrc }) => {
    localStorage.setItem('f123_hechos_migrado_v1', '1');
    localStorage.setItem('f123_owned', JSON.stringify({
      licenseCode: 'F123-SYNTHETIC-PROV',
      instanceId: 'synthetic-dev-' + deviceIndex
    }));
    window.__TEST_LOCALE = locale;
    window.OCI18n = { locale: () => window.__TEST_LOCALE };
    window.OCAuth = { rolActual: () => 'dueno', usuarioActual: () => ({ id: 'u1', nombre: 'Owner' }) };
    window.OCTienda = { cuadernoId: () => 'nb-syn', licenciaActual: () => 'F123-SYNTHETIC-PROV' };
    window.OCCurrentUser = { id: 'u1', nombre: 'Owner' };
    window.API = '/api';
    window.escHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    window.argHtml = (s) => JSON.stringify(String(s));
    window.t = (k) => k;
    window.fmtMoney = (n) => '$' + Number(n || 0).toFixed(2);
    window.esDueno = true;
    window._credExpOverride = () => '';
    window._accionesVinculoCartera = () => '';
    window._estadoConsumoCartera = () => '';
    const origFetch = window.fetch;
    window.fetch = async (url) => {
      if (url === '/api/clientes') {
        return { ok: true, json: async () => ({ clientes: [{ id: 'c1', nombre: 'Synthetic Client' }] }) };
      }
      if (url === '/api/clientes/c1/cartera') {
        const info = await window.AMG.Cartera.saldoDeCliente('c1');
        const vista = window.AMG.Cartera.vistaCarteraSegunRol(info, 'dueno');
        return { ok: true, json: async () => vista };
      }
      return origFetch(url);
    };
    window.pintarSaldoCartera = new Function(
      'API', 'escHtml', 'argHtml', 't', 'fmtMoney', 'esDueno',
      '_credExpOverride', '_accionesVinculoCartera', '_estadoConsumoCartera',
      pintarFnSrc + '\nreturn pintarSaldoCartera;'
    )(
      window.API, window.escHtml, window.argHtml, window.t, window.fmtMoney, window.esDueno,
      window._credExpOverride, window._accionesVinculoCartera, window._estadoConsumoCartera
    );
  }, { deviceIndex, locale, pintarFnSrc });

  await page.addScriptTag({ content: hechosSrc });
  await page.addScriptTag({ content: carteraMinSrc });
  await page.addScriptTag({ content: planMinSrc });
  await page.addScriptTag({ content: planUiMinSrc });
  return page;
}

for (const [engineName, engine] of Object.entries({ chromium, webkit })) {
  test(`${engineName}: compiled bundles enforce non-green provisional states, Information Scent, and Graceful Degradation`, { timeout: 120000 }, async () => {
    let browser;
    try {
      browser = await engine.launch();

      // Scenario 1: Independent A/B native IDB conflict -> saldo = +10, saldoProvisional = true
      {
        const ctxA = await browser.newContext();
        const ctxB = await browser.newContext();
        let pageA = await openSyntheticPage(ctxA, 0, 'en-US');
        let pageB = await openSyntheticPage(ctxB, 1, 'en-US');

        await pageA.evaluate(async () => {
          await AMG.Cartera.registrarMovimiento('c1', 'cargo', 35, 'Fiado', { opId: 'syn-debt-1' });
          await AMG.PlanPagos.crearPlan('c1', { montoTotal: 35, numCuotas: 1, primerVencimiento: Date.now() - 86400000, frecuencia: 'mensual' });
        });
        const initFacts = await pageA.evaluate(() => AMG.Hechos.todos());
        await pageB.evaluate(async (hs) => { for (const h of hs) await AMG.Hechos.importarRemoto(h); }, initFacts);

        await pageA.evaluate(() => AMG.Cartera.registrarMovimiento('c1', 'abono', 20, 'Abono', { opId: 'customer-payment:conflict-native' }));
        await pageB.evaluate(() => AMG.Cartera.registrarMovimiento('c1', 'abono', 25, 'Abono', { opId: 'customer-payment:conflict-native' }));

        const factsA = await pageA.evaluate(() => AMG.Hechos.todos());
        const factsB = await pageB.evaluate(() => AMG.Hechos.todos());
        await pageA.evaluate(async (hs) => { for (const h of hs) await AMG.Hechos.importarRemoto(h); }, factsB);
        await pageB.evaluate(async (hs) => { for (const h of hs) await AMG.Hechos.importarRemoto(h); }, factsA);

        await pageA.close();
        pageA = await openSyntheticPage(ctxA, 0, 'en-US');

        for (const [locale, expectedBalance, expectedChip] of [
          ['en-US', 'Recorded balance', 'Verify balance'],
          ['es-EC', 'Saldo registrado', 'Verificar saldo']
        ]) {
          const domState = await pageA.evaluate(async (loc) => {
            window.__TEST_LOCALE = loc;
            const el = document.getElementById('cartera-c1');
            el.innerHTML = '';
            await window.pintarSaldoCartera('c1');
            await new Promise((r) => setTimeout(r, 100));
            window.AMG.PlanPagosUI.montar();
            await window.AMG.PlanPagosUI.refrescarHoy();
            await window.AMG.PlanPagosUI.aplicarFiltro('conplan');
            const visibleConPlan = document.querySelector('.cliente-card').style.display !== 'none';
            await window.AMG.PlanPagosUI.aplicarFiltro('atrasados');
            const visibleAtrasados = document.querySelector('.cliente-card').style.display !== 'none';
            const balanceSpan = el.querySelector('span');
            const chip = document.getElementById('pp-chip-c1');
            const hoyBox = document.getElementById('pp-hoy');
            const saldoInfo = await AMG.Cartera.saldoDeCliente('c1');
            const planState = await AMG.PlanPagos.estadoDelPlan('c1');
            return {
              saldo: saldoInfo.saldo,
              saldoProvisional: saldoInfo.saldoProvisional,
              planEstado: planState.estado,
              balanceText: balanceSpan ? balanceSpan.textContent : '',
              balanceColor: balanceSpan ? getComputedStyle(balanceSpan).color : '',
              chipText: chip ? chip.textContent : '',
              chipBg: chip ? getComputedStyle(chip).backgroundColor : '',
              hoyHasClass: hoyBox ? hoyBox.classList.contains('hay') : false,
              visibleConPlan,
              visibleAtrasados
            };
          }, locale);

          assert.equal(domState.saldo, 10);
          assert.equal(domState.saldoProvisional, true);
          assert.equal(domState.planEstado, 'en_revision');
          assert.equal(domState.balanceColor, 'rgb(25, 53, 75)', `${engineName} ${locale}: non-green slate balance`);
          assert.ok(domState.balanceText.includes(expectedBalance), `${engineName} ${locale}: ${domState.balanceText}`);
          assert.doesNotMatch(domState.balanceText, /Paid|Pagado|Account settled|Cuenta saldada|Credit balance|Saldo a favor/);
          assert.equal(domState.chipBg, 'rgb(25, 53, 75)', `${engineName} ${locale}: non-green slate plan chip`);
          assert.equal(domState.chipText, expectedChip);
          assert.equal(domState.hoyHasClass, false);
          assert.equal(domState.visibleConPlan, true);
          assert.equal(domState.visibleAtrasados, false);
        }

        await ctxA.close();
        await ctxB.close();
      }

      // Scenario 2: Straddling alias timestamps, modalAbonar Information Scent & Graceful Degradation, legacy h.fecha, clean cumplido
      {
        const ctx = await browser.newContext();
        const page = await openSyntheticPage(ctx, 2, 'en-US');

        const result = await page.evaluate(async () => {
          const tPlan = Date.UTC(2026, 11, 1, 15, 0, 0);
          const now = Date.UTC(2026, 11, 3, 15, 0, 0);
          const baseFacts = [
            { id: 'c-1', tipo: 'cartera_cargo', ts: tPlan - 60000, datos: { clienteId: 'c1', monto: 35, motivo: 'Fiado' } },
            { id: 'p-1', tipo: 'plan_pago_creado', ts: tPlan, datos: { clienteId: 'c1', montoTotal: 35, numCuotas: 1, montoCuota: 35, primerVencimiento: '2026-12-02T12:00:00Z', frecuencia: 'mensual' } }
          ];
          const makeStraddle = (idEarly, idLate) => baseFacts.concat([
            { id: idEarly, tipo: 'cartera_abono', ts: tPlan - 5000, datos: { clienteId: 'c1', monto: 10, motivo: 'Abono', opId: 'customer-payment:straddle' } },
            { id: idLate, tipo: 'cartera_abono', ts: tPlan + 5000, datos: { clienteId: 'c1', monto: 10, motivo: 'Abono', opId: 'customer-payment:straddle' } }
          ]);
          const origTodos = AMG.Hechos.todos;
          const origVer = AMG.Hechos.verificarCadenas;
          const checkWithFacts = async (facts) => {
            AMG.Hechos.todos = async () => facts;
            AMG.Hechos.verificarCadenas = async () => ({ ok: true });
            const plan = await AMG.PlanPagos.estadoDelPlan('c1', now);
            const cartera = await AMG.Cartera.saldoDeCliente('c1');
            return { plan, cartera };
          };

          const s1 = await checkWithFacts(makeStraddle('a-1', 'z-1'));
          const s2 = await checkWithFacts(makeStraddle('z-1', 'a-1'));

          AMG.Hechos.todos = async () => makeStraddle('a-1', 'z-1');
          AMG.Hechos.verificarCadenas = async () => ({ ok: true });
          const modalTexts = {};
          const straddleChip = {};
          for (const loc of ['en-US', 'es-EC']) {
            window.__TEST_LOCALE = loc;
            const el = document.getElementById('cartera-c1');
            el.innerHTML = '';
            await window.pintarSaldoCartera('c1');
            await new Promise((r) => setTimeout(r, 80));
            const chip = document.getElementById('pp-chip-c1');
            straddleChip[loc] = { text: chip ? chip.textContent : '', bg: chip ? getComputedStyle(chip).backgroundColor : '' };
            window.abonarCliente('c1', 'Synthetic Client');
            await new Promise((r) => setTimeout(r, 120));
            modalTexts[loc] = document.getElementById('pp-ab-ctx').textContent;
            document.getElementById('pp-ab-cancel').click();
          }

          const origEstado = AMG.PlanPagos.estadoDelPlan;
          AMG.PlanPagos.estadoDelPlan = async () => { throw new Error('simulated plan subsystem down'); };
          window.__TEST_LOCALE = 'en-US';
          window.abonarCliente('c1', 'Synthetic Client');
          await new Promise((r) => setTimeout(r, 120));
          const degradedModal = {
            ctx: document.getElementById('pp-ab-ctx').textContent,
            shortcuts: Array.from(document.querySelectorAll('#pp-ab-atajos button')).map((b) => b.textContent)
          };
          document.getElementById('pp-ab-cancel').click();
          AMG.PlanPagos.estadoDelPlan = origEstado;

          const legacyRes = await checkWithFacts(baseFacts.concat([
            { id: 'leg-1', tipo: 'cartera_abono', fecha: tPlan + 1000, datos: { clienteId: 'c1', monto: 10, motivo: 'Legacy num' } },
            { id: 'leg-2', tipo: 'cartera_abono', fecha: new Date(tPlan + 2000).toISOString(), datos: { clienteId: 'c1', monto: 5, motivo: 'Legacy iso' } }
          ]));

          const cleanFacts = baseFacts.concat([
            { id: 'pay-full', tipo: 'cartera_abono', ts: tPlan + 2000, datos: { clienteId: 'c1', monto: 35, motivo: 'Full', opId: 'customer-payment:full-ok' } }
          ]);
          AMG.Hechos.todos = async () => cleanFacts;
          AMG.Hechos.verificarCadenas = async () => ({ ok: true });
          window.__TEST_LOCALE = 'en-US';
          const el = document.getElementById('cartera-c1');
          el.innerHTML = '';
          await window.pintarSaldoCartera('c1');
          await new Promise((r) => setTimeout(r, 80));
          const cleanSpan = el.querySelector('span');
          const cleanChip = document.getElementById('pp-chip-c1');
          const cleanDom = {
            balanceText: cleanSpan ? cleanSpan.textContent : '',
            balanceColor: cleanSpan ? getComputedStyle(cleanSpan).color : '',
            chipText: cleanChip ? cleanChip.textContent : '',
            chipBg: cleanChip ? getComputedStyle(cleanChip).backgroundColor : ''
          };
          AMG.Hechos.todos = origTodos;
          AMG.Hechos.verificarCadenas = origVer;

          return { s1, s2, straddleChip, modalTexts, degradedModal, legacyRes, cleanDom };
        });

        assert.equal(result.s1.plan.estado, 'en_revision');
        assert.equal(result.s2.plan.estado, 'en_revision');
        assert.equal(result.s1.plan.fechaAmbigua, true);
        assert.equal(result.s2.plan.fechaAmbigua, true);
        assert.equal(result.straddleChip['en-US'].text, 'Verify plan dates');
        assert.equal(result.straddleChip['es-EC'].text, 'Verificar fechas');
        assert.equal(result.straddleChip['en-US'].bg, 'rgb(25, 53, 75)');
        assert.ok(result.modalTexts['en-US'].includes('Check payment dates in history before marking the plan current.'));
        assert.ok(result.modalTexts['es-EC'].includes('Revisa las fechas del historial antes de marcar el plan al día.'));
        assert.doesNotMatch(result.modalTexts['en-US'], /on track|ahead/);
        assert.equal(result.degradedModal.ctx, 'Owes $25.00.');
        assert.ok(result.degradedModal.shortcuts.some((s) => s.includes('Pay full ($25.00)')));
        assert.equal(result.legacyRes.plan.abonadoDesdeElPlan, 15);
        assert.equal(result.legacyRes.cartera.saldo, -20);
        assert.equal(result.cleanDom.balanceColor, 'rgb(0, 112, 74)');
        assert.ok(result.cleanDom.balanceText.includes('Account settled'));
        assert.equal(result.cleanDom.chipBg, 'rgb(0, 200, 122)');
        assert.equal(result.cleanDom.chipText, 'paid off');

        await ctx.close();
      }
    } finally {
      if (browser) await browser.close();
    }
  });
}
