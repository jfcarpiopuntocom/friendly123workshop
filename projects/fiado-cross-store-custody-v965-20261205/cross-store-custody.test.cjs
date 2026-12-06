'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const {
  transformSyncYjs,
  transformMockBackend,
  transformCarteraAllocationOrder
} = require('./apply-cross-store-custody.cjs');

assert.ok(process.env.PRODUCT_DIR, 'PRODUCT_DIR must point to exact isolated product checkout');
const root = path.resolve(process.env.PRODUCT_DIR);

const base = {
  syncYjs: fs.readFileSync(path.join(root, 'docs/sync-yjs.js'), 'utf8'),
  mockBackend: fs.readFileSync(path.join(root, 'docs/mock-backend.js'), 'utf8'),
  cartera: fs.readFileSync(path.join(root, 'docs/cartera.js'), 'utf8')
};

const cand = {
  syncYjs: transformSyncYjs(base.syncYjs),
  mockBackend: transformMockBackend(base.mockBackend),
  cartera: transformCarteraAllocationOrder(base.cartera)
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
  assert.equal(red.emitted.length, 1);
  assert.equal(red.movimientos.length, 1);

  const greenReplay = await runAbonarRoute(cand.mockBackend, {
    body: { monto: 10, motivo: 'Abono', opId: 'customer-payment:latched-A-001' },
    localInstanceId: 'dev-B',
    existingFacts: [receiptFromA]
  });
  assert.equal(greenReplay.res.status, 200);
  assert.equal(greenReplay.res.payload.movimientoId, 'dev-A-1');
  assert.equal(greenReplay.emitted.length, 0);
  assert.equal(greenReplay.movimientos.length, 0);
  assert.equal(greenReplay.facts.length, 1);

  const greenFreshB = await runAbonarRoute(cand.mockBackend, {
    body: { monto: 15, motivo: 'Nuevo offline B', opId: 'customer-payment:fresh-B-002' },
    localInstanceId: 'dev-B',
    existingFacts: [receiptFromA]
  });
  assert.equal(greenFreshB.res.status, 200);
  assert.equal(greenFreshB.emitted.length, 1);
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
  assert.equal(baseApiB.opsMap.size, 1);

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
  assert.equal(candApiB.opsMap.size, 0);

  pubB({ ...opFromA, deviceId: 'device-B' });
  await new Promise((r) => setImmediate(r));
  assert.equal(candApiB.opsMap.size, 0);

  pubB({ opId: 'customer-payment:wrong-shop-001', tipo: 'abono', deviceId: 'device-B', _salaOrigen: 'F123-OTHER-SHOP', payload: { clienteId: 'c1', monto: 5, amountCents: 500 } });
  await new Promise((r) => setImmediate(r));
  assert.equal(candApiB.opsMap.size, 0);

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
  assert.equal(candApiB.opsMap.get(freshOpB.opId), freshOpB);

  const bareApi = { opsMap: new Map(), modoCorte20Activo: false };
  bindPublicarOpLocal(cand.syncYjs, bareApi)({ opId: 'bare-op-0001', tipo: 'venta', monto: 10 });
  assert.equal(bareApi.opsMap.has('bare-op-0001'), true);
});

