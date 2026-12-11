'use strict';

const assert = require('node:assert/strict');
const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const product = process.env.PRODUCT_DIR || resolve(__dirname, '..', '..', '..', 'friendly-123');
const source = readFileSync(resolve(product, 'docs/core/commission-history.js'), 'utf8');
function load(code) {
  const module = { exports: {} };
  runInNewContext(code, { module });
  return module.exports;
}

const anchor = 'if(commission!==null&&hasShares){';
assert.equal(source.split(anchor).length, 2);
const original = load(source);
const candidateSource = source.replace(anchor, 'if(hasShares){').replace(
  'if(shares!==commission)splitMismatch=true;',
  `if(commission===null){
          var house=cents(finite(v.netoCasa));
          if(!splitMismatch && !v.devuelta && !v.liquidada && !v.comisionPagada && !v.comisionAjusteRetroIncluido && v.direccionComision!=="asociadoPaga" && v.noCommission!==true &&
            gross!==null && house!==null && shares>0 && gross-house===shares &&
            v.reparto.every(function(r){return r && r.promotoraId && finite(r.monto)>0;}) &&
            new Set(v.reparto.map(function(r){return String(r.promotoraId);})).size===v.reparto.length)
            commission=shares;
        }else if(shares!==commission)splitMismatch=true;`);
const candidate = load(candidateSource);
if (process.argv[2] === '--emit-candidate') {
  assert.ok(process.argv[3], 'provide a new output file');
  writeFileSync(process.argv[3], candidateSource, { flag: 'wx' });
  process.exit(0);
}

const receipt = {
  id: 'synthetic-commission', fecha: '2026-11-03T12:00:00Z',
  productoNombre: 'Synthetic', cantidad: 1, precioUnit: 25, netoCasa: 20,
  reparto: [{ promotoraId: 'a', monto: 2 }, { promotoraId: 'b', monto: 3 }],
};
function review(engine, sale) {
  return engine.project({ sales: [sale], lang: 'en' }).reviews[0]?.reason;
}

test('recorded shares and house net independently reconcile to the sale', () => {
  assert.equal(review(original, receipt), 'commission');
  assert.equal(review(candidate, receipt), undefined);
  assert.equal(candidate.project({ sales: [receipt], lang: 'en' }).totals.commission, 5);
});

test('incomplete or contradictory inputs still require evidence', () => {
  for (const change of [
    { netoCasa: null }, { netoCasa: 19 }, { liquidada: true }, { devuelta: true }, { comisionPagada: true }, { comisionAjusteRetroIncluido: true }, { direccionComision: "asociadoPaga" },
    { reparto: [{ monto: 5 }] },
    { reparto: [{ promotoraId: 'a', monto: 2 }, { promotoraId: 'a', monto: 3 }] },
  ]) assert.equal(review(candidate, { ...receipt, ...change }), 'commission');
  assert.equal(review(candidate, { ...receipt, comisionAsociado: 4 }), 'split');
});

test('the same amount reaches the compact app summary and the shared Dashboard renderer', () => {
  const app = readFileSync(resolve(product, 'src/app/app-inline-01.js'), 'utf8');
  const start = app.indexOf('function resumenComisionesGlobalHtml(');
  const end = app.indexOf('async function cargarComisiones(){', start);
  assert.ok(start >= 0 && end > start);
  const context = {
    window: { OCCommissionHistory: candidate, _ocComHistoryGroup: 'producto' },
    document: { documentElement: { lang: 'en' } },
    escHtml: String,
    fmtMoney: value => '$' + value.toFixed(2),
  };
  const summary = runInNewContext(app.slice(start, end) + '\nresumenComisionesGlobalHtml', context);
  assert.match(summary([receipt]), /\$5\.00/);
  const dashboard = candidate.render({ sales: [receipt], lang: 'en' });
  assert.match(dashboard, /\$5\.00/);
  assert.doesNotMatch(dashboard, /Needs review|data-comm-history-review/);
});

test('person-level rows preserve each recorded share and add up to the same total', () => {
  const view = candidate.project({ sales: [receipt], lang: 'en', group: 'comisionista', associateDetails: true });
  assert.equal(view.totals.commission, 5);
  assert.equal(view.rows.find(row => row.associate?.id === 'a')?.associate.commissionCents, 200);
  assert.equal(view.rows.find(row => row.associate?.id === 'b')?.associate.commissionCents, 300);
});
if (process.env.WORKSHOP_BROWSER === '1') {
  const { chromium, webkit } = require(resolve(product, 'node_modules/playwright'));
  for (const [engine, lang] of [[chromium, 'en'], [webkit, 'es']]) {
    test('reconciliation and authorized receipt correction render in ' + engine.name(), async () => {
      const browser = await engine.launch();
      try {
        const page = await browser.newPage();
        await page.addScriptTag({ content: candidateSource });
        const conflict = { ...receipt, id: 'synthetic-conflicting-split', comisionAsociado: 4 };
        const editable = { ...receipt, id: 'synthetic-editable-sale', precioUnit: null, comisionAsociado: 5 };
        const render = (sales, canEdit) => page.evaluate(({ sales, canEdit, lang }) => {
          document.body.innerHTML = OCCommissionHistory.render({ sales, canEdit, lang });
        }, { sales, canEdit, lang });
        const pending = page.locator('[data-comm-history-review]');
        await render([receipt], true);
        assert.match(await page.locator('body').innerText(), /\$5[.,]00/);
        assert.equal(await pending.count(), 0);

        await render([receipt, conflict, editable], true);
        await pending.locator('summary').click();
        const conflictingReceipt = pending.locator('li').filter({ hasText: conflict.id });
        assert.match(await conflictingReceipt.innerText(), /split does not match|reparto no cuadra/i);
        assert.equal(await conflictingReceipt.locator('a').count(), 0);
        const edit = pending.getByRole('link');
        assert.equal(await edit.getAttribute('href'), 'index.html#editar=venta:' + editable.id);
        await render([editable], false);
        assert.equal(await pending.locator('a').count(), 0);
      } finally {
        await browser.close();
      }
    });
  }
}