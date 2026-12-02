'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');

const published = fs.readFileSync(process.argv[2], 'utf8');
const identity = createHash('sha256').update(published).digest('hex');
const previous = "self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', event => event.waitUntil(self.clients.claim())); self.addEventListener('fetch', () => {});";
let update = false;
const server = http.createServer((req, res) => {
  res.setHeader('cache-control', 'no-store');
  if (req.url === '/app/sw.js') {
    res.writeHead(200, { 'content-type': 'text/javascript' }).end(update ? published : previous);
  } else {
    res.writeHead(200, { 'content-type': 'text/html' }).end('<meta charset=utf-8><title>Synthetic PWA</title>');
  }
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const url = 'http://127.0.0.1:' + server.address().port + '/app/';
    await page.goto(url);
    await page.evaluate(async () => {
      await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      await navigator.serviceWorker.ready;
      localStorage.setItem('notebook-name', 'synthetic');
      const app = await caches.open('f123-synthetic-shell');
      await app.put('./offline', new Response('synthetic offline shell'));
      await caches.open('synthetic-other-same-origin');
      await new Promise((resolve, reject) => {
        const req = indexedDB.open('synthetic-notebook', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('facts');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('facts', 'readwrite');
          tx.objectStore('facts').put({ cents: 1250, stock: 2 }, 'sale');
          tx.onerror = () => reject(tx.error);
          tx.oncomplete = () => { db.close(); resolve(); };
        };
      });
    });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 6000 });
    update = true;
    await page.evaluate(async () => { (await navigator.serviceWorker.getRegistration()).update().catch(() => {}); });
    const other = await context.newPage();
    await other.goto(url);
    await other.waitForFunction(async () => (await navigator.serviceWorker.getRegistrations()).length === 0 &&
      (await caches.keys()).length === 0, null, { timeout: 7000 });
    await other.reload();
    const state = await other.evaluate(async () => {
      const fact = await new Promise((resolve, reject) => {
        const req = indexedDB.open('synthetic-notebook');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const get = db.transaction('facts').objectStore('facts').get('sale');
          get.onsuccess = () => { db.close(); resolve(get.result); };
          get.onerror = () => reject(get.error);
        };
      });
      return {
        fact, name: localStorage.getItem('notebook-name'),
        remainingCaches: await caches.keys(), controlled: !!navigator.serviceWorker.controller
      };
    });
    assert.deepEqual(state, { fact: { cents: 1250, stock: 2 }, name: 'synthetic', remainingCaches: [], controlled: false });
    console.log(JSON.stringify({ sha256: identity, ...state }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => { server.closeAllConnections(); server.close(); });
