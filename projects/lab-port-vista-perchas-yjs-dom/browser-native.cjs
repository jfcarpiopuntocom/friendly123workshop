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

function extractDom(src) {
  const a = src.indexOf('  function pintarFotosPerchas(');
  const b = src.indexOf('  /* FOTO', a);
  assert.ok(a >= 0 && b > a, 'pintarFotosPerchas slice not found');
  return src.slice(a, b);
}

function extractYjs(src) {
  const a = src.indexOf('  async function historialFotosExacto()');
  const b = src.indexOf('  async function historialFotosCheckpointsExacto()', a);
  assert.ok(a >= 0 && b > a, 'historialFotosExacto slice not found');
  return src.slice(a, b);
}

const beforeSrc = fs.readFileSync(baselineFile, 'utf8');
const afterSrc = fs.readFileSync(candidateFile, 'utf8');

async function main() {
  const browser = await ({ chromium, webkit })[browserName].launch({ headless: true });
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', (err) => errors.push(String(err)));
    await page.route('https://sandbox.local/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>v958</title>' })
    );
    await page.goto('https://sandbox.local/app/');

    const res = await page.evaluate(async ({ beforeDom, afterDom, beforeYjs, afterYjs }) => {
      // 1) 300 DOM parity histories + 2000-shelf benchmark
      const makeDom = (source, fixture) => {
        const section = document.createElement('section'), grid = document.createElement('div');
        if (fixture.active) section.classList.add('activa');
        for (const [id, tag] of fixture.nodes) {
          const el = document.createElement(tag);
          el.dataset.vpFotoVisual = id;
          grid.append(el);
        }
        const photos = new Map(fixture.photos);
        const run = new Function('$', 'document', 'getFoto', 'cargaEnCurso', source + ';return pintarFotosPerchas;')(
          (k) => k === 'vista-perchas' ? section : grid, document, (id) => photos.get(String(id)), 1
        );
        return { grid, run: () => run(fixture.perchas.map((id) => ({ id })), fixture.generation) };
      };
      const ids = ['a', 'b', 'c', '0', 0, 'constructor', '__proto__', 'toString', 'a|b', '', null];
      let seed = 958;
      const rnd = (n) => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
      const photo = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
      for (let i = 0; i < 300; i++) {
        const fixture = {
          nodes: Array.from({ length: rnd(50) }, () => [String(ids[rnd(ids.length)]), rnd(2) ? 'img' : 'div']),
          photos: ids.filter(() => rnd(2)).map((x) => [String(x), photo]),
          perchas: Array.from({ length: rnd(50) }, () => ids[rnd(ids.length)]),
          active: rnd(5) !== 0,
          generation: rnd(5) ? 1 : 2
        };
        const a = makeDom(beforeDom, fixture), b = makeDom(afterDom, fixture);
        a.run(); b.run();
        if (a.grid.outerHTML !== b.grid.outerHTML) throw new Error('DOM parity mismatch at ' + i);
      }
      const n = 1500;
      const vals = Array.from({ length: n }, (_, i) => 's' + i);
      const benchFix = { nodes: vals.map((x) => [x, 'img']), photos: vals.map((x) => [x, photo]), perchas: vals, active: true, generation: 1 };
      const bOld = makeDom(beforeDom, benchFix), t0 = performance.now(); bOld.run(); const oldMs = +(performance.now() - t0).toFixed(2);
      const bNew = makeDom(afterDom, benchFix), t1 = performance.now(); bNew.run(); const newMs = +(performance.now() - t1).toFixed(2);
      if (bOld.grid.outerHTML !== bNew.grid.outerHTML) throw new Error('benchmark DOM mismatch');

      // 2) Real browser Yjs context switch RED->GREEN
      async function runYjs(src) {
        let lic = 'LIC-A', book = 'BOOK-A';
        localStorage.setItem('f123_tienda_activa', 'ns-1');
        const mk = (id) => ({ codigoCuaderno: id, doc: {}, idb: {}, roomId: 'r-' + id, async historialFotosPorPercha() { return { s1: ['h-' + id] }; } });
        window.OCYjs = mk('LIC-A');
        window.OCTienda = { licenciaActual: () => lic, cuadernoId: () => book };
        const fn = new Function('let _historialFotosExactoPromise = null;\n' + src + '\nreturn historialFotosExacto;')();
        const rA = await fn();
        lic = 'LIC-B'; book = 'BOOK-B'; window.OCYjs = mk('LIC-B');
        const rB = await fn();
        return { rA, rB };
      }
      const oldY = await runYjs(beforeYjs);
      const newY = await runYjs(afterYjs);
      return { histories: 300, n, oldMs, newMs, oldY, newY };
    }, {
      beforeDom: extractDom(beforeSrc),
      afterDom: extractDom(afterSrc),
      beforeYjs: extractYjs(beforeSrc),
      afterYjs: extractYjs(afterSrc)
    });

    assert.deepEqual(res.oldY.rB, { s1: ['h-LIC-A'] }, 'baseline RED: leaks LIC-A into LIC-B');
    assert.deepEqual(res.newY.rB, { s1: ['h-LIC-B'] }, 'candidate GREEN: switches cleanly to LIC-B');
    assert.deepEqual(errors, [], 'unexpected pageerrors');
    console.log(JSON.stringify({ browser: browserName, ...res }));
  } finally {
    await browser.close();
  }
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
