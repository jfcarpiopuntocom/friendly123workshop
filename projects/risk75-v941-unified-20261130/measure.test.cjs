'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync(__dirname+'/measure.cjs','utf8');
const line=source.slice(source.indexOf('const servedCopies='),source.indexOf('const totals='));
const classify=new Function(line+';return generated;')();
test('explicit served copy is counted as generated; canonical source stays source',()=>{
 assert.equal(classify('docs/pago-intento-idb.mjs'),true);
 assert.equal(classify('src/pago-intento-idb.mjs'),false);
 assert.equal(classify('docs/cartera.min.js'),true);
 assert.equal(classify('docs/cartera.js'),false);
});
