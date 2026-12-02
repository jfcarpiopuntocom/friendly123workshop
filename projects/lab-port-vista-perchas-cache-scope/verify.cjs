'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const [baselineFile, candidateFile] = process.argv.slice(2);
assert.ok(baselineFile && candidateFile, 'Usage: node verify.cjs <baseline-vista-perchas.js> <candidate-vista-perchas.js>');

const beforeSrc = fs.readFileSync(baselineFile, 'utf8');
const afterSrc = fs.readFileSync(candidateFile, 'utf8');

function makeCheckpointHarness(src) {
  const a = src.indexOf('  async function historialFotosCheckpointsExacto()');
  const b = src.indexOf('  function photoVaultDiagnosticoHabilitado()', a);
  assert.ok(a >= 0 && b > a, 'checkpoint function slice not found');
  let namespace = 'tenant', book = 'A', hashCalls = 0, wait = null, throwIdentity = false;
  const storage = new Map();
  const key = (ns, id) => 'f123_caja_snapshots::' + encodeURIComponent(JSON.stringify([ns, id]));
  const window = {
    OCTienda: {
      cuadernoId: () => {
        if (throwIdentity) throw new Error('identity unavailable');
        return book;
      }
    },
    OCSecure: {
      hashTexto: async (raw) => {
        hashCalls++;
        if (wait) { const p = wait; wait = null; await p; }
        return raw;
      }
    }
  };
  const localStorage = {
    getItem: (k) => k === 'f123_tienda_activa' ? namespace : (storage.get(k) || null)
  };
  const api = new Function(
    'window', 'localStorage',
    'let _historialFotosCheckpointsPromise = null;\n' + src.slice(a, b) +
    '\nreturn { read: historialFotosCheckpointsExacto, invalidate: () => { _historialFotosCheckpointsPromise = null; } };'
  )(window, localStorage);

  function seed(ns, id, ubicaciones, opts = {}) {
    const valid = opts.valid !== false;
    const confirmed = opts.confirmed !== false;
    const complete = opts.complete !== false;
    const rows = Array.isArray(ubicaciones) ? ubicaciones : [{ id: 'shared', fotoHash: ubicaciones }];
    const contenido = JSON.stringify({
      datos: {
        instanceId: opts.book || id,
        _recuperacion: { confirmado: confirmed, completo: complete, namespace: opts.tenant || ns, notebookId: opts.book || id },
        ubicaciones: rows,
        productos: [{ id: 'shared', fotoHash: 'product-photo-never-shelf' }]
      }
    });
    const listKey = opts.legacy ? 'f123_caja_snapshots' : key(ns, id);
    const prev = JSON.parse(storage.get(listKey) || '[]');
    prev.push({ contenido, checksum: valid ? contenido : 'corrupt-checksum' });
    storage.set(listKey, JSON.stringify(prev));
  }

  return {
    ...api,
    seed,
    switchTo: (ns, id) => { namespace = ns; book = id; },
    failIdentity: (v) => { throwIdentity = v; },
    calls: () => hashCalls,
    hold: () => { let release; wait = new Promise((r) => { release = r; }); return release; }
  };
}

function makeHistoryHashes(src) {
  const a = src.indexOf('historyHashes: async (id) => {');
  const b = src.indexOf('readPerId: async (id) => {', a);
  assert.ok(a >= 0 && b > a, 'historyHashes slice not found');
  return (hist, histCheckpoints) => new Function(
    'hist', 'histCheckpoints',
    'return ({' + src.slice(a, b).trim().replace(/,$/, '') + '}).historyHashes'
  )(hist, histCheckpoints);
}

const plain = (x) => JSON.parse(JSON.stringify(x));
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

test('RED->GREEN: notebook switch leaks old checkpoint photo in baseline, isolated in candidate', async () => {
  const oldH = makeCheckpointHarness(beforeSrc);
  const newH = makeCheckpointHarness(afterSrc);
  for (const h of [oldH, newH]) {
    h.seed('tenant', 'A', 'photo-A');
    h.seed('tenant', 'B', 'photo-B');
  }
  assert.deepEqual(plain(await oldH.read()), { shared: ['photo-A'] });
  oldH.switchTo('tenant', 'B');
  assert.deepEqual(plain(await oldH.read()), { shared: ['photo-A'] }, 'baseline RED: leaks notebook A cache into B');

  assert.deepEqual(plain(await newH.read()), { shared: ['photo-A'] });
  newH.switchTo('tenant', 'B');
  assert.deepEqual(plain(await newH.read()), { shared: ['photo-B'] }, 'candidate GREEN: reads notebook B evidence');
});

