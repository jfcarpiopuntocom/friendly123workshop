'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium, webkit } = require('playwright');

const [repoDir, backupFile, browserName] = process.argv.slice(2);
assert.ok(repoDir && backupFile && (browserName === 'chromium' || browserName === 'webkit'),
  'Usage: node browser-native.cjs <friendly-123-dir> <baseline-hechos-chain-readonly.js> <chromium|webkit>');

const candidateFile = path.join(repoDir, 'docs', 'core', 'hechos-chain-readonly.js');
const dashboardMain = fs.readFileSync(path.join(repoDir, 'src', 'dashboard', 'dashboard-main.js'), 'utf8');
const startIdx = dashboardMain.indexOf('      /* No previous shop / revision finance facts may survive until IDB replies. */');
const endIdx = dashboardMain.indexOf('      try {\n        var o = JSON.parse(localStorage.getItem("f123_owned")', startIdx);
assert.ok(startIdx > 0 && endIdx > startIdx, 'Dashboard IDB reader block not found');
const readerBlock = dashboardMain.slice(startIdx, endIdx);

const prelude = [
  'var datos={}, e={ajustesComision:[],productos:[],ventas:[],clientes:[],gastos:[]}, d={resumen:{}};',
  "var autorizado=true,codigoSesionActual='SYNTHETIC-NOTEBOOK',codeHere='SYNTHETIC-NOTEBOOK',_generacionPinturaLocal=0;",
  "function codigoLocalActivo(){return 'SYNTHETIC-NOTEBOOK'}",
  'window.__diag=[]; function mostrar(){window.__diag.push({status:datos.cobertura.hechosFinancieros,reason:datos.cobertura.motivoHechos,count:datos.hechosFinancieros.length});};'
].join('\n');

const instrument = `
window.__digestStats = { active: 0, peak: 0, calls: 0 };
(function () {
  var orig = crypto.subtle.digest.bind(crypto.subtle);
  crypto.subtle.digest = function () {
    window.__digestStats.calls++;
    window.__digestStats.active++;
    if (window.__digestStats.active > window.__digestStats.peak) {
      window.__digestStats.peak = window.__digestStats.active;
    }
    return orig.apply(crypto.subtle, arguments).finally(function () {
      window.__digestStats.active--;
    });
  };
})();
`;

function weak(s) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = (h1 ^ c) >>> 0;
    h1 = (h1 * 0x01000193) >>> 0;
    h2 = (h2 + c * (i + 1)) >>> 0;
  }
  return 'w:' + h1.toString(16) + h2.toString(16);
}

function makeCorpus(n, mixed = false) {
  const heads = new Map();
  const rows = [];
  for (let i = 0; i < n; i++) {
    const author = 'dev' + (i % 4);
    const seq = Math.floor(i / 4) + 1;
    const h = {
      id: author + '-' + seq,
      instanceId: author,
      autor: 'dueno',
      reloj: { [author]: seq },
      ts: 1763400000000 + seq,
      tipo: 'cartera_abono',
      datos: { monto: seq + 0.5 },
      hashPrevio: heads.get(author) || ''
    };
    const raw = JSON.stringify(h);
    h.hash = mixed && i % 3 === 0 ? weak(raw) : createHash('sha256').update(raw).digest('hex');
    heads.set(author, h.hash);
    rows.push(h);
  }
  return rows;
}

const server = http.createServer((req, res) => {
  if (req.url === '/old/' || req.url === '/new/') {
    const src = req.url === '/old/' ? '/old/hechos-chain-readonly.js' : '/new/hechos-chain-readonly.js';
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return res.end('<!doctype html><meta charset="utf-8"><title>H6 native</title><script>' + instrument + '</script><script src="' + src + '"></script>');
  }
  if (req.url === '/old/hechos-chain-readonly.js') {
    res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(fs.readFileSync(backupFile, 'utf8'));
  }
  if (req.url === '/new/hechos-chain-readonly.js') {
    res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(fs.readFileSync(candidateFile, 'utf8'));
  }
  res.writeHead(404).end();
});

