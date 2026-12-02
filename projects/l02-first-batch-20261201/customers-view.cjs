'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const [product, candidate, tabulator, engine = 'chromium'] = process.argv.slice(2);
const original = path.join(product, 'src/dashboard/dashboard-main.js');
const scripts = [
  tabulator, ...['customer-profile.js','vendor/jspdf-4.2.1.umd.min.js',
    'vendor/jspdf-autotable-5.0.9.min.js','pdf-report-layout.js'].map(file => path.join(product,'docs',file))
];
assert.match(fs.readFileSync(tabulator,'utf8').slice(0,120), /Tabulator v6\.3\.1/);

function clip(src,a,b) {
  const begin=src.indexOf(a), end=src.indexOf(b,begin+a.length);
  assert.ok(begin>=0&&end>begin,a);
  return src.slice(begin,end);
}
async function run(browser, file) {
  const src = fs.readFileSync(file, 'utf8');
  const code = clip(src,'  function ventaEsDeCliente(', '  /* ---------------------------------------------------------------- VISTAS') +
    '\nvar VISTAS={' + clip(src,'    clientes: {','    ventas: {') + '};\n' +
    clip(src,'  function pdfDeTabla(','\n  function ');
  const page = await browser.newPage({ acceptDownloads:true, viewport:{width:1060,height:680} });
  try {
    await page.route('http://fixture.invalid/', r=>r.fulfill({status:200,contentType:'text/html',body:'<div id="customers"></div>'}));
    await page.goto('http://fixture.invalid/');
    for (const file of scripts) await page.addScriptTag({path:file});
    await page.addScriptTag({content:[
      'var datos, tabla, vista="clientes";',
      'var esc=v=>String(v??""), money=v=>String(v??"—"), etiquetaExportacion=v=>v;',
      code
    ].join('\n')});
    const counts = await page.evaluate(async () => {
      localStorage.setItem('f123_lang','es');
      Date.now = () => Date.UTC(2026,11,1);
      let reads = 0;
      datos = {
        clientes:Array.from({length:60}, (_,i)=>({id:'c'+i,nombre:'Synthetic customer '+i})),
        ventas:Array.from({length:720}, (_,i)=>({
          get clienteId() { reads++; return 'c'+i%60; },
          fecha:'2026-11-30', productoNombre:'Item-'+i
        })),
        cobertura:{ventas:true}
      };
      const rows = VISTAS.clientes.filas();
      const projection = reads;
      await new Promise(resolve => {
        tabla = new Tabulator('#customers',{height:500,data:rows,columns:VISTAS.clientes.cols});
        tabla.on('renderComplete', resolve);
      });
      const render = reads-projection;
      window.exportWithMetrics = () => {
        const prior=reads;
        pdfDeTabla('customers-qa.pdf','Synthetic');
        return reads-prior;
      };
      return {projection, render, rowCount:rows.length, days:rows.map(row=>row.recencia)};
    });
    assert.equal(counts.rowCount,60);
    assert.ok(counts.days.every(n=>n===1));
    const labels = await page.locator('.tabulator-row .tabulator-cell[tabulator-field="compro"]').allTextContents();
    assert.ok(labels[0].includes('Item-0'));
    const done = page.waitForEvent('download',{timeout:10000});
    const pdfReads = await page.evaluate(() => exportWithMetrics());
    const pdf = fs.readFileSync(await (await done).path()).toString('latin1');
    assert.ok(pdf.startsWith('%PDF-')&&pdf.includes('Item-0')&&pdf.includes('Item-719'));
    return {counts,labels,pdfReads};
  } finally { await page.close(); }
}
(async () => {
  const browser = await ({chromium,webkit})[engine].launch();
  try {
    const before=await run(browser,original), after=await run(browser,candidate);
    assert.deepEqual(after.labels,before.labels);
    assert.deepEqual(after.counts.days,before.counts.days);
    assert.ok(after.counts.projection < before.counts.projection);
    assert.equal(after.counts.render,before.counts.render);
    assert.equal(after.pdfReads,before.pdfReads);
    console.log(JSON.stringify({engine, before:before.counts, after:after.counts, pdfReads:after.pdfReads}));
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
