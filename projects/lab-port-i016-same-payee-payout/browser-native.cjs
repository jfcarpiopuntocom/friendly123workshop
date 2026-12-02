'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const { chromium, webkit } = require('playwright');

const [baselineFile, candidateFile, browserName] = process.argv.slice(2);
assert.ok(baselineFile && candidateFile && (browserName === 'chromium' || browserName === 'webkit'),
  'Usage: node browser-native.cjs <baseline-payout-ledger.js> <candidate-payout-ledger.js> <chromium|webkit>');

const server = http.createServer((req, res) => {
  if (req.url === '/old/' || req.url === '/new/') {
    const src = req.url === '/old/' ? '/old/payout-ledger.js' : '/new/payout-ledger.js';
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return res.end('<!doctype html><meta charset="utf-8"><title>I-016 native</title><script src="' + src + '"></script>');
  }
  if (req.url === '/old/payout-ledger.js') {
    res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(fs.readFileSync(baselineFile, 'utf8'));
  }
  if (req.url === '/new/payout-ledger.js') {
    res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(fs.readFileSync(candidateFile, 'utf8'));
  }
  res.writeHead(404).end();
});

async function runMode(page, url, mode) {
  await page.goto(url + '/' + mode + '/');
  return page.evaluate(() => {
    const L = window.OCPayoutLedger;
    const sale = {
      id: 'v-same', fecha: '2026-11-15T10:00:00Z', ubicacionId: 'r1',
      split: { reparto: [{ rol: 'vendedor', promotoraId: 'pA', monto: 10 }, { rol: 'asistente', promotoraId: 'pA', monto: 10 }] }
    };
    const locations = [{ id: 'r1', promotoraId: 'pA' }];
    const p1 = L.planPayout({ sales: [sale], locations, payouts: [], month: '2026-11', locationId: 'r1', payeeId: 'pA', amountCents: 1000, opId: 'op1', id: 'pay1', method: 'efectivo' });
    const after1 = L.balancesByPayee({ sales: [sale], locations, payouts: [p1.payout], month: '2026-11', locationId: 'r1' })[0];
    const obs1 = L.buildObligations({ sales: [sale], locations, payouts: [p1.payout], month: '2026-11', locationId: 'r1' });
    const rev = { ...p1.payout, id: 'rev1', opId: 'rev-op1', reversalOf: 'pay1' };
    const afterRev = L.balancesByPayee({ sales: [sale], locations, payouts: [p1.payout, rev], month: '2026-11', locationId: 'r1' })[0];
    return {
      rows: obs1.length,
      paid1: after1.paidCents,
      due1: after1.dueCents,
      paidRev: afterRev.paidCents,
      dueRev: afterRev.dueCents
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

    assert.equal(oldRes.paid1, 2000, 'baseline RED: double credits $10 as $20');
    assert.equal(oldRes.due1, 0, 'baseline RED: erases remaining $10 due');
    assert.equal(newRes.rows, 2, 'candidate preserves 2 obligation rows');
    assert.equal(newRes.paid1, 1000);
    assert.equal(newRes.due1, 1000);
    assert.equal(newRes.paidRev, 0);
    assert.equal(newRes.dueRev, 2000);
    assert.deepEqual(errors, [], 'unexpected browser pageerrors');

    console.log(JSON.stringify({ browser: browserName, oldRes, newRes }));
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(err => { console.error(err); process.exitCode = 1; });
