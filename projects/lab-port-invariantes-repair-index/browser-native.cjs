'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const { chromium, webkit } = require('playwright');

const [baselineFile, candidateFile, browserName] = process.argv.slice(2);
assert.ok(baselineFile && candidateFile && (browserName === 'chromium' || browserName === 'webkit'),
  'Usage: node browser-native.cjs <baseline-invariantes.js> <candidate-invariantes.js> <chromium|webkit>');

const server = http.createServer((req, res) => {
  if (req.url === '/old/' || req.url === '/new/') {
    const src = req.url === '/old/' ? '/old/invariantes.js' : '/new/invariantes.js';
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return res.end('<!doctype html><meta charset="utf-8"><title>invariantes native</title><script defer src="' + src + '"></script>');
  }
  if (req.url === '/old/invariantes.js') {
    res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(fs.readFileSync(baselineFile, 'utf8'));
  }
  if (req.url === '/new/invariantes.js') {
    res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(fs.readFileSync(candidateFile, 'utf8'));
  }
  res.writeHead(404).end();
});

async function runMode(page, url, mode) {
  await page.goto(url + '/' + mode + '/');
  return page.evaluate(() => {
    const productos = [{ id: 'p1', ubicacionId: 'u1' }, { id: 'constructor', ubicacionId: 'u-ctor' }];
    const ventas = [];
    for (let i = 0; i < 4000; i++) {
      ventas.push({
        id: 'v' + i,
        productoId: 'p1',
        ubicacionId: i % 2 === 0 ? '' : 'u-keep',
        cantidad: 1,
        precioUnit: 10,
        costoUnit: 4,
        split: { montoBruto: 10, montoComisionSocio: 2, montoNetoDueno: 8 }
      });
    }
    const rProto = window.OCInvariantes.revisar({
      ventas: [{ id: 'toString', productoId: 'toString', cantidad: 1, precioUnit: 10, costoUnit: 2, split: { montoBruto: 10, montoComisionSocio: 2, montoNetoDueno: 8 } }],
      productos: []
    });
    const r = window.OCInvariantes.revisar({ ventas, productos });
    const t0 = performance.now();
    const applied = window.OCInvariantes.aplicar(r, ventas);
    const ms = performance.now() - t0;
    const second = window.OCInvariantes.aplicar(r, ventas);
    return {
      protoCodes: rProto.avisos.map(a => a.codigo),
      repairs: r.reparaciones.length,
      applied,
      second,
      ms: Number(ms.toFixed(2)),
      sample0: ventas[0].ubicacionId,
      sample1: ventas[1].ubicacionId,
      money0: ventas[0].split
    };
  });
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

    const oldRes = await runMode(page, url, 'old');
    const newRes = await runMode(page, url, 'new');

    assert.ok(oldRes.protoCodes.includes('id-duplicado'), 'baseline should collide on toString (RED)');
    assert.ok(!newRes.protoCodes.includes('id-duplicado'), 'candidate must not collide on toString');
    assert.ok(newRes.protoCodes.includes('producto-huerfano'), 'candidate must detect missing toString product');

    assert.equal(newRes.repairs, 2000);
    assert.equal(newRes.applied, oldRes.applied);
    assert.equal(newRes.applied, 2000);
    assert.equal(newRes.second, 0);
    assert.equal(newRes.sample0, 'u1');
    assert.equal(newRes.sample1, 'u-keep');
    assert.deepEqual(newRes.money0, oldRes.money0);
    assert.deepEqual(errors, [], 'unexpected browser pageerrors');

    console.log(JSON.stringify({
      browser: browserName,
      oldMs: oldRes.ms,
      newMs: newRes.ms,
      applied: newRes.applied,
      oldProtoCodes: oldRes.protoCodes,
      newProtoCodes: newRes.protoCodes
    }));
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(err => { console.error(err); process.exitCode = 1; });
