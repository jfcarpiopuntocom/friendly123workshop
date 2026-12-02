'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH ||
  path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');

const { chromium, webkit } = require('playwright');

const [baselineFile, candidateFile, browserName] = process.argv.slice(2);
assert.ok(baselineFile && candidateFile && (browserName === 'chromium' || browserName === 'webkit'),
  'Usage: node browser-native.cjs <baseline-vista-perchas.js> <candidate-vista-perchas.js> <chromium|webkit>');

function extractFunctions(src) {
  const a = src.indexOf('  async function historialFotosCheckpointsExacto()');
  const b = src.indexOf('  function photoVaultDiagnosticoHabilitado()', a);
  const c = src.indexOf('historyHashes: async (id) => {');
  const d = src.indexOf('readPerId: async (id) => {', c);
  assert.ok(a >= 0 && b > a && c >= 0 && d > c);
  return {
    checkpointFn: src.slice(a, b),
    historyFn: '{' + src.slice(c, d).trim().replace(/,$/, '') + '}'
  };
}

const oldSlice = extractFunctions(fs.readFileSync(baselineFile, 'utf8'));
const newSlice = extractFunctions(fs.readFileSync(candidateFile, 'utf8'));

async function runMode(page, slice) {
  await page.goto('https://sandbox.local/app/');
  return page.evaluate(async ({ checkpointFn, historyFn }) => {
    localStorage.clear();
    let currentBook = 'book-A';
    let holdPromise = null;
    window.OCTienda = { cuadernoId: () => currentBook };
    window.OCSecure = {
      hashTexto: async (txt) => {
        if (holdPromise) { const p = holdPromise; holdPromise = null; await p; }
        const bytes = new TextEncoder().encode(String(txt));
        const dig = await crypto.subtle.digest('SHA-256', bytes);
        return Array.from(new Uint8Array(dig)).map((b) => b.toString(16).padStart(2, '0')).join('');
      }
    };
    async function seed(ns, book, ubicaciones) {
      const contenido = JSON.stringify({
        datos: {
          instanceId: book,
          _recuperacion: { confirmado: true, completo: true, namespace: ns, notebookId: book },
          ubicaciones
        }
      });
      const checksum = await window.OCSecure.hashTexto(contenido);
      const clave = 'f123_caja_snapshots::' + encodeURIComponent(JSON.stringify([ns, book]));
      localStorage.setItem(clave, JSON.stringify([{ contenido, checksum }]));
    }

    await seed('tenant', 'book-A', [{ id: 'shelf-1', fotoHash: 'hash-A' }]);
    await seed('tenant', 'book-B', [{ id: 'shelf-1', fotoHash: 'hash-B' }, { id: 'constructor', fotoHash: 'hash-ctor' }]);

    const api = new Function(
      'let _historialFotosCheckpointsPromise = null;\n' + checkpointFn +
      '\nreturn { read: historialFotosCheckpointsExacto, invalidate: () => { _historialFotosCheckpointsPromise = null; } };'
    )();

    localStorage.setItem('f123_tienda_activa', 'tenant');
    currentBook = 'book-A';
    const resA = JSON.parse(JSON.stringify(await api.read()));

    // Switch to book-B (which also has a 'constructor' shelf id!)
    currentBook = 'book-B';
    const resB = JSON.parse(JSON.stringify(await api.read()));

    // Late-result test: hold read on book-A, switch to book-B before it resolves
    api.invalidate();
    currentBook = 'book-A';
    let release;
    holdPromise = new Promise((r) => { release = r; });
    const pendingA = api.read();
    currentBook = 'book-B';
    const pendingB = api.read();
    release();
    const freshB = JSON.parse(JSON.stringify(await pendingB));
    const lateA = JSON.parse(JSON.stringify(await pendingA));

    // historyHashes prototype key test
    let protoSafe = false;
    try {
      const hh = new Function('hist', 'histCheckpoints', 'return (' + historyFn + ').historyHashes')({}, {});
      const out = await hh('constructor');
      protoSafe = Array.isArray(out) && out.length === 0;
    } catch (_) {
      protoSafe = false;
    }

    return { resA, resB, freshB, lateA, protoSafe };
  }, slice);
}

async function main() {
  const browser = await ({ chromium, webkit })[browserName].launch({ headless: true });
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', (err) => errors.push(String(err)));
    await page.route('https://sandbox.local/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>v956</title>' })
    );

    const oldRes = await runMode(page, oldSlice);
    const newRes = await runMode(page, newSlice);

    // Baseline RED: leaks book-A into book-B AND crashes on constructor in historyHashes
    assert.deepEqual(oldRes.resA, { 'shelf-1': ['hash-A'] });
    assert.deepEqual(oldRes.resB, { 'shelf-1': ['hash-A'] }, 'baseline RED: leaked book-A into book-B');
    assert.equal(oldRes.protoSafe, false, 'baseline RED: prototype key crashes historyHashes');

    // Candidate GREEN: isolates book-B, keeps constructor + shelf-1 intact, discards lateA, protoSafe true
    assert.deepEqual(newRes.resA, { 'shelf-1': ['hash-A'] });
    assert.deepEqual(newRes.resB, { 'shelf-1': ['hash-B'], constructor: ['hash-ctor'] });
    assert.deepEqual(newRes.freshB, { 'shelf-1': ['hash-B'], constructor: ['hash-ctor'] });
    assert.deepEqual(newRes.lateA, {});
    assert.equal(newRes.protoSafe, true);
    assert.deepEqual(errors, [], 'unexpected browser pageerrors');

    console.log(JSON.stringify({ browser: browserName, oldRes, newRes }));
  } finally {
    await browser.close();
  }
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
