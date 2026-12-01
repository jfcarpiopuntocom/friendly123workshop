'use strict';
// Isolated Workshop checkout after candidate.patch. No network.
// node commission-host-empty-gate.cjs CHECKOUT [--fix]
// This tests the exact empty-state expression, not whole-browser behavior.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const old="(cards||'<p style=\"font-size:14px;\">'+(es?\"No hay ventas registradas en esta vista.\":\"No recorded sales in this view.\")+'</p>')",next="(cards||'<p style=\"font-size:14px;\">'+(projected.groups.length?(es?\"No hay grupos con comisiones para mostrar.\":\"No commission groups to display.\"):totals.conflicts?(es?\"No hay grupos verificados para mostrar.\":\"No verified groups to display.\"):(es?\"No hay ventas registradas en esta vista.\":\"No recorded sales in this view.\"))+'</p>')";
function test(expression){const render=new Function("cards","es","projected","totals","return "+expression);return [
["hidden zero EN",render("",false,{groups:[{}]},{conflicts:0}).includes("No commission groups to display.")],
["hidden zero ES",render("",true,{groups:[{}]},{conflicts:0}).includes("No hay grupos con comisiones para mostrar.")],
["conflict EN",render("",false,{groups:[]},{conflicts:1}).includes("No verified groups to display.")],
["genuine empty",render("",false,{groups:[]},{conflicts:0}).includes("No recorded sales in this view.")],
["existing cards untouched",render("<article>card</article>",false,{groups:[{}]},{conflicts:0})==="<article>card</article>"]
]}
const dir=process.argv[2];assert.ok(dir,'CHECKOUT required');const p=path.join(path.resolve(dir),'src/app/app-inline-01.js');let src=fs.readFileSync(p,'utf8');
assert.ok(src.includes('const projected=window.OCCommissionHistory.project('),'apply combined candidate first');
if(process.argv.includes('--fix')){assert.equal(src.split(old).length,2);src=src.replace(old,next);fs.writeFileSync(p,src);}
const anchors=[old,next].filter(x=>src.split(x).length===2);assert.equal(anchors.length,1);const results=test(anchors[0]);for(const [name,pass] of results)console.log((pass?'PASS ':'FAIL ')+name);if(results.some(x=>!x[1]))process.exitCode=1;
