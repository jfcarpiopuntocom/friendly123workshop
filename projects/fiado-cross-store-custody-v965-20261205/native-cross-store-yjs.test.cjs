'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const productDir = path.resolve(process.env.PRODUCT_DIR);
const { chromium, webkit } = createRequire(path.join(productDir, 'package.json'))('playwright');

const readDoc = (rel) => fs.readFileSync(path.join(productDir, 'docs', rel), 'utf8');
const yjsBundleSrc = readDoc('vendor/yjs-bundle.min.js');
const pilotBundleSrc = readDoc('vendor/yparty-piloto.min.js');
const hechosSrc = readDoc('hechos.js');
const carteraMinSrc = readDoc('cartera.min.js');
const planMinSrc = readDoc('plan-pagos.min.js');
const syncYjsSrc = readDoc('sync-yjs.js');
const mockBackendSrc = readDoc('mock-backend.js');

const pubStart = syncYjsSrc.indexOf('  function publicarOpLocal(op) {');
const pubEnd = syncYjsSrc.indexOf('  var _tOps =', pubStart);
assert.ok(pubStart > 0 && pubEnd > pubStart, 'publicarOpLocal slice bounds');
const publicarOpLocalBody = syncYjsSrc.slice(pubStart, pubEnd);

const abonarStart = mockBackendSrc.indexOf('      const mCliFiar = path.match(/^\\/api\\/clientes\\/([^/]+)\\/(fiar|abonar)$/);');
const abonarEnd = mockBackendSrc.indexOf('      // POST /api/clientes/:id/despedir', abonarStart);
assert.ok(abonarStart > 0 && abonarEnd > abonarStart, '/abonar route bounds');
const abonarRouteBody = mockBackendSrc.slice(abonarStart, abonarEnd);

const ORIGIN = 'https://cross-store-yjs.synthetic.test';
const LICENSE = 'F123-SYNT-ABA001';
const ROOM = 'f'.repeat(32);
const HEAD = 'certified-aba-head-20261205';
const SHA64 = 'b'.repeat(64);

