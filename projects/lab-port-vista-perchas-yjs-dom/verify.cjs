'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const [baselineFile, candidateFile] = process.argv.slice(2);
assert.ok(baselineFile && candidateFile, 'Usage: node verify.cjs <baseline-vista-perchas.js> <candidate-vista-perchas.js>');

const beforeSrc = fs.readFileSync(baselineFile, 'utf8');
const afterSrc = fs.readFileSync(candidateFile, 'utf8');

function fixture(src) {
  const a = src.indexOf('  async function historialFotosExacto()');
  const b = src.indexOf('  async function historialFotosCheckpointsExacto()', a);
  assert.ok(a >= 0 && b > a, 'historialFotosExacto slice not found');
  let license = 'A', book = 'A', ns = 'tenant', calls = 0, hold = null, fail = false;
  const makeProvider = (id) => ({
    codigoCuaderno: id,
    doc: {},
    idb: {},
    roomId: 'room-' + id,
    async historialFotosPorPercha() {
      calls++;
      const hash = this.doc.hash || this.codigoCuaderno;
      if (hold) { const h = hold; hold = null; await h; }
      return { shared: [hash] };
    }
  });
  const window = {
    OCYjs: makeProvider('A'),
    OCTienda: {
      licenciaActual: () => { if (fail) throw new Error('identity'); return license; },
      cuadernoId: () => book
    }
  };
  const localStorage = { getItem: () => ns };
  const api = new Function(
    'window', 'localStorage',
    'let _historialFotosExactoPromise = null;\n' + src.slice(a, b) +
    '\nreturn { read: historialFotosExacto, invalidate: () => { _historialFotosExactoPromise = null; } };'
  )(window, localStorage);
  return {
    ...api,
    window,
    calls: () => calls,
    switchTo: (id) => { license = book = id; window.OCYjs = makeProvider(id); },
    setLicense: (v) => { license = v; },
    setBook: (v) => { book = v; },
    setNamespace: (v) => { ns = v; },
    fail: (v) => { fail = v; },
    hold: () => { let release; hold = new Promise((r) => { release = r; }); return release; }
  };
}

const tick = () => Promise.resolve();

test('RED->GREEN: Yjs history cache leaks previous notebook in baseline, follows replacement in candidate', async () => {
  const oldF = fixture(beforeSrc);
  const newF = fixture(afterSrc);
  assert.deepEqual(await oldF.read(), { shared: ['A'] });
  oldF.switchTo('B');
  assert.deepEqual(await oldF.read(), { shared: ['A'] }, 'baseline RED: leaks old provider history into B');

  assert.deepEqual(await newF.read(), { shared: ['A'] });
  newF.switchTo('B');
  assert.deepEqual(await newF.read(), { shared: ['B'] }, 'candidate GREEN: reads new provider history');
});

test('Same provider with replaced doc, idb, room, function, notebook or namespace invalidates cache', async () => {
  const f = fixture(afterSrc);
  await f.read();
  const y = f.window.OCYjs;
  y.doc = { hash: 'new-doc' };
  assert.deepEqual(await f.read(), { shared: ['new-doc'] });
  y.idb = {}; await f.read();
  y.roomId = 'new-room'; await f.read();
  f.setBook('new-book'); await f.read();
  f.setNamespace('new-namespace'); await f.read();
  y.historialFotosPorPercha = async () => ({ shared: ['new-function'] });
  assert.deepEqual(await f.read(), { shared: ['new-function'] });
  assert.equal(f.calls(), 6);
});

test('Stale license, destroyed doc and unavailable identity fail closed without source reads', async () => {
  const f = fixture(afterSrc);
  await f.read();
  f.setLicense('B'); assert.deepEqual(await f.read(), {}); assert.equal(f.calls(), 1);
  f.setLicense('A'); f.window.OCYjs.doc.isDestroyed = true; assert.deepEqual(await f.read(), {}); assert.equal(f.calls(), 1);
  f.window.OCYjs.doc.isDestroyed = false; f.fail(true); assert.deepEqual(await f.read(), {}); assert.equal(f.calls(), 1);
  f.fail(false); assert.deepEqual(await f.read(), { shared: ['A'] }); assert.equal(f.calls(), 2);
});

