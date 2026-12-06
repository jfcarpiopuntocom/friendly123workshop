'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  transformSyncYjs,
  transformMockBackend
} = require('./apply-cross-store-custody.cjs');

assert.ok(process.env.PRODUCT_DIR, 'PRODUCT_DIR must point to exact isolated product checkout');
const root = path.resolve(process.env.PRODUCT_DIR);

const base = {
  syncYjs: fs.readFileSync(path.join(root, 'docs/sync-yjs.js'), 'utf8'),
  mockBackend: fs.readFileSync(path.join(root, 'docs/mock-backend.js'), 'utf8')
};

const cand = {
  syncYjs: transformSyncYjs(base.syncYjs),
  mockBackend: transformMockBackend(base.mockBackend)
};

function bindPublicarOpLocal(syncSrc, API, win = null) {
  const i = syncSrc.indexOf('  function publicarOpLocal(op) {');
  const j = syncSrc.indexOf('  var _tOps =', i);
  assert.ok(i >= 0 && j > i, 'publicarOpLocal slice bounds');
  if (win) {
    return new Function('API', 'window', syncSrc.slice(i, j) + '\nreturn publicarOpLocal;')(API, win);
  }
  return new Function('API', syncSrc.slice(i, j) + '\nreturn publicarOpLocal;')(API);
}

function extractAbonarRouteSnippet(backendSrc) {
  const start = backendSrc.indexOf('      const mCliFiar = path.match(/^\\/api\\/clientes\\/([^/]+)\\/(fiar|abonar)$/);');
  const end = backendSrc.indexOf('      // POST /api/clientes/:id/despedir', start);
  assert.ok(start > 0 && end > start, '/abonar route bounds');
  return backendSrc.slice(start, end);
}

async function runAbonarRoute(backendSrc, { clienteId = 'c1', body, localInstanceId, existingFacts, localMovimientos = [] }) {
  const routeCode = extractAbonarRouteSnippet(backendSrc);
  const emitted = [];
  const facts = existingFacts.slice();
  const movimientos = localMovimientos.slice();

  const window = {
    OCAuth: { rolActual: () => 'dueno' },
    AMG: {
      Hechos: {
        todos: async () => facts.slice(),
        instanceId: () => localInstanceId
      },
      Cartera: {
        registrarMovimiento: async (cid, tipo, monto, motivo, relacion) => {
          const found = relacion && relacion.opId && facts.find((h) => h.datos && h.datos.opId === relacion.opId);
          if (found) return found;
          const created = {
            id: localInstanceId + '-' + (facts.length + 1),
            instanceId: localInstanceId,
            tipo: tipo === 'cargo' ? 'cartera_cargo' : 'cartera_abono',
            ts: Date.now(),
            datos: { clienteId: cid, monto, motivo, ...(relacion || {}) }
          };
          facts.push(created);
          return created;
        },
        saldoDeCliente: async () => ({ saldo: -25, movimientos: [], integridad: { ok: true } })
      }
    },
    OCSyncEmit: (tipo, payload) => {
      emitted.push({ tipo, payload });
      return true;
    }
  };

  const fn = new Function(
    'window', 'path', 'opts', 'body', 'clientes', 'ventas', 'movimientos', '_rolLocal', 'mov', '_vistaCarteraConVinculos', 'uuid', 'J',
    `return (async () => {\n${routeCode}\n})();`
  );

  const res = await fn(
    window,
    `/api/clientes/${clienteId}/abonar`,
    { method: 'POST' },
    body,
    [{ id: 'c1', nombre: 'Client 1' }],
    [],
    movimientos,
    () => 'dueno',
    (tipo, detalle) => movimientos.push({ tipo, detalle }),
    async (_cid, info) => info,
    () => 'fallbackuuid1234',
    (payload, status = 200) => ({ status, payload })
  );

  return { res, emitted, facts, movimientos };
}

test('1. RED -> GREEN (mock-backend legitimate B route): replaying A synced receipt on B returns 200 OK without re-emitting OCSyncEmit or duplicating movimientos', async () => {
  const receiptFromA = {
    id: 'dev-A-1',
    instanceId: 'dev-A',
    tipo: 'cartera_abono',
    ts: Date.now() - 2000,
    datos: { clienteId: 'c1', monto: 10, motivo: 'Abono', opId: 'customer-payment:latched-A-001' }
  };

  const red = await runAbonarRoute(base.mockBackend, {
    body: { monto: 10, motivo: 'Abono', opId: 'customer-payment:latched-A-001' },
    localInstanceId: 'dev-B',
    existingFacts: [receiptFromA]
  });
  assert.equal(red.res.status, 200);
  assert.equal(red.emitted.length, 1, 'baseline bug confirmed: B re-emits A payment onto legacy sync');
  assert.equal(red.movimientos.length, 1, 'baseline bug confirmed: B logs duplicate local cartera-abono activity');

  const greenReplay = await runAbonarRoute(cand.mockBackend, {
    body: { monto: 10, motivo: 'Abono', opId: 'customer-payment:latched-A-001' },
    localInstanceId: 'dev-B',
    existingFacts: [receiptFromA]
  });
  assert.equal(greenReplay.res.status, 200);
  assert.equal(greenReplay.res.payload.movimientoId, 'dev-A-1');
  assert.equal(greenReplay.emitted.length, 0, 'B never re-emits A receipt onto legacy sync');
  assert.equal(greenReplay.movimientos.length, 0, 'B does not duplicate local activity row for remote receipt');
  assert.equal(greenReplay.facts.length, 1, 'still one immutable receipt');

  const greenFreshB = await runAbonarRoute(cand.mockBackend, {
    body: { monto: 15, motivo: 'Nuevo offline B', opId: 'customer-payment:fresh-B-002' },
    localInstanceId: 'dev-B',
    existingFacts: [receiptFromA]
  });
  assert.equal(greenFreshB.res.status, 200);
  assert.equal(greenFreshB.emitted.length, 1, 'brand-new offline payment on B emits normally');
  assert.equal(greenFreshB.emitted[0].payload.opId, 'customer-payment:fresh-B-002');
  assert.equal(greenFreshB.movimientos.length, 1);
  assert.equal(greenFreshB.facts.length, 2);
});

