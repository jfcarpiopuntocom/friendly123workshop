'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH ||
  path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');

const { chromium, webkit } = require('playwright');

const [baselineFile, candidateFile, browserName] = process.argv.slice(2);
assert.ok(baselineFile && candidateFile && (browserName === 'chromium' || browserName === 'webkit'));

function extract(src) {
  const a = src.indexOf('historyHashes: async (id) => {');
  const b = src.indexOf('readPerId: async (id) => {', a);
  assert.ok(a >= 0 && b > a);
  return '{' + src.slice(a, b).trim().replace(/,$/, '') + '}';
}

const oldSlice = extract(fs.readFileSync(baselineFile, 'utf8'));
const newSlice = extract(fs.readFileSync(candidateFile, 'utf8'));

async function main() {
  const browser = await ({ chromium, webkit })[browserName].launch({ headless: true });
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', (err) => errors.push(String(err)));
    await page.setContent('<!doctype html><meta charset="utf-8">');
    const res = await page.evaluate(async ({ oldSlice, newSlice }) => {
      const n = 3000;
      const h = Array.from({ length: n }, (_, i) => 'h' + i);
      const c = ['h1', 'extra-1', 'h500', 'extra-2'];
      const mk = (s) => new Function('hist', 'histCheckpoints', 'return (' + s + ').historyHashes')({ s: h }, { s: c });
      const t0 = performance.now(); const rOld = await mk(oldSlice)('s'); const oldMs = +(performance.now() - t0).toFixed(2);
      const t1 = performance.now(); const rNew = await mk(newSlice)('s'); const newMs = +(performance.now() - t1).toFixed(2);
      const ctorNew = await mk(newSlice)('constructor');
      return { equal: JSON.stringify(rOld) === JSON.stringify(rNew), len: rNew.length, oldMs, newMs, ctorEmpty: ctorNew.length === 0 };
    }, { oldSlice, newSlice });
    assert.equal(res.equal, true);
    assert.equal(res.len, 3002);
    assert.equal(res.ctorEmpty, true);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ browser: browserName, ...res }));
  } finally {
    await browser.close();
  }
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
