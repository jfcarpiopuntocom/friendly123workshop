'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH ||
  path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');

const { chromium, webkit } = require('playwright');

const [baselineFile, candidateFile, appRepo, browserName] = process.argv.slice(2);
assert.ok(baselineFile && candidateFile && appRepo && (browserName === 'chromium' || browserName === 'webkit'),
  'Usage: node browser-native.cjs <baseline> <candidate> <appRepo> <chromium|webkit>');

function cut(s, a, b) {
  const i = s.indexOf(a), j = s.indexOf(b, i + 1);
  assert.ok(i >= 0 && j > i, 'slice not found: ' + a);
  return s.slice(i, j);
}

function code(s) {
  return cut(s, '  function fechaLocalDashboard(', '  /* v457 (LEY JFC') +
    cut(s, '  function cmAjustes(', '  function cmFilas(mes)') +
    cut(s, '  function cmSaldos(filas)', '  function cmSaldosPeriodo(') +
    cut(s, '  function cmPendienteVenta(', '  function cmPendienteDe(') +
    cut(s, '  function datosDesdeLocal(', '  /* Owner and Admin are different grants.');
}

function fixture(n, g) {
  const ubicaciones = Array.from({ length: g }, (_, i) => ({ id: 'r' + i, nombre: 'Rack ' + i, tipo: 'socio', promotoraId: 'p' }));
  return {
    ubicaciones,
    promotoras: [{ id: 'p', nombre: 'Artist' }],
    productos: [{ id: 'x', nombre: 'Product', precio: 35, costo: 10, stockActual: 10 }],
    clientes: [],
    ventas: Array.from({ length: n }, (_, i) => ({
      id: 's' + i, productoId: 'x', ubicacionId: 'r' + (i % g), promotoraId: 'p', fecha: '2026-11-10',
      cantidad: 1, precioUnit: 35, costoUnit: 10,
      split: { comisionPct: 20, montoComisionSocio: 7, montoNetoDueno: 28, reparto: [{ promotoraId: 'p', rol: 'asociado', monto: 7 }] },
      liquidada: i % 3 === 0
    })),
    ajustesComision: [],
    payouts: [],
    payoutConflicts: []
  };
}

const beforeCode = code(fs.readFileSync(baselineFile, 'utf8'));
const afterCode = code(fs.readFileSync(candidateFile, 'utf8'));
const brmSrc = fs.readFileSync(path.join(appRepo, 'docs/core/business-read-model.js'), 'utf8');
const plSrc = fs.readFileSync(path.join(appRepo, 'docs/core/payout-ledger.js'), 'utf8');

async function main() {
  const browser = await ({ chromium, webkit })[browserName].launch({ headless: true });
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', (err) => errors.push(String(err)));
    await page.setContent('<!doctype html><meta charset="utf-8">');
    await page.addScriptTag({ content: brmSrc });
    await page.addScriptTag({ content: plSrc });

    const summary = [];
    for (const [n, g] of [[0, 1], [30, 3], [300, 30]]) {
      const input = fixture(n, g);
      if (n) {
        input.ventas[0].devuelta = true;
        input.ventas[0].fechaDevolucion = '2026-11-20';
        input.ventas[0].devolucionId = 'ret';
        input.ajustesComision.push({ id: 'ret', ventaId: 's0', ubicacionId: 'r0', fecha: '2026-11-20', tipo: 'devolucion', montoComisionSocio: -7, montoNetoDueno: -28, montoBruto: -35 });
      }
      const out = await page.evaluate(({ before, after, input }) => {
        const clock = class extends Date {
          constructor(...a) { super(...(a.length ? a : ['2026-11-30T12:00:00Z'])); }
          static now() { return Date.parse('2026-11-30T12:00:00Z'); }
        };
        const evalSrc = (s) => new Function(
          'Date', 'e',
          'function zonaNegocioDashboard(){return "America/Guayaquil"};function cmMesActual(){return "2026-11"};\n' +
          s +
          '\nlet calls=0,dates=0;const f=cmFilasDesde,g=fechaLocalDashboard;cmFilasDesde=(...a)=>{calls++;return f(...a)};fechaLocalDashboard=(...a)=>{dates++;return g(...a)};return {result:datosDesdeLocal(e),calls,dates};'
        )(clock, structuredClone(input));
        return { old: evalSrc(before), now: evalSrc(after) };
      }, { before: beforeCode, after: afterCode, input });

      assert.deepEqual(out.now.result, out.old.result);
      assert.equal(out.old.calls, 1 + out.old.result.liquidaciones.length);
      assert.equal(out.now.calls, 1);
      assert.ok(out.old.dates - out.now.dates >= n, 'at least 1 unused date conversion removed per sale');
      summary.push({ n, g, oldCalls: out.old.calls, newCalls: out.now.calls, savedDates: out.old.dates - out.now.dates });
    }
    assert.deepEqual(errors, [], 'unexpected browser pageerrors');
    console.log(JSON.stringify({ browser: browserName, summary }));
  } finally {
    await browser.close();
  }
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