test('2. RED -> GREEN (publicarOpLocal provenance & CRDT hechosMap custody): Device B rejects foreign deviceId, foreign shop, and foreign-authored hechosMap abonos', async () => {
  const opFromA = {
    opId: 'customer-payment:cross-store-001',
    tipo: 'abono',
    deviceId: 'device-A',
    _salaOrigen: 'F123-SHOP-MAIN',
    payload: { clienteId: 'c1', monto: 10, amountCents: 1000, movimientoId: 'dev-A-1', opId: 'customer-payment:cross-store-001' }
  };

  const baseApiB = {
    deviceId: 'device-B',
    instanceId: 'dev-B',
    codigoCuaderno: 'F123-SHOP-MAIN',
    opsMap: new Map(),
    hechosMap: new Map([['dev-A-1', { id: 'dev-A-1', instanceId: 'dev-A', tipo: 'cartera_abono', datos: { opId: opFromA.opId, clienteId: 'c1', monto: 10 } }]]),
    modoCorte20Activo: false,
    coordinadorCorte20: { canDispatchOnLegacy: async () => true },
    __port2DurableFenceAvailable: true
  };
  bindPublicarOpLocal(base.syncYjs, baseApiB)(opFromA);
  await new Promise((r) => setImmediate(r));
  assert.equal(baseApiB.opsMap.size, 1, 'baseline bug confirmed: B leaks A op into legacy opsMap');

  const candApiB = {
    deviceId: 'device-B',
    instanceId: 'dev-B',
    codigoCuaderno: 'F123-SHOP-MAIN',
    opsMap: new Map(),
    hechosMap: new Map([['dev-A-1', { id: 'dev-A-1', instanceId: 'dev-A', tipo: 'cartera_abono', datos: { opId: opFromA.opId, clienteId: 'c1', monto: 10 } }]]),
    modoCorte20Activo: false,
    coordinadorCorte20: { canDispatchOnLegacy: async () => true },
    __port2DurableFenceAvailable: true
  };
  const pubB = bindPublicarOpLocal(cand.syncYjs, candApiB);
  pubB(opFromA);
  await new Promise((r) => setImmediate(r));
  assert.equal(candApiB.opsMap.size, 0, 'foreign deviceId blocked on B');

  pubB({ ...opFromA, deviceId: 'device-B' });
  await new Promise((r) => setImmediate(r));
  assert.equal(candApiB.opsMap.size, 0, 'foreign-authored fact in hechosMap blocks legacy leak on B');

  pubB({ opId: 'customer-payment:wrong-shop-001', tipo: 'abono', deviceId: 'device-B', _salaOrigen: 'F123-OTHER-SHOP', payload: { clienteId: 'c1', monto: 5, amountCents: 500 } });
  await new Promise((r) => setImmediate(r));
  assert.equal(candApiB.opsMap.size, 0, 'foreign shop _salaOrigen blocked');

  const freshOpB = {
    opId: 'customer-payment:fresh-B-999',
    tipo: 'abono',
    deviceId: 'device-B',
    _salaOrigen: 'F123-SHOP-MAIN',
    payload: { clienteId: 'c1', monto: 15, amountCents: 1500, movimientoId: 'dev-B-1', opId: 'customer-payment:fresh-B-999' }
  };
  candApiB.hechosMap.set('dev-B-1', { id: 'dev-B-1', instanceId: 'dev-B', tipo: 'cartera_abono', datos: { opId: freshOpB.opId, clienteId: 'c1', monto: 15 } });
  pubB(freshOpB);
  await new Promise((r) => setImmediate(r));
  assert.equal(candApiB.opsMap.get(freshOpB.opId), freshOpB, 'legitimate local offline op on B publishes cleanly');

  const bareApi = { opsMap: new Map(), modoCorte20Activo: false };
  bindPublicarOpLocal(cand.syncYjs, bareApi)({ opId: 'bare-op-0001', tipo: 'venta', monto: 10 });
  assert.equal(bareApi.opsMap.has('bare-op-0001'), true, 'isolated VM caller without window remains 100% compatible');
});

test('3. Preserves exact C44 contract regexes in docs/mock-backend.js', () => {
  const start = cand.mockBackend.indexOf('recibo = await window.AMG.Cartera.registrarMovimiento');
  const end = cand.mockBackend.indexOf('const info = await window.AMG.Cartera.saldoDeCliente', start);
  assert.ok(start > 0 && end > start);
  const snippet = cand.mockBackend.slice(start, end);
  assert.match(snippet, /typeof window\.OCSyncEmit === ["']function["']/);
  assert.match(snippet, /window\.OCSyncEmit\(\s*["']abono["']/);
  assert.match(snippet, /amountCents\s*:\s*Math\.round\(monto\s*\*\s*100\)/);
  assert.match(snippet, /clienteId\s*:\s*c\.id/);
  assert.doesNotMatch(snippet, /receivableId\s*:/);
});
