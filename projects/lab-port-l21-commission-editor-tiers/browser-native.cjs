'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH ||
  path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');

const { chromium, webkit } = require('playwright');

const [baselineFile, candidateFile, browserName] = process.argv.slice(2);
assert.ok(baselineFile && candidateFile && (browserName === 'chromium' || browserName === 'webkit'));

function extract(s) {
  const a = s.indexOf('function _comisionFilaHtml(');
  const b = s.indexOf('function renderPerchaCard(', a);
  const c = s.indexOf('async function abrirEditorComisionista(id, pr)');
  const d = s.indexOf('/* Ir a la tarjeta de un cliente', c);
  assert.ok(a >= 0 && b > a && c > b && d > c);
  return s.slice(a, b) + '\n' + s.slice(c, d);
}

const oldSlice = extract(fs.readFileSync(baselineFile, 'utf8'));
const newSlice = extract(fs.readFileSync(candidateFile, 'utf8'));

async function main() {
  const browser = await ({ chromium, webkit })[browserName].launch({ headless: true });
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', (err) => errors.push(String(err)));
    await page.setContent('<!doctype html><meta charset="utf-8"><div id="oc-comision-overlay" style="display:none"><div id="oc-comision-caja"></div></div>');
    const res = await page.evaluate(async ({ oldSlice, newSlice }) => {
      window.t = (k) => 'T:' + k;
      window.tf = (k, v) => k + ':' + JSON.stringify(v);
      window.OCI18n = { locale: () => 'en' };
      window.OCPromotorasCache = [{ id: 'p1', nombre: 'Artist One', comisionBase: 15 }];
      const escHtml = (x) => String(x ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
      const runOne = async (slice, person) => {
        const box = document.getElementById('oc-comision-caja');
        box.innerHTML = '';
        const api = new Function('escHtml', 'API', 'cargarPerchas', 'cargarComisiones', 'renderGestionPromotoras',
          slice + ';return { abrirEditorComision, abrirEditorComisionista };'
        )(escHtml, '/syn', () => {}, () => {}, () => {});
        const v = {
          nombre: 'Shelf A', promotoraId: 'p1', usarComisionPropia: true, comisionSocio: 25, comisionBase: 25,
          metaMensual: 1000, contribFija: 10, minimoGarantizado: 50, baseComision: 'bruto',
          rebajaEdad: { activa: false, pasos: [] }, escalasComision: [{ hasta: 500, comision: 20 }, { hasta: 1000, comision: 30 }],
          telefono: '555', notas: 'note'
        };
        await (person ? api.abrirEditorComisionista : api.abrirEditorComision)('id1', v);
        const beforeClick = box.innerHTML;
        document.getElementById('oc-com-agregar').click();
        const afterClick = box.innerHTML;
        return { beforeClick, afterClick, rows: box.querySelectorAll('.oc-com-fila').length };
      };
      const rackOld = await runOne(oldSlice, false);
      const rackNew = await runOne(newSlice, false);
      const perOld = await runOne(oldSlice, true);
      const perNew = await runOne(newSlice, true);
      return {
        rackSameBefore: rackOld.beforeClick === rackNew.beforeClick,
        rackSameAfter: rackOld.afterClick === rackNew.afterClick,
        perSameBefore: perOld.beforeClick === perNew.beforeClick,
        perSameAfter: perOld.afterClick === perNew.afterClick,
        rackRows: rackNew.rows,
        perRows: perNew.rows
      };
    }, { oldSlice, newSlice });
    assert.equal(res.rackSameBefore, true);
    assert.equal(res.rackSameAfter, true);
    assert.equal(res.perSameBefore, true);
    assert.equal(res.perSameAfter, true);
    assert.equal(res.rackRows, 3);
    assert.equal(res.perRows, 3);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ browser: browserName, ...res }));
  } finally {
    await browser.close();
  }
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