test('3. RED -> GREEN (FIADO-ALLOCATION-ORDER-01 + durable saga recovery): allocation line/key permutations never trigger false 409 or conflictos++', async () => {
  function bootCartera(carteraSrc, initialFacts) {
    const facts = initialFacts.slice();
    let failNextAllocation = false;
    const window = {
      AMG: {
        Hechos: {
          todos: async () => facts.slice(),
          verificarCadenas: async () => ({ ok: true }),
          registrar: async (tipo, datos, opciones) => {
            if (opciones && opciones.repetido) {
              const rep = opciones.repetido(facts);
              if (rep) return rep;
            }
            if (tipo === 'cartera_aplicacion' && failNextAllocation) {
              failNextAllocation = false;
              return null;
            }
            const created = {
              id: 'h-' + (facts.length + 1),
              instanceId: 'dev-1',
              tipo,
              ts: 1000 + facts.length,
              reloj: { 'dev-1': facts.length + 1 },
              datos
            };
            facts.push(created);
            return created;
          }
        }
      }
    };
    vm.runInNewContext(carteraSrc, { window, console, Date });
    return {
      Cartera: window.AMG.Cartera,
      facts,
      injectAllocationFailureOnce() { failNextAllocation = true; }
    };
  }

  const seed = [
    { id: 'cA', tipo: 'cartera_cargo', ts: 100, datos: { clienteId: 'c1', monto: 5, motivo: 'A', ventaId: 'vA' } },
    { id: 'cB', tipo: 'cartera_cargo', ts: 200, datos: { clienteId: 'c1', monto: 5, motivo: 'B', ventaId: 'vB' } },
    { id: 'ab1', tipo: 'cartera_abono', ts: 300, datos: { clienteId: 'c1', monto: 10, motivo: 'Pay', opId: 'customer-payment:alloc-1' } }
  ];

  const bBase = bootCartera(base.cartera, seed);
  await bBase.Cartera.aplicarAbono('c1', 'ab1', [{ cargoKey: 'venta:vA', monto: 5 }, { cargoKey: 'venta:vB', monto: 5 }], null, 'customer-allocation:alloc-1');
  await assert.rejects(
    () => bBase.Cartera.aplicarAbono('c1', 'ab1', [{ monto: 5, cargoKey: 'venta:vB' }, { cargoKey: 'venta:vA', monto: 5 }], null, 'customer-allocation:alloc-1'),
    (err) => err && err.status === 409
  );
  const replayFacts = bBase.facts.concat([{
    id: 'h-remote-replay',
    tipo: 'cartera_aplicacion',
    ts: 2000,
    reloj: { 'dev-2': 5 },
    datos: { clienteId: 'c1', abonoId: 'ab1', accion: 'aplicar', opId: 'customer-allocation:alloc-1', partes: [{ monto: 5, cargoKey: 'venta:vB' }, { cargoKey: 'venta:vA', monto: 5 }] }
  }]);
  const rBaseProj = bBase.Cartera.calcularSaldo(replayFacts, 'c1', null);
  assert.equal(rBaseProj.conflictosAplicacion, 1);

  const bCand = bootCartera(cand.cartera, seed.slice(0, 2));
  const payRec = await bCand.Cartera.registrarMovimiento('c1', 'abono', 10, 'Pay', { opId: 'customer-payment:alloc-1' });
  bCand.injectAllocationFailureOnce();
  await assert.rejects(
    () => bCand.Cartera.aplicarAbono('c1', payRec.id, [{ cargoKey: 'venta:vA', monto: 5 }, { cargoKey: 'venta:vB', monto: 5 }], null, 'customer-allocation:alloc-1'),
    /no se pudo confirmar la asignación/
  );
  assert.equal(bCand.Cartera.calcularSaldo(bCand.facts, 'c1', null).saldo, 0);

  const allocRec1 = await bCand.Cartera.aplicarAbono('c1', payRec.id, [{ cargoKey: 'venta:vA', monto: 5 }, { cargoKey: 'venta:vB', monto: 5 }], null, 'customer-allocation:alloc-1');
  const allocRec2 = await bCand.Cartera.aplicarAbono('c1', payRec.id, [{ monto: 5, cargoKey: 'venta:vB' }, { cargoKey: 'venta:vA', monto: 5 }], null, 'customer-allocation:alloc-1');
  assert.equal(allocRec2.id, allocRec1.id);

  const candReplayFacts = bCand.facts.concat([{
    id: 'h-remote-replay',
    tipo: 'cartera_aplicacion',
    ts: 2000,
    reloj: { 'dev-2': 5 },
    datos: { clienteId: 'c1', abonoId: payRec.id, accion: 'aplicar', opId: 'customer-allocation:alloc-1', partes: [{ monto: 5, cargoKey: 'venta:vB' }, { monto: 5, cargoKey: 'venta:vA' }] }
  }]);
  const rCandProj = bCand.Cartera.calcularSaldo(candReplayFacts, 'c1', null);
  assert.equal(rCandProj.conflictosAplicacion, 0);
  assert.equal(rCandProj.aplicacionesAceptadas.length, 2);

  await assert.rejects(
    () => bCand.Cartera.aplicarAbono('c1', payRec.id, [{ cargoKey: 'venta:vA', monto: 4 }, { cargoKey: 'venta:vB', monto: 5 }], null, 'customer-allocation:alloc-1'),
    (err) => err && err.status === 409
  );
});

test('4. Preserves exact C44 contract regexes in docs/mock-backend.js', () => {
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