async function seedDb(page, records) {
  await page.evaluate(rows => new Promise((resolve, reject) => {
    const del = indexedDB.deleteDatabase('f123_hechos_db');
    del.onerror = () => reject(del.error?.message || 'delete error');
    del.onsuccess = () => {
      const req = indexedDB.open('f123_hechos_db', 1);
      req.onupgradeneeded = () => {
        const store = req.result.createObjectStore('hechos', { keyPath: 'id' });
        rows.forEach(r => store.put(r));
      };
      req.onerror = () => reject(req.error?.message || 'open error');
      req.onsuccess = () => { req.result.close(); resolve(); };
    };
  }), records);
}

async function runCase(page, url, mode, records) {
  await page.goto(url + '/' + mode + '/');
  await seedDb(page, records);
  await page.addScriptTag({ content: prelude + '\n' + readerBlock });
  await page.waitForFunction(() => window.__diag.length >= 1, null, { timeout: 15000 });
  return page.evaluate(() => ({ diag: window.__diag.at(-1), stats: window.__digestStats }));
}

async function main() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  const browser = await ({ chromium, webkit })[browserName].launch({ headless: true });
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', err => errors.push(String(err)));
    await page.route('**/*', route => route.request().url().startsWith(url) ? route.continue() : route.abort());

    // Case 1: 256 valid SHA-256 facts across 4 windows
    const valid256 = makeCorpus(256, false);
    const oldValid = await runCase(page, url, 'old', valid256);
    const newValid = await runCase(page, url, 'new', valid256);
    assert.deepEqual(newValid.diag, oldValid.diag, '256 valid verdict mismatch');
    assert.equal(newValid.diag.status, true);
    assert.equal(newValid.diag.count, 256);
    assert.equal(oldValid.stats.peak, 256, 'expected unbounded peak=256 on baseline');
    assert.ok(newValid.stats.peak <= 64 && newValid.stats.peak > 0, 'expected bounded peak<=64 on candidate, got ' + newValid.stats.peak);
    assert.equal(newValid.stats.calls, 256);
    assert.equal(newValid.stats.active, 0);

    // Case 2: Tampered fact at index 65 (second window) fails closed identically
    const tampered = makeCorpus(140, false);
    tampered[65].datos.monto = 99999;
    const oldTamper = await runCase(page, url, 'old', tampered);
    const newTamper = await runCase(page, url, 'new', tampered);
    assert.deepEqual(newTamper.diag, oldTamper.diag, 'tamper verdict mismatch');
    assert.equal(newTamper.diag.status, false);
    assert.equal(newTamper.diag.count, 0);
    assert.ok(newTamper.stats.peak <= 64);

    // Case 3: Mixed legacy weak (w:) + SHA-256 across 130 facts
    const mixed130 = makeCorpus(130, true);
    const oldMixed = await runCase(page, url, 'old', mixed130);
    const newMixed = await runCase(page, url, 'new', mixed130);
    assert.deepEqual(newMixed.diag, oldMixed.diag, 'mixed verdict mismatch');
    assert.equal(newMixed.diag.status, true);
    assert.equal(newMixed.diag.count, 130);
    assert.ok(newMixed.stats.peak <= 64);

    assert.deepEqual(errors, [], 'unexpected browser pageerrors');
    console.log(JSON.stringify({
      browser: browserName,
      valid256: { oldPeak: oldValid.stats.peak, newPeak: newValid.stats.peak, count: newValid.diag.count },
      tamperAt65: { oldReason: oldTamper.diag.reason, newReason: newTamper.diag.reason, newPeak: newTamper.stats.peak },
      mixed130: { count: newMixed.diag.count, newPeak: newMixed.stats.peak }
    }));
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(err => { console.error(err); process.exitCode = 1; });