async function openDevicePage(context, { deviceLabel, instanceId, deviceId }) {
  const page = await context.newPage();
  await page.route('**/*', (route) => {
    const u = route.request().url();
    if (u === ORIGIN + '/' || u === ORIGIN) {
      return route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><html><head><title>Synthetic Yjs Device</title></head><body></body></html>'
      });
    }
    return route.abort();
  });
  await page.goto(ORIGIN);

  await page.evaluate(({ LICENSE, ROOM, HEAD, SHA64, instanceId, deviceId, deviceLabel }) => {
    localStorage.setItem('f123_hechos_migrado_v1', '1');
    localStorage.setItem('f123_owned', JSON.stringify({
      licenseCode: LICENSE,
      instanceId
    }));
    window.__DEVICE_LABEL = deviceLabel;
    window.__OPS_CALLS = 0;
    window.__EMITTED_OPS = [];
    window.__MOVIMIENTOS = [];
    window.__PRODUCTOS = [{ id: 'prod-1', nombre: 'Collar Plata', precio: 50, stockActual: 9 }];
    window.__VENTAS = [{
      id: 'sale-cash-1',
      productoId: 'prod-1',
      cantidad: 1,
      precioUnit: 50,
      fecha: new Date().toISOString(),
      formaPago: 'efectivo',
      info: { formaPago: 'efectivo' },
      reparto: [{ quien: 'Socio1', pct: 40, monto: 20 }],
      netoCasa: 30
    }];
    window.OCAuth = { rolActual: () => 'dueno', usuarioActual: () => ({ id: 'u-owner', nombre: 'Owner' }) };
    window.OCTienda = { cuadernoId: () => instanceId, licenciaActual: () => LICENSE };
    window.OCSecure = {
      leerPinQueAbre: () => ({ owner: '123', team: { subject: 'emp_1', pin: '234' } })
    };
    window.OCSyncControl = {
      estado: () => 'apagado',
      salaActiva: () => null,
      durabilidadPendiente: () => false,
      onEstado: () => {},
      deviceIdActual: () => deviceId
    };

    const origFetch = window.fetch.bind(window);
    window.fetch = async (url, opts = {}) => {
      const u = String(url);
      if (u.endsWith('/ws/ticket')) {
        return new Response(JSON.stringify({
          ok: true,
          token: 'synt-aba-ticket-' + (++window.__OPS_CALLS) + '.sig',
          expiresAt: Date.now() + 30000
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (u.includes('frozen-proof=1')) {
        return new Response(JSON.stringify({
          ok: true,
          room: ROOM + '-cat',
          channel: 'cat',
          frozenHead: HEAD,
          stateSha256: SHA64,
          vectorSha256: SHA64
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (u.includes('-ops')) {
        // Simulate dropped ACK / transient 503 after server inbox reception so opId latches same-do-only!
        return new Response(JSON.stringify({
          ok: false,
          error: 'transient outage after inbox reception'
        }), { status: 503, headers: { 'content-type': 'application/json' } });
      }
      return origFetch(url, opts);
    };
  }, { LICENSE, ROOM, HEAD, SHA64, instanceId, deviceId, deviceLabel });

  await page.addScriptTag({ content: yjsBundleSrc });
  await page.addScriptTag({ content: pilotBundleSrc });
  await page.addScriptTag({ content: hechosSrc });
  await page.addScriptTag({ content: carteraMinSrc });
  await page.addScriptTag({ content: planMinSrc });

  await page.evaluate(async ({ ROOM, LICENSE, HEAD, deviceId, instanceId, publicarOpLocalBody, abonarRouteBody }) => {
    const pilot = window.F123YPartyPilot(ROOM, LICENSE);
    const doc = new window.Y.Doc();
    doc.getMap('productos').set('prod-1', { id: 'prod-1', nombre: 'Collar Plata', precio: 50, stockActual: 9 });
    doc.getMap('ubicaciones').set('s-1', { id: 's-1', nombre: 'Percha Principal', activa: true });
    const opsDoc = new window.Y.Doc();
    const hechosMap = doc.getMap('hechos_financieros');
    const opsMap = opsDoc.getMap('eventos');

    // Mirror conectarHechos local->Y.Map bridge
    window.addEventListener('oc-hecho-local', (ev) => {
      const h = ev && ev.detail;
      if (h && h.id && !hechosMap.get(h.id)) hechosMap.set(h.id, h);
    });
    const existing = await window.AMG.Hechos.todos();
    for (const h of existing) {
      if (h && h.id && !hechosMap.get(h.id)) hechosMap.set(h.id, h);
    }

    const createProvider = ({ doc: targetDoc, params }) => {
      const listeners = new Map();
      return {
        on(ev, fn) { if (!listeners.has(ev)) listeners.set(ev, new Set()); listeners.get(ev).add(fn); },
        off(ev, fn) { listeners.get(ev)?.delete(fn); },
        async connect() {
          await params();
          targetDoc.getMap('productos').set('prod-1', { id: 'prod-1', nombre: 'Collar Plata', precio: 50, stockActual: 9 });
          targetDoc.getMap('ubicaciones').set('s-1', { id: 's-1', nombre: 'Percha Principal', activa: true });
          for (const fn of listeners.get('synced') || []) fn(true);
        },
        destroy() {}
      };
    };

    const API = {
      codigoCuaderno: LICENSE,
      deviceId,
      instanceId,
      doc,
      opsDoc,
      hechosMap,
      opsMap,
      modoCorte20Activo: false,
      coordinadorCorte20: null,
      __port2DurableFenceAvailable: true
    };
    const coord = await pilot.crearCoordinadorCorte20(doc, HEAD, {
      createProvider,
      fetch: (u, o) => window.fetch(u, o)
    });
    API.coordinadorCorte20 = coord;
    API.despacharOpComercialCertificada = (cmd) => API.coordinadorCorte20.submitCommercial(cmd);
    API.puedeDespacharOpEnLegado = (opId) => API.coordinadorCorte20.canDispatchOnLegacy(opId);
    API.traducirOpLegadoAComando20 = (op) => {
      if (op && op.tipo === 'abono' && op.payload && /^customer-payment:/.test(op.opId)) {
        return {
          license: LICENSE,
          opId: op.opId,
          kind: 'credit.customer.payment.record',
          clienteId: op.payload.clienteId,
          amountCents: op.payload.amountCents
        };
      }
      return null;
    };

    const publicarOpLocal = new Function('API', publicarOpLocalBody + '\nreturn publicarOpLocal;')(API);
    window.OCSyncEmit = (tipo, payload) => {
      const op = {
        opId: payload.opId,
        tipo,
        deviceId,
        _salaOrigen: LICENSE,
        payload
      };
      window.__EMITTED_OPS.push(op);
      publicarOpLocal(op);
      return true;
    };

    const abonarRouteFn = new Function(
      'window', 'path', 'opts', 'body', 'clientes', 'ventas', 'movimientos', '_rolLocal', 'mov', '_vistaCarteraConVinculos', 'uuid', 'J',
      `return (async () => {\n${abonarRouteBody}\n})();`
    );

    window.__HARNESS = {
      API,
      coord,
      publicarOpLocal,
      exportYjsUpdate() {
        return Array.from(window.Y.encodeStateAsUpdate(doc));
      },
      async importYjsUpdate(bytes) {
        window.Y.applyUpdate(doc, new Uint8Array(bytes), 'remote');
        const toImport = [];
        hechosMap.forEach((h) => { if (h && h.id) toImport.push(h); });
        for (const h of toImport) {
          await window.AMG.Hechos.importarRemoto(h);
        }
      },
      async postAbonar(body) {
        return abonarRouteFn(
          window,
          '/api/clientes/c1/abonar',
          { method: 'POST' },
          body,
          [{ id: 'c1', nombre: 'Belén Test Client' }],
          window.__VENTAS,
          window.__MOVIMIENTOS,
          () => 'dueno',
          (tipo, detalle) => window.__MOVIMIENTOS.push({ tipo, detalle }),
          async (_cid, info) => info,
          () => 'uuidfallback1234',
          (payload, status = 200) => ({ status, payload })
        );
      },
      async paritySnapshot() {
        const hs = await window.AMG.Hechos.todos();
        const cartera = await window.AMG.Cartera.saldoDeCliente('c1', window.__VENTAS);
        const plan = await window.AMG.PlanPagos.estadoDelPlan('c1', Date.now() + 86400000);
        const cajaFacts = hs.filter((h) => /^caja_chica_/.test(h.tipo || '')).length;
        // Dashboard exact Money Received formula (cash sales + unique non-conflicting cartera_abono)
        let cashSalesCents = 0;
        for (const v of window.__VENTAS) {
          if (v.formaPago !== 'fiado') cashSalesCents += Math.round(v.precioUnit * v.cantidad * 100);
        }
        const seenOps = new Set();
        let abonosCents = 0;
        for (const h of hs) {
          if (h.tipo !== 'cartera_abono') continue;
          const d = (h.datos && h.datos.payload) ? h.datos.payload : (h.datos || {});
          const k = d.opId ? 'op:' + d.opId : 'fact:' + h.id;
          if (seenOps.has(k)) continue;
          seenOps.add(k);
          abonosCents += Math.round(Number(d.monto) * 100);
        }
        const commTotal = window.__VENTAS.reduce((s, v) => s + (v.reparto || []).reduce((a, r) => a + r.monto, 0), 0);
        return {
          saldo: cartera.saldo,
          saldoProvisional: cartera.saldoProvisional,
          integridadOk: cartera.integridad.ok,
          abonoCount: cartera.movimientos.filter((m) => m.tipo === 'abono').length,
          planPaid: plan.abonadoDesdeElPlan,
          planDiff: plan.diferencia,
          planEstado: plan.estado,
          cajaFacts,
          dashboardMoneyReceived: (cashSalesCents + abonosCents) / 100,
          stockActual: window.__PRODUCTOS[0].stockActual,
          commissionsTotal: commTotal,
          opsMapKeys: Array.from(opsMap.keys()).sort(),
          emittedCount: window.__EMITTED_OPS.length,
          movimientosCount: window.__MOVIMIENTOS.length
        };
      }
    };
  }, { ROOM, LICENSE, HEAD, deviceId, instanceId, publicarOpLocalBody, abonarRouteBody });

  return page;
}

for (const [engineName, engine] of Object.entries({ chromium, webkit })) {
  test(`${engineName}: real Y.Doc + independent native IDB A -> B -> A custody fence, offline graceful degradation & 6-module parity`, { timeout: 120000 }, async () => {
    let browser;
    try {
      browser = await engine.launch();
      const ctxA = await browser.newContext();
      const ctxB = await browser.newContext();

      let pageA = await openDevicePage(ctxA, { deviceLabel: 'A', instanceId: 'synthetic-dev-A', deviceId: 'dev-A' });
      let pageB = await openDevicePage(ctxB, { deviceLabel: 'B', instanceId: 'synthetic-dev-B', deviceId: 'dev-B' });

      // Seed $35 debt and active $35 payment plan on A, sync to B via real Y.Doc binary update
      await pageA.evaluate(async () => {
        await AMG.Cartera.registrarMovimiento('c1', 'cargo', 35, 'Fiado inicial', { opId: 'syn-debt-35' });
        await AMG.PlanPagos.crearPlan('c1', { montoTotal: 35, numCuotas: 1, primerVencimiento: Date.now() - 86400000, frecuencia: 'mensual' });
      });
      const seedUpdate = await pageA.evaluate(() => window.__HARNESS.exportYjsUpdate());
      await pageB.evaluate((u) => window.__HARNESS.importYjsUpdate(u), seedUpdate);

      // Step 1: Device A activates 2.0, submits $10 payment ("customer-payment:aba-yjs-0001") -> HTTP 503 latches same-do-only, then A fails back to legacy!
      const stepA = await pageA.evaluate(async () => {
        const H = window.__HARNESS;
        const act = await H.coord.activate20();
        H.API.modoCorte20Activo = true;
        const res = await H.postAbonar({ monto: 10, motivo: 'Abono A', opId: 'customer-payment:aba-yjs-0001' });
        await new Promise((r) => setTimeout(r, 80));
        H.API.modoCorte20Activo = false;
        await H.coord.failbackToLegacy('network-outage');
        const canLegacyA = await H.coord.canDispatchOnLegacy('customer-payment:aba-yjs-0001');
        return {
          activated: act.ok,
          actDetail: act,
          status: res.status,
          movimientoId: res.payload.movimientoId,
          canLegacyA,
          opsMapA: Array.from(H.API.opsMap.keys())
        };
      });
      assert.equal(stepA.activated, true, JSON.stringify(stepA.actDetail));
      assert.equal(stepA.status, 200);
      assert.equal(stepA.canLegacyA, false, 'Device A durable 2.0 store latched opId');
      assert.deepEqual(stepA.opsMapA, [], 'Device A never published latched opId onto legacy opsMap');

      // Step 2: Sync Y.Doc (hechos_financieros) A -> B. B has EMPTY 2.0 typed-ops store!
      const updateAtoB = await pageA.evaluate(() => window.__HARNESS.exportYjsUpdate());
      await pageB.evaluate((u) => window.__HARNESS.importYjsUpdate(u), updateAtoB);

      const stepBReplay = await pageB.evaluate(async (movIdA) => {
        const H = window.__HARNESS;
        const localCanLegacyBefore = await H.coord.canDispatchOnLegacy('customer-payment:aba-yjs-0001');
        // 2a: Legitimate /api/clientes/c1/abonar replay on B with A's opId
        const replayRes = await H.postAbonar({ monto: 10, motivo: 'Abono A', opId: 'customer-payment:aba-yjs-0001' });
        // 2b: Direct publicarOpLocal attempts on B (foreign deviceId AND forged local deviceId)
        H.publicarOpLocal({
          opId: 'customer-payment:aba-yjs-0001',
          tipo: 'abono',
          deviceId: 'dev-A',
          _salaOrigen: 'F123-SYNT-ABA001',
          payload: { clienteId: 'c1', monto: 10, amountCents: 1000, movimientoId: movIdA, opId: 'customer-payment:aba-yjs-0001' }
        });
        H.publicarOpLocal({
          opId: 'customer-payment:aba-yjs-0001',
          tipo: 'abono',
          deviceId: 'dev-B',
          _salaOrigen: 'F123-SYNT-ABA001',
          payload: { clienteId: 'c1', monto: 10, amountCents: 1000, movimientoId: movIdA, opId: 'customer-payment:aba-yjs-0001' }
        });
        await new Promise((r) => setTimeout(r, 80));
        return {
          localCanLegacyBefore,
          replayStatus: replayRes.status,
          replayMovId: replayRes.payload.movimientoId,
          emittedCountB: window.__EMITTED_OPS.length,
          movimientosCountB: window.__MOVIMIENTOS.length,
          opsMapB: Array.from(H.API.opsMap.keys())
        };
      }, stepA.movimientoId);

      assert.equal(stepBReplay.localCanLegacyBefore, true, 'proves B had empty local 2.0 typed-ops store');
      assert.equal(stepBReplay.replayStatus, 200, 'Graceful Degradation: idempotent 200 OK on B');
      assert.equal(stepBReplay.replayMovId, stepA.movimientoId, 'reuses A original receipt without creating a second');
      assert.equal(stepBReplay.emittedCountB, 0, 'B did NOT re-emit A payment via OCSyncEmit');
      assert.equal(stepBReplay.movimientosCountB, 0, 'B did NOT log duplicate local activity');
      assert.deepEqual(stepBReplay.opsMapB, [], 'A latched opId NEVER leaked into B legacy opsMap');

      // Step 3: Graceful Degradation offline on B — brand-new $5 offline payment succeeds immediately!
      const stepBFresh = await pageB.evaluate(async () => {
        const H = window.__HARNESS;
        const freshRes = await H.postAbonar({ monto: 5, motivo: 'Abono offline B', opId: 'customer-payment:fresh-B-0002' });
        await new Promise((r) => setTimeout(r, 80));
        return {
          status: freshRes.status,
          opsMapB: Array.from(H.API.opsMap.keys()),
          emittedCountB: window.__EMITTED_OPS.length
        };
      });
      assert.equal(stepBFresh.status, 200);
      assert.deepEqual(stepBFresh.opsMapB, ['customer-payment:fresh-B-0002'], 'brand-new offline payment on B publishes cleanly');
      assert.equal(stepBFresh.emittedCountB, 1);

      // Step 4: Sync Y.Doc B -> A, then cold-close & reopen BOTH A and B from native IndexedDB!
      const updateBtoA = await pageB.evaluate(() => window.__HARNESS.exportYjsUpdate());
      await pageA.evaluate((u) => window.__HARNESS.importYjsUpdate(u), updateBtoA);

      await pageA.close();
      await pageB.close();
      pageA = await openDevicePage(ctxA, { deviceLabel: 'A-reloaded', instanceId: 'synthetic-dev-A', deviceId: 'dev-A' });
      pageB = await openDevicePage(ctxB, { deviceLabel: 'B-reloaded', instanceId: 'synthetic-dev-B', deviceId: 'dev-B' });

      const [snapA, snapB, canLegacyAReloaded] = await Promise.all([
        pageA.evaluate(() => window.__HARNESS.paritySnapshot()),
        pageB.evaluate(() => window.__HARNESS.paritySnapshot()),
        pageA.evaluate(() => window.__HARNESS.coord.canDispatchOnLegacy('customer-payment:aba-yjs-0001'))
      ]);

      assert.equal(canLegacyAReloaded, false, 'Device A durable 2.0 latch survived cold reload');
      for (const [label, snap] of [['Device A', snapA], ['Device B', snapB]]) {
        assert.equal(snap.saldo, -20, `${engineName} ${label}: Cartera balance -$20.00`);
        assert.equal(snap.saldoProvisional, false, `${engineName} ${label}: non-provisional`);
        assert.equal(snap.integridadOk, true, `${engineName} ${label}: hash chain valid`);
        assert.equal(snap.abonoCount, 2, `${engineName} ${label}: exact 2 abono movements ($10 + $5)`);
        assert.equal(snap.planPaid, 15, `${engineName} ${label}: PlanPagos paid $15.00`);
        assert.equal(snap.planDiff, -20, `${engineName} ${label}: PlanPagos diff -$20.00`);
        assert.equal(snap.planEstado, 'atrasado', `${engineName} ${label}: PlanPagos state behind`);
        assert.equal(snap.cajaFacts, 0, `${engineName} ${label}: Caja untouched`);
        assert.equal(snap.dashboardMoneyReceived, 65, `${engineName} ${label}: Dashboard $50 cash + $15 abonos = $65.00`);
        assert.equal(snap.stockActual, 9, `${engineName} ${label}: Stock untouched at 9`);
        assert.equal(snap.commissionsTotal, 20, `${engineName} ${label}: Commissions untouched at $20.00`);
      }

      await ctxA.close();
      await ctxB.close();
    } finally {
      if (browser) await browser.close();
    }
  });
}