test('Late old history is rejected after source switch, invalidation and ABA; coalescing & cancelled read work', async () => {
  const f = fixture(afterSrc);
  let release = f.hold(), p = f.read();
  await tick();
  f.switchTo('B');
  assert.deepEqual(await f.read(), { shared: ['B'] });
  release();
  assert.deepEqual(await p, {});

  f.switchTo('A');
  release = f.hold(); p = f.read();
  await tick();
  f.invalidate();
  release();
  assert.deepEqual(await p, {});

  release = f.hold(); p = f.read();
  await tick();
  const y = f.window.OCYjs;
  f.switchTo('B');
  await f.read();
  f.switchTo('A');
  f.window.OCYjs = y;
  assert.deepEqual(await f.read(), { shared: ['A'] });
  release();
  assert.deepEqual(await p, {});

  // Cancelled queued read never calls provider; same-context calls coalesce
  const f2 = fixture(afterSrc);
  let q0 = f2.read();
  f2.invalidate();
  assert.deepEqual(await q0, {});
  assert.equal(f2.calls(), 0);
  const rel2 = f2.hold();
  const p1 = f2.read(), p2 = f2.read();
  await tick();
  assert.equal(f2.calls(), 1);
  rel2();
  assert.deepEqual(await p1, { shared: ['A'] });
  assert.deepEqual(await p2, { shared: ['A'] });
  assert.equal(f2.calls(), 1);
});

test('500 generated transitions + legacy source without OCTienda + ordinary parity with baseline', async () => {
  const f = fixture(afterSrc);
  let seed = 958, last = '', expected = 0;
  const rnd = (n) => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
  const contexts = ['A', 'B', 'C', 'A|B', 'CONSTRUCTOR', '__PROTO__'];
  for (let i = 0; i < 500; i++) {
    const id = contexts[rnd(contexts.length)];
    if (id !== last) { f.switchTo(id); expected++; last = id; }
    assert.deepEqual(await f.read(), { shared: [id] }, 'step ' + i);
  }
  assert.equal(f.calls(), expected);

  // Legacy source without OCTienda retains coalescence and `this` binding
  const leg = fixture(afterSrc);
  delete leg.window.OCTienda;
  delete leg.window.OCYjs.codigoCuaderno;
  leg.window.OCYjs.doc.hash = 'legacy';
  assert.deepEqual(await leg.read(), { shared: ['legacy'] });
  assert.deepEqual(await leg.read(), { shared: ['legacy'] });
  assert.equal(leg.calls(), 1);

  // Restricted storage (e.g. opaque origin / Safari private SecurityError on localStorage) must not disable Yjs history
  const aIdx = afterSrc.indexOf('  async function historialFotosExacto()');
  const bIdx = afterSrc.indexOf('  async function historialFotosCheckpointsExacto()', aIdx);
  const secWin = { OCYjs: { async historialFotosPorPercha() { return { u1: ['orphan-hash'] }; } } };
  const throwingLS = { getItem() { throw new Error('SecurityError: Access is denied'); } };
  const readSec = new Function('window', 'localStorage', 'let _historialFotosExactoPromise=null;\n' + afterSrc.slice(aIdx, bIdx) + '\nreturn historialFotosExacto;')(secWin, throwingLS);
  assert.deepEqual(await readSec(), { u1: ['orphan-hash'] });

  // Ordinary stable source matches baseline
  const a = fixture(beforeSrc), b = fixture(afterSrc);
  for (let i = 0; i < 20; i++) assert.deepEqual(await a.read(), await b.read());
  assert.equal(a.calls(), b.calls());
});
