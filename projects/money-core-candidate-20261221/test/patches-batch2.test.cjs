'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const Money = require('../money-core.js');

const STAGED = path.resolve(__dirname, '../staged/docs');

function loadModule(relPath, withMoneyCore) {
  const src = fs.readFileSync(path.join(STAGED, relPath), 'utf8');
  const ctx = { Intl, Date, Math, Number, String, Array, Object, Set, Map, JSON, Promise, Error, BigInt, console };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  if (withMoneyCore) ctx.OCMoneyCore = Money;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return ctx;
}

for (const withCore of [false, true]) {
  const mode = withCore ? 'with OCMoneyCore (dinero-v2-bigint)' : 'standalone fallback';

  test(`caja-chica cuadrarCaja (${mode}): exact cents without binary float drift`, () => {
    const ctx = loadModule('caja-chica.js', withCore);
    const r = ctx.AMG.CajaChica.cuadrarCaja({
      apertura: 1.005,   // naive gave 100 instead of 101
      ingresos: 35.855,  // naive gave 3585 instead of 3586
      egresos: 0,
      retiros: 0,
      contado: 36.87,
      tolerancia: 0,
    });
    assert.equal(r.esperadoCentavos, 3687);
    assert.equal(r.contadoCentavos, 3687);
    assert.equal(r.diferenciaCentavos, 0);
    assert.equal(r.estado, 'exacto');
    assert.equal(r.alerta, false);
  });

  test(`commissions-by-person (${mode}): exact cents on 1.005 and 35.855`, () => {
    const src = fs.readFileSync(path.join(STAGED, 'commissions-by-person.js'), 'utf8');
    const fnStart = src.indexOf('function cents(n)');
    const fnEnd = src.indexOf('\n  function add(a, b)', fnStart);
    const root = withCore ? { OCMoneyCore: Money } : {};
    const cents = new Function('root', src.slice(fnStart, fnEnd) + '\nreturn cents;')(root);
    assert.equal(cents(1.005), 101);
    assert.equal(cents(35.855), 3586);
    assert.equal(cents(1e-7), 0);
    assert.equal(cents(NaN), null);
  });

  test(`cartera saldoDeCliente (${mode}): exact cents on 1.005 cargo and 1.01 abono`, () => {
    const hechos = [
      { id: 'c1', tipo: 'cartera_cargo', fecha: 1700000000000, datos: { clienteId: 'cli1', monto: 1.005, motivo: 'Fiado' } },
      { id: 'a1', tipo: 'cartera_abono', fecha: 1700000001000, datos: { clienteId: 'cli1', monto: 1.01, motivo: 'Pago' } },
    ];
    const ctx = loadModule('cartera.js', withCore);
    ctx.AMG = ctx.AMG || {};
    ctx.AMG.Hechos = { todos: async () => hechos.slice(), verificarCadenas: async () => ({ ok: true }) };
    return ctx.AMG.Cartera.saldoDeCliente('cli1').then((st) => {
      assert.equal(st.saldo, 0);
    });
  });

  test(`plan-pagos crearPlan (${mode}): rejects fractional cents cleanly and accepts exact 1.005?`, async () => {
    const ctx = loadModule('plan-pagos.js', withCore);
    ctx.AMG = ctx.AMG || {};
    ctx.AMG.Hechos = { todos: async () => [], registrar: async () => ({ id: 'ok' }) };
    await assert.rejects(
      () => ctx.AMG.PlanPagos.crearPlan('cli1', { montoTotal: 1.005, numCuotas: 2, frecuencia: 'mensual' }),
      /importe en centavos/
    );
    const created = await ctx.AMG.PlanPagos.crearPlan('cli1', { montoTotal: 100, numCuotas: 3, frecuencia: 'mensual' });
    assert.ok(created);
  });
}
