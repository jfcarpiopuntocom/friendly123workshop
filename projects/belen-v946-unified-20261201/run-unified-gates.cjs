'use strict';
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { chromium, webkit } = require('playwright');

const root = process.argv[2];
assert.ok(root, 'Usage: node run-unified-gates.cjs CHECKOUT_DIR');
const baseSha = 'f24c61076f4618142b2cf208b490521c44c40599';
const readBase = (rel) => execFileSync('git', ['-C', root, 'show', baseSha + ':' + rel], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
const readCur = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const loadCore = (src) => { const m = { exports: {} }; new Function('module', 'window', src)(m, {}); return m.exports; };

const baseCore = loadCore(readBase('docs/core/commission-history.js'));
const curCore = loadCore(readCur('docs/core/commission-history.js'));
const baseApp = readBase('src/app/app-inline-01.js');
const curApp = readCur('src/app/app-inline-01.js');
const curPay = readCur('docs/plan-pagos-ui.js');
const basePay = readBase('docs/plan-pagos-ui.js');
const curHtml = readCur('docs/index.html');
const curCss = readCur('docs/ui2.css');
const curDash = readCur('src/dashboard/dashboard-main.js');
const curDashMin = readCur('docs/dashboard-main.min.js');
const curAppMin = readCur('docs/app-inline-01.min.js');

// Sanity parse all JS assets (source + minified)
for (const rel of [
  'docs/core/commission-history.js', 'docs/i18n.js', 'docs/i18n.min.js',
  'docs/plan-pagos-ui.js', 'docs/plan-pagos-ui.min.js',
  'src/app/app-inline-01.js', 'docs/app-inline-01.min.js',
  'src/dashboard/dashboard-main.js', 'docs/dashboard-main.min.js'
]) {
  new Function(readCur(rel));
}
console.log('PASS 1/7 Syntax parse across all 9 source + minified JS files');

// 2. Legacy-fence payment storage (all 6 stages + A->B->A generation fence on legacy storage)
async function testLegacyFence() {
  const extract = (s, withGen) => {
    const a = s.indexOf('  function guardarReferenciaPago(clave,');
    const b = s.indexOf('  function modalAbonar(clienteId, nombre)');
    assert(a >= 0 && b > a);
    return (withGen ? 'var generacionSesionPlanes = 0; global.__bumpGen = function(){ generacionSesionPlanes += 1; };\n' : '') + s.slice(a, b);
  };
  const run = async (source, stage, withGen) => {
    let active = stage === 'joined' ? 'B' : 'A', role = 'dueno', calls = [], store = new Map(), error = null;
    if (stage !== 'historical' && stage !== 'missingJoined')
      store.set('f123_owned', JSON.stringify({ licenseCode: 'A', instanceId: 'fixture-device' }));
    if (stage === 'missingJoined') store.set('f123_tienda_activa', 'fixture-joined');
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
    const g = { OCI18n: { locale: () => 'en' }, OCAuth: { rolActual: () => role }, OCTienda: { licenciaActual: () => active }, crypto: { randomUUID: () => 'fixture-0001' } };
    const fetch = async (url, opt) => {
      const body = JSON.parse(opt.body);
      calls.push({ active, url, opId: body.opId });
      if (url.endsWith('/abonar')) {
        if (stage === 'switchAck' || stage === 'directSwitch') active = 'B';
        if (stage === 'abaLegacy' && g.__bumpGen) g.__bumpGen();
        return { ok: true, json: async () => ({ opId: body.opId, movimientoId: 'receipt-A' }) };
      }
      return { ok: true, json: async () => ({ opId: body.opId, aplicacionId: 'alloc-A' }) };
    };
    const resume = new Function('global', 'API', 'fetch', 'localStorage', extract(source, withGen) + ';return reanudarAsignacion;')(g, '/api', fetch, storage);
    const data = { paymentOpId: 'customer-payment:fixture-0001', opId: 'customer-allocation:fixture-0001', abonoId: null, partes: [{ cargoKey: 'cargo:synthetic', monto: 10 }], monto: 10, motivo: 'Abono' };
    try {
      if (stage === 'directSwitch') await g.ocEnviarAbono('fixture', 10, 'Abono');
      else await resume('fixture', data);
    } catch (e) { error = { message: e.message, codigo: e.codigo, cobroConfirmado: !!e.cobroConfirmado }; }
    return { calls, error, pending: [...store.entries()].filter(([k]) => k.includes('intent_v1')) };
  };
  for (const stage of ['same', 'switchAck', 'directSwitch', 'joined', 'missingJoined', 'historical', 'abaLegacy']) {
    const res = await run(curPay, stage, true);
    if (stage === 'same' || stage === 'historical') {
      assert.equal(res.error, null, stage + ' should succeed');
      assert.equal(res.calls.length, 2, stage + ' should abonar + aplicar');
      assert.equal(res.pending.length, 0, stage + ' should clear pending intents');
    } else if (stage === 'switchAck' || stage === 'abaLegacy') {
      assert.ok(res.error, stage + ' must fail closed');
      assert.equal(res.error.codigo, 'F123_REFERENCIA_PAGO_NO_GUARDADA', stage + ' must preserve structured error code');
      assert.equal(res.error.cobroConfirmado, true, stage + ' must mark cobroConfirmado=true');
      assert.equal(res.calls.length, 1, stage + ' must NOT call /aplicar after switch');
      assert.ok(res.pending.length >= 1, stage + ' must keep pending intent for safe retry');
    } else if (stage === 'directSwitch') {
      assert.ok(res.error, 'directSwitch must fail closed');
      assert.equal(res.calls.length, 1);
      assert.ok(res.pending.length >= 1, 'directSwitch must not delete pending payment intent under wrong identity');
    } else {
      assert.ok(res.error, stage + ' must fail closed before HTTP');
      assert.equal(res.calls.length, 0, stage + ' must not send HTTP');
    }
  }
  console.log('PASS 2/7 Legacy-fence payment storage (7/7 stages incl. directSwitch & abaLegacy)');
}

// 3. Unified Commission Visibility Gate (Layer C + Layer D: 14/14 assertions)
function testCommissionVisibilityUnified() {
  const confirmedZero = { id: 'v1', fechaLocal: '2026-11-30', productoId: 'p', productoNombre: 'Test product', ubicacionId: 'rack', cantidad: 1, precioUnit: 10, comisionPct: 0, comisionAsociado: 0 };
  const unverifiedZero = { id: 'v1', fechaLocal: '2026-11-30', productoId: 'p', productoNombre: 'Test product', ubicacionId: 'rack', cantidad: 1, precioUnit: 10, comisionAsociado: 0 };
  const cases = [
    ['confirmed zero hidden', () => curCore.visibleCommissionGroups(curCore.project({ sales: [confirmedZero], group: 'producto' }), [confirmedZero]).length === 0],
    ['unverified zero (missing comisionPct) retained by Layer D', () => curCore.visibleCommissionGroups(curCore.project({ sales: [unverifiedZero], group: 'producto' }), [unverifiedZero]).length === 1],
    ['confirmed zero is not no sales EN', () => { const h = curCore.render({ sales: [confirmedZero], group: 'producto' }); return h.includes('No commission groups to display.') && !h.includes('No sales in the selected dates.'); }],
    ['confirmed zero is not no sales ES', () => { const h = curCore.render({ sales: [confirmedZero], group: 'producto', lang: 'es' }); return h.includes('No hay grupos con comisiones para mostrar.') && !h.includes('No hay ventas en las fechas elegidas.'); }],
    ['unknown gross preserved', () => { const sales = [{ ...confirmedZero, precioUnit: null }], v = curCore.project({ sales, group: 'producto' }); return v.totals.unknownGross === 1 && curCore.visibleCommissionGroups(v, sales).length === 1; }],
    ['client attribution conflict preserved', () => { const sales = [{ ...confirmedZero, clienteId: 'a' }, { ...confirmedZero, clienteId: 'b' }], v = curCore.project({ sales, group: 'cliente' }); return v.totals.customerConflicts === 1 && curCore.visibleCommissionGroups(v, sales).some((g) => g.id === '__f123_cliente_por_verificar__'); }],
    ['associate attribution conflict preserved', () => { const sales = [{ ...confirmedZero, asociadoNombre: 'A', reparto: [{ rol: 'vendedor', monto: 0 }] }, { ...confirmedZero, asociadoNombre: 'B', reparto: [{ rol: 'vendedor', monto: 0 }] }], v = curCore.project({ sales, group: 'comisionista' }); return v.totals.associateConflicts === 1 && curCore.visibleCommissionGroups(v, sales).some((g) => g.id === '__f123_comisionista_por_verificar__'); }],
    ['confirmed zero split stays hidden', () => { const sales = [{ ...confirmedZero, reparto: [{ rol: 'vendedor', payeeId: 'a', monto: 0 }] }], v = curCore.project({ sales, group: 'comisionista' }); return curCore.visibleCommissionGroups(v, sales).length === 0; }],
    ['nonzero offset remains visible', () => { const sales = [{ ...confirmedZero, comisionPct: 50, comisionAsociado: 5 }, { ...confirmedZero, id: 'v2', comisionPct: 50, comisionAsociado: -5 }], v = curCore.project({ sales, group: 'producto' }); return v.totals.commission === 0 && curCore.visibleCommissionGroups(v, sales).length === 1; }],
    ['actual empty remains empty', () => curCore.render({ sales: [], group: 'producto' }).includes('No sales in the selected dates.')],
    ['conflicted receipt is not no sales', () => { const h = curCore.render({ sales: [confirmedZero, { ...confirmedZero, precioUnit: 11 }], group: 'producto' }); return h.includes('No verified groups to display.') && !h.includes('No sales in the selected dates.'); }],
    ['total unchanged', () => { const v = curCore.project({ sales: [confirmedZero], group: 'total' }); return v.totals.gross === 10 && v.totals.count === 1 && curCore.visibleCommissionGroups(v, [confirmedZero]).length === 1; }],
    ['unknown commission remains visible', () => { const sales = [{ ...confirmedZero, comisionAsociado: null }], v = curCore.project({ sales, group: 'producto' }); return v.totals.unknownCommission === 1 && curCore.visibleCommissionGroups(v, sales).length === 1; }],
    ['noCommission:true confirmed zero hidden even with comisionPct:null', () => { const s = { ...confirmedZero, noCommission: true, comisionPct: null }; return curCore.visibleCommissionGroups(curCore.project({ sales: [s], group: 'producto' }), [s]).length === 0; }],
    ['Repro A: client attribution conflict preserves visibleCommissionRows', () => { const sales = [{ ...confirmedZero, clienteId: 'cA' }, { ...confirmedZero, clienteId: 'cB' }], v = curCore.project({ sales, group: 'cliente' }); return curCore.visibleCommissionGroups(v, sales).length === 1 && curCore.visibleCommissionRows(v, sales).length === 1 && curCore.visibleCommissionRows(v, sales)[0].group === '__f123_cliente_por_verificar__'; }],
    ['Repro A: associate attribution conflict preserves visibleCommissionRows', () => { const sales = [{ ...confirmedZero, asociadoNombre: 'Ana', reparto: [{ rol: 'vendedor', monto: 0 }] }, { ...confirmedZero, asociadoNombre: 'Bea', reparto: [{ rol: 'vendedor', monto: 0 }] }], v = curCore.project({ sales, group: 'comisionista' }); return curCore.visibleCommissionGroups(v, sales).length === 1 && curCore.visibleCommissionRows(v, sales).length === 1 && curCore.visibleCommissionRows(v, sales)[0].group === '__f123_comisionista_por_verificar__'; }],
    ['Repro B: unknown-gross overflow row (r.gross===null) preserved in total & producto', () => { const sales = [{ ...confirmedZero, id: 'v3', precioUnit: 1e14, cantidad: 1 }]; const vt = curCore.project({ sales, group: 'total' }), vp = curCore.project({ sales, group: 'producto' }); return vt.totals.unknownGross === 1 && vt.rows[0].gross === null && curCore.visibleCommissionRows(vt, sales).length === 1 && curCore.visibleCommissionRows(vp, sales).length === 1; }]
  ];
  for (const [name, fn] of cases) assert.equal(fn(), true, 'Visibility case failed: ' + name);
  console.log('PASS 3/7 Unified Commission Visibility Gate (17/17 assertions)');
}

// 4. Layer D unknown-zero + Dashboard predicate parity + 500x6x2=6000 differential + Sol witness ($104/$7/$97/3)
function testDifferentialAndSolWitness() {
  const mk = (id, o = {}) => ({ id, productoId: id, productoNombre: id, ubicacionId: id, ubicacionNombre: id, clienteId: id, clienteNombre: id, promotoraId: id, asociadoNombre: id, fechaLocal: '2026-12-01', mes: '2026-12', cantidad: 1, precioUnit: 10, comisionAsociado: 0, comisionPct: 0, noCommission: false, ...o });
  const sales = [
    mk('own', { noCommission: true, comisionPct: null }), mk('known0'),
    mk('legacy', { comisionPct: null }), mk('missing-price', { precioUnit: null }),
    mk('missing-qty', { cantidad: null }), mk('unknown-rate', { comisionPct: '' }),
    mk('unknown-commission', { comisionAsociado: null }), mk('positive', { comisionPct: 5, comisionAsociado: 5 }),
    mk('held', { comisionRetenida: 3 }), mk('split', { reparto: [{ monto: 5 }, { monto: -5 }] }),
    mk('negative', { comisionPct: 5, comisionAsociado: -5 })
  ];
  const visIds = (input) => curCore.visibleCommissionRows(curCore.project({ sales: input, group: 'producto', lang: 'en' }), input).map((r) => r.id).sort();
  assert.deepEqual(visIds(sales), sales.slice(2).map((x) => x.id).sort());
  for (const g of ['producto', 'percha']) assert.deepEqual([...curCore.zeroOnlyCommissionGroups(sales, g)], ['own', 'known0']);

  // Dashboard comisionesConImportePendiente parity
  const a = curDash.indexOf('function comisionesConImportePendiente'), b = curDash.indexOf('function cmPendienteVenta', a);
  assert(a >= 0 && b > a);
  const model = require(path.join(root, 'docs/core/business-read-model.js'));
  const check = new Function('datos', 'window', curDash.slice(a, b) + ';return comisionesConImportePendiente;')({ ajustesComision: [] }, { OCBusinessReadModel: model });
  for (const s of sales.slice(0, 5)) assert.equal(check([s], true), !['own', 'known0'].includes(s.id), s.id);

  // Invalid context matrix
  const invalid = [null, undefined, '', ' ', false, true, NaN, Infinity, -1, Number.MAX_SAFE_INTEGER + 1];
  for (const field of ['comisionPct', 'precioUnit', 'cantidad']) {
    for (const value of invalid) {
      const s = mk('case', { [field]: value });
      assert.deepEqual(visIds([s]), ['case'], field + ':' + String(value));
      assert.equal(curCore.zeroOnlyCommissionGroups([s], 'producto').size, 0);
    }
  }
  assert.deepEqual(visIds([mk('zero-qty', { cantidad: 0 })]), ['zero-qty']);

  // Sol witness ($104 gross, $7 commission, $97 house, 3 sales) + Commission details label
  const loadRenderer = (appSrc, coreObj, group, lang) => {
    const s = appSrc.indexOf('function resumenComisionesGlobalHtml(sales){'), e = appSrc.indexOf('function filtrarComisionesGlobal(valor){', s);
    assert(s >= 0 && e > s);
    const ctx = { window: { OCCommissionHistory: coreObj, _ocComHistoryGroup: group, _ocComOmitirFiltros: true }, document: { documentElement: { lang }, getElementById: () => null }, fmtMoney: (v) => '$' + Number(v).toFixed(2), escHtml: (v) => String(v ?? ''), flechaComisionHtml: () => '<i>arrow</i>' };
    vm.runInNewContext(appSrc.slice(s, e) + ';this.render=resumenComisionesGlobalHtml;', ctx);
    return ctx.render;
  };
  const tiles = (html) => Array.from(html.matchAll(/class="tag-card ventana-estado"[^>]*>\s*<div class="rotulo">[^<]*<\/div><div class="cifra">([^<]*)<\/div>/g), (m) => m[1]);
  const solFixture = [
    { id: 'seed', productoId: 'seed', productoNombre: 'Seed own product', cantidad: 2, precioUnit: 17, comisionPct: 0, noCommission: true, comisionAsociado: 0 },
    { id: 'pos', productoId: 'pos', productoNombre: 'QA item with commission', cantidad: 1, precioUnit: 35, comisionPct: 20, comisionAsociado: 7 },
    { id: 'zero', productoId: 'zero', productoNombre: 'QA item zero commission', cantidad: 1, precioUnit: 35, comisionPct: 0, comisionAsociado: 0 }
  ].map((x) => ({ ...x, fechaLocal: '2026-12-01', ubicacionId: 'rack', clienteId: 'customer' }));
  const redHtml = loadRenderer(baseApp, baseCore, 'total', 'en')(solFixture);
  const greenHtml = loadRenderer(curApp, curCore, 'total', 'en')(solFixture);
  assert.match(redHtml, /QA item zero commission/);
  assert.match(greenHtml, /QA item with commission/);
  assert.doesNotMatch(greenHtml, /QA item zero commission/);
  assert.match(greenHtml, /Commission details/);
  assert.doesNotMatch(greenHtml, /All sales & commissions \(raw\)/);
  assert.deepEqual(tiles(greenHtml), ['$7.00', '$104.00', '$97.00', '3']);
  assert.deepEqual(tiles(redHtml), tiles(greenHtml));

  // 500 histories x 6 views x 2 languages = 6,000 differential checks
  let seed = 9461201;
  const rand = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed >>> 8) % n; };
  for (let k = 0; k < 500; k++) {
    const history = Array.from({ length: 12 }, (_, j) => mk('s' + j, {
      productoId: 'p' + (j % 3), ubicacionId: 'r' + (j % 4), clienteId: 'c' + (j % 5), promotoraId: 'a' + (j % 2),
      comisionPct: [0, null, 5, ''][rand(4)], comisionAsociado: [0, 5, -5, null][rand(4)],
      precioUnit: [10, null, 0][rand(3)], cantidad: [1, 2, null][rand(3)],
      ...(j === 5 ? { comisionPendiente: 2 } : {}), ...(j === 7 ? { noCommission: true } : {}), ...(j === 9 ? { anulada: true } : {})
    }));
    const before = JSON.stringify(history);
    for (const group of ['total', 'producto', 'percha', 'cliente', 'comisionista', 'mes']) {
      for (const lang of ['en', 'es']) {
        const input = { sales: history, group, lang };
        const x = baseCore.project(input), y = curCore.project(input);
        assert.deepEqual(y, x);
        const rows = curCore.visibleCommissionRows(y, history);
        for (const r of y.rows.filter((r) => r.commission !== 0)) assert(rows.includes(r));
      }
    }
    assert.equal(JSON.stringify(history), before);
  }
  console.log('PASS 4/7 Differential 6,000 projection checks + Sol witness ($104/$7/$97/3) + Dashboard predicate parity');
}