test('Namespace isolation, late-result discard, invalidation, ABA and missing identity', async () => {
  const h = makeCheckpointHarness(afterSrc);
  h.seed('tenant', 'A', 'hash-tA');
  h.seed('other', 'A', 'hash-oA');
  h.seed('tenant', 'B', 'hash-tB');

  // Same notebook ID in different namespace
  assert.deepEqual(plain(await h.read()), { shared: ['hash-tA'] });
  h.switchTo('other', 'A');
  assert.deepEqual(plain(await h.read()), { shared: ['hash-oA'] });

  // Late response discarded after switch before & after new read
  h.switchTo('tenant', 'A');
  h.invalidate();
  let release = h.hold();
  let pending = h.read();
  h.switchTo('tenant', 'B');
  const current = await h.read();
  release();
  assert.deepEqual(plain(current), { shared: ['hash-tB'] });
  assert.deepEqual(plain(await pending), {});

  // Late response discarded after explicit invalidation
  h.switchTo('tenant', 'A');
  h.invalidate();
  release = h.hold();
  pending = h.read();
  h.invalidate();
  release();
  assert.deepEqual(plain(await pending), {});

  // Coalescing concurrent calls in same context
  const callsBefore = h.calls();
  h.switchTo('tenant', 'A');
  h.invalidate();
  release = h.hold();
  const [p1, p2] = [h.read(), h.read()];
  release();
  assert.deepEqual(plain(await p1), { shared: ['hash-tA'] });
  assert.deepEqual(plain(await p2), { shared: ['hash-tA'] });
  assert.equal(h.calls() - callsBefore, 1, 'concurrent same-scope calls must coalesce');

  // Missing or throwing notebook identity returns {} and clears cache
  h.switchTo('tenant', '');
  assert.deepEqual(plain(await h.read()), {});
  h.switchTo('tenant', 'A');
  h.failIdentity(true);
  assert.deepEqual(plain(await h.read()), {});
  h.failIdentity(false);
  assert.deepEqual(plain(await h.read()), { shared: ['hash-tA'] });
});

test('RED->GREEN: prototype keys (constructor, __proto__, toString) cannot poison checkpoints or historyHashes', async () => {
  const oldH = makeCheckpointHarness(beforeSrc);
  const newH = makeCheckpointHarness(afterSrc);
  const rows = [{ id: 'normal', fotoHash: 'good' }, { id: 'constructor', fotoHash: 'historic' }, { id: '__proto__', fotoHash: 'proto-h' }];
  oldH.seed('tenant', 'A', rows);
  newH.seed('tenant', 'A', rows);

  // Baseline fails on constructor (out['constructor'] is Function, .indexOf throws inside async -> caught -> {})
  const oldRes = await oldH.read();
  assert.deepEqual(plain(oldRes), {}, 'baseline RED: constructor key crashes checkpoint loop and erases sibling shelves');

  const newRes = await newH.read();
  assert.deepEqual(newRes.normal, ['good']);
  assert.ok(own(newRes, 'constructor'));
  assert.deepEqual(newRes.constructor, ['historic']);
  assert.ok(own(newRes, '__proto__'));
  assert.deepEqual(newRes['__proto__'], ['proto-h']);

  const oldHist = makeHistoryHashes(beforeSrc);
  const newHist = makeHistoryHashes(afterSrc);
  const protoKeys = ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf'];
  for (const id of protoKeys) {
    // Baseline crashes because Object.prototype[id] is a function without .slice
    await assert.rejects(() => oldHist({}, {})(id));
    assert.deepEqual(await newHist({}, {})(id), []);
    const inherited = Object.create({ [id]: ['foreign'] });
    assert.deepEqual(await newHist(inherited, {})(id), []);
    Object.defineProperty(inherited, id, { value: ['exact', 'earlier'], enumerable: true });
    const cpObj = Object.create(null);
    cpObj[id] = ['exact', 'check'];
    assert.deepEqual(await newHist(inherited, cpObj)(id), ['earlier', 'exact', 'check']);
  }
});

test('500 random scope switches + 300 ordinary parity histories match baseline exactly', async () => {
  const h = makeCheckpointHarness(afterSrc);
  let seed = 956;
  const rnd = (n) => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
  const scopes = [['t1', 'A'], ['t1', 'B'], ['t2', 'A'], ['t2', 'B'], ['', 'constructor'], ['t1', '__proto__']];
  scopes.forEach(([ns, id], i) => h.seed(ns, id, 'h-' + i));
  let last = -1, expectedCalls = 0;
  for (let i = 0; i < 500; i++) {
    const k = rnd(scopes.length);
    h.switchTo(scopes[k][0], scopes[k][1]);
    if (k !== last) expectedCalls++;
    last = k;
    assert.deepEqual(plain(await h.read()), { shared: ['h-' + k] }, 'step ' + i);
  }
  assert.equal(h.calls(), expectedCalls);

  // Ordinary single-context parity with baseline
  for (let i = 0; i < 300; i++) {
    const a = makeCheckpointHarness(beforeSrc);
    const b = makeCheckpointHarness(afterSrc);
    for (const x of [a, b]) {
      x.seed('tenant', 'A', [{ id: 's1', fotoHash: 'h' + i }, { id: 's2', fotoHash: 'h' + (i % 4) }]);
      x.seed('tenant', 'A', [{ id: 's1', fotoHash: 'newer-' + i }]);
      x.seed('tenant', 'A', [{ id: 's1', fotoHash: 'foreign' }], { tenant: 'other' });
      x.seed('tenant', 'A', [{ id: 's1', fotoHash: 'corrupt' }], { valid: false });
    }
    assert.deepEqual(plain(await b.read()), plain(await a.read()));
    assert.equal(b.calls(), a.calls());
  }
});
