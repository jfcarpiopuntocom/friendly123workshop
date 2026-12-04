'use strict';

const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { test } = require('node:test');
const { renderStatement } = require('./print.cjs');
const product = process.env.PRODUCT_DIR || resolve(__dirname, '..', '..', '..', 'friendly-123');
const { chromium, webkit } = require(resolve(product, 'node_modules/playwright'));
const fecha = Date.parse('2026-12-02T16:00:00Z');
const view = {
  saldo: -25, integridad: { ok: true }, puedeExportar: true,
  historial: [
    { id: 'sale', tipo: 'cargo', monto: 35, pendiente: 28, fecha, motivo: 'Venta fiada' },
    { id: 'receipt', tipo: 'abono', monto: 10, sinAsignar: 3, fecha, motivo: '<img src=x>' },
  ],
};
test('withhold the printable document when the role or evidence fails', () => {
  assert.deepEqual(renderStatement({ ...view, puedeExportar: false }), { status: 'restricted' });
  assert.deepEqual(renderStatement({ ...view, saldo: -24 }), { status: 'pending' });
  assert.deepEqual(renderStatement({ ...view, consumosEnRevision: 1 }), { status: 'pending' });
});
for (const [engine, locale] of [[chromium, 'es-EC'], [webkit, 'en-US']]) {
  test('print statement in ' + engine.name(), async () => {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      const document = renderStatement(view, { locale, customer: 'Customer <script>' });
      assert.equal(document.status, 'ready');
      await page.setContent(document.html);
      await page.emulateMedia({ media: 'print' });
      assert.equal(await page.locator('script,img').count(), 0);
      assert.equal(await page.locator('tbody tr').count(), 2);
      assert.equal(await page.locator('td').filter({ hasText: '7.' }).count() +
        await page.locator('td').filter({ hasText: '7,' }).count(), 2);
      for (const amount of [25, 28, 3]) {
        assert.match(await page.locator('dl').innerText(), new RegExp(amount + '[.,]00'));
      }
      if (engine.name() === 'chromium') {
        const pdf = await page.pdf({ format: 'A4' });
        assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
      }
    } finally {
      await browser.close();
    }
  });
}

test('the owner-only read rejects a response after the business session changes', async () => {
  const { fetchStatement } = require('./print.cjs');
  const active = { key: 'book-a:epoch-2', role: 'dueno' };
  const options = {
    customerId: 'customer&other=id', currentScope: () => ({ ...active }),
    async fetch(url) {
      assert.equal(url, '/api/clientes/carteras?id=customer%26other%3Did');
      return { ok: true, json: async () => ({ resultados: [{ id: options.customerId, info: view }] }) };
    },
  };
  assert.equal((await fetchStatement(options)).status, 'ready');
  const fetch = options.fetch;
  options.fetch = async url => {
    const response = await fetch(url);
    active.key = 'book-b:epoch-3';
    return response;
  };
  assert.deepEqual(await fetchStatement(options), { status: 'restricted' });
  assert.deepEqual(await fetchStatement({ ...options, currentScope: () => ({ key: 'staff', role: 'contable' }),
    fetch() { assert.fail('must not request customer history'); } }), { status: 'restricted' });
});