// 5, 6, 7. Playwright Chromium + WebKit: Folds + Sold UI2 search-hide + Full-history DOM + Dashboard Monthly parity
async function testPlaywrightAll() {
  const soldStart = curHtml.indexOf('<details id="sold-products-fold"');
  const soldEnd = curHtml.indexOf('</details>', soldStart) + 10;
  assert(soldStart >= 0 && soldEnd > soldStart);
  const soldMarkup = curHtml.slice(soldStart, soldEnd);
  assert(curApp.includes('<details data-belen-fold data-comm-directory-fold'));
  assert(curApp.includes('<details data-belen-fold data-comm-ranking-fold'));

  // Extract montarBuscadorVender from actual unified src/app/app-inline-01.js
  const mStart = curApp.indexOf('function montarBuscadorVender(productos){');
  const mEnd = curApp.indexOf('\nfunction ', mStart + 40);
  assert(mStart >= 0 && mEnd > mStart);
  const searchFnSrc = curApp.slice(mStart, mEnd);

  // Extract resumenComisionesGlobalHtml from actual unified src/app/app-inline-01.js
  const rStart = curApp.indexOf('function resumenComisionesGlobalHtml(sales){');
  const rEnd = curApp.indexOf('function filtrarComisionesGlobal(valor){', rStart);
  assert(rStart >= 0 && rEnd > rStart);
  const commRenderSrc = curApp.slice(rStart, rEnd);
  const coreSrc = readCur('docs/core/commission-history.js');

  const mk = (id, o = {}) => ({ id, productoId: id, productoNombre: id, ubicacionId: id, ubicacionNombre: id, clienteId: id, clienteNombre: id, promotoraId: id, asociadoNombre: id, fechaLocal: '2026-12-01', mes: '2026-12', cantidad: 1, precioUnit: 10, comisionAsociado: 0, comisionPct: 0, noCommission: false, ...o });
  const domSales = [
    mk('verified-own', { noCommission: true, comisionPct: null }), mk('verified-zero'),
    mk('unverified-rate', { comisionPct: null }), mk('unverified-price', { precioUnit: null }),
    mk('unverified-qty', { cantidad: null }), mk('positive', { comisionAsociado: 5, comisionPct: 50 }),
    mk('pending', { comisionPendiente: 2 }), mk('unknown', { comisionAsociado: null })
  ];
  const onlyZeroSales = [mk('only-zero-1'), mk('only-zero-2', { noCommission: true, comisionPct: null })];

  for (const [name, engine] of [['chromium', chromium], ['webkit', webkit]]) {
    const browser = await engine.launch({ headless: true });
    try {
      // A. Folds + Sold UI2 search-hide at 390px and 1280px
      for (const width of [390, 1280]) {
        const page = await browser.newPage({ viewport: { width, height: 800 } });
        await page.route('**/*', (r) => r.abort());
        const soldWithTiles = soldMarkup.replace(
          '</div>\n    </details>',
          '<button class="producto-btn" data-id="p1" data-nombre="Latte" data-vender-tile="p1">Latte</button>' +
          '<button class="producto-btn" data-id="p2" data-nombre="Brownie" data-vender-tile="p2">Brownie</button>' +
          '</div>\n    </details>'
        );
        await page.setContent(
          '<html class="ui2"><style>' + curCss + ' html.ui2 #gridVender button.producto-btn{display:grid !important;}</style>' +
          '<body><div id="vista-vender"><div id="venderCategoriaChips"></div><input id="venderBuscarInput" type="search">' +
          soldWithTiles + '</div>' +
          '<details data-belen-fold data-comm-directory-fold open><summary><h3>Sales associates and consignors</h3></summary><div>Directory body</div></details>' +
          '<details data-belen-fold data-comm-ranking-fold open><summary><h3>Ranking</h3></summary><div>Ranking body</div></details>' +
          '</body></html>'
        );
        // Check all 3 folds: black chevron, >=44px summary height, click toggle, keyboard Enter toggle
        for (const selector of ['#sold-products-fold', '[data-comm-directory-fold]', '[data-comm-ranking-fold]']) {
          const d = page.locator(selector), s = d.locator('summary'), body = d.locator(':scope > :nth-child(2)');
          const info = await s.evaluate((el) => {
            const cs = getComputedStyle(el, '::before');
            return { transform: cs.transform, color: cs.borderRightColor, content: cs.content, h: el.getBoundingClientRect().height };
          });
          assert.equal(info.color, 'rgb(0, 0, 0)', name + ' chevron must be solid black');
          assert.notEqual(info.content, 'none', name + ' chevron content must exist');
          assert(info.h >= 44, name + ' summary touch target >= 44px, got ' + info.h);
          assert(await body.isVisible());
          await s.click(); assert.equal(await d.evaluate((e) => e.open), false); assert.equal(await body.isVisible(), false);
          const closedTransform = await s.evaluate((el) => getComputedStyle(el, '::before').transform);
          assert.notEqual(info.transform, closedTransform);
          await s.focus(); await page.keyboard.press('Enter'); assert.equal(await d.evaluate((e) => e.open), true);
          assert(await body.isVisible());
        }
        // Check Sold search filter overrides UI2 !important display:grid rule, survives fold close/reopen, and restores on clear
        await page.addScriptTag({ content: 'var _venderCategoriaActiva = ""; window.t = k => k; window.tf = k => k; window.escHtml = v => String(v??""); ' + searchFnSrc + '; montarBuscadorVender([{id:"p1",nombre:"Latte",categoria:"Drinks"},{id:"p2",nombre:"Brownie",categoria:"Bakery"}]);' });
        await page.fill('#venderBuscarInput', 'Latte');
        assert.equal(await page.locator('[data-id="p1"]').isVisible(), true, name + ' matching card must stay visible');
        assert.equal(await page.locator('[data-id="p2"]').isVisible(), false, name + ' non-matching card must be hidden under UI2 CSS');
        await page.locator('#sold-products-fold summary').click();
        await page.locator('#sold-products-fold summary').click();
        assert.equal(await page.locator('[data-id="p1"]').isVisible(), true);
        assert.equal(await page.locator('[data-id="p2"]').isVisible(), false, name + ' non-matching card must stay hidden after reopen');
        await page.fill('#venderBuscarInput', '');
        assert.equal(await page.locator('[data-id="p2"]').isVisible(), true, name + ' card must reappear when search cleared');
        await page.close();
      }

      // B. Full-history Commissions DOM (12 view-language combos + truthful empty states)
      const page = await browser.newPage();
      await page.route('**/*', (r) => r.abort());
      await page.setContent('<html lang="en"><body><div id="listaComisiones"></div></body></html>');
      await page.addScriptTag({ content: 'window._ocComOmitirFiltros=true;window.fmtMoney=v=>"$"+Number(v).toFixed(2);window.escHtml=v=>String(v??"");window.flechaComisionHtml=()=>"<i>arrow</i>";' + coreSrc + '\n' + commRenderSrc });
      const domRes = await page.evaluate(({ domSales, onlyZeroSales }) => {
        const out = [];
        for (const lang of ['en', 'es']) {
          for (const group of ['total', 'producto', 'percha', 'cliente', 'comisionista', 'mes']) {
            document.documentElement.lang = lang; window._ocComHistoryGroup = group;
            const el = document.querySelector('#listaComisiones');
            el.innerHTML = resumenComisionesGlobalHtml(domSales);
            const rows = [...window._ocComHistoryRowsPorGrupo.values()].flat().map((x) => x.id).sort();
            const tiles = [...el.querySelectorAll('.tag-card.ventana-estado > .cifra')].map((e) => e.textContent);
            const groups = [...el.querySelectorAll('[data-comm-history-group]')].map((e) => e.getAttribute('data-comm-group'));
            out.push({ lang, group, rows, tiles, groups });
          }
          // Truthful empty state when ONLY verified-zero sales exist
          document.documentElement.lang = lang; window._ocComHistoryGroup = 'producto';
          const el = document.querySelector('#listaComisiones');
          el.innerHTML = resumenComisionesGlobalHtml(onlyZeroSales);
          out.push({ lang, kind: 'onlyZeroEmpty', text: el.textContent });
        }
        return out;
      }, { domSales, onlyZeroSales });
      for (const item of domRes) {
        if (item.kind === 'onlyZeroEmpty') {
          if (item.lang === 'en') {
            assert(item.text.includes('No commission groups to display.'), name + ' EN empty state must be truthful');
            assert(!item.text.includes('No recorded sales in this view.'));
          } else {
            assert(item.text.includes('No hay grupos con comisiones para mostrar.'), name + ' ES empty state must be truthful');
            assert(!item.text.includes('No hay ventas registradas en esta vista.'));
          }
        } else {
          for (const id of ['verified-own', 'verified-zero']) assert(!item.rows.includes(id), name + ' should hide ' + id);
          for (const id of ['unverified-rate', 'unverified-price', 'unverified-qty', 'positive', 'pending', 'unknown']) assert(item.rows.includes(id), name + ' must retain ' + id);
          if (item.group === 'producto') for (const id of ['unverified-rate', 'unverified-price', 'unverified-qty', 'positive']) assert(item.groups.includes(id));
        }
      }
      await page.close();
      console.log('PASS 5/7 & 6/7 Playwright ' + name + ': 3 folds + UI2 search-hide (390/1280px) + 12 Commissions DOM views + EN/ES empty states');
    } finally {
      await browser.close();
    }
  }

  // 7. Dashboard minified bundle parity check (confirm unified zeroOnlyCommissionGroups + hasCommissionLedgerEvidence wired into dashboard-main.min.js)
  assert(curDashMin.includes('zeroOnlyCommissionGroups'), 'dashboard-main.min.js must call zeroOnlyCommissionGroups');
  assert(curDashMin.includes('hasCommissionLedgerEvidence'), 'dashboard-main.min.js must call hasCommissionLedgerEvidence');
  assert(curAppMin.includes('visibleCommissionRows'), 'app-inline-01.min.js must call visibleCommissionRows');
  assert(curAppMin.includes('No commission groups to display.'), 'app-inline-01.min.js must include Layer C EN empty state');
  assert(curAppMin.includes('No hay grupos con comisiones para mostrar.'), 'app-inline-01.min.js must include Layer C ES empty state');
  assert(curAppMin.includes('Commission details'), 'app-inline-01.min.js must include Layer B label');
  console.log('PASS 7/7 Minified bundle parity verified (app-inline-01.min.js + dashboard-main.min.js)');
}

(async () => {
  await testLegacyFence();
  testCommissionVisibilityUnified();
  testDifferentialAndSolWitness();
  await testPlaywrightAll();
  console.log('ALL 7/7 UNIFIED BELEN GATES PASSED!');
})().catch((e) => { console.error(e); process.exitCode = 1; });
