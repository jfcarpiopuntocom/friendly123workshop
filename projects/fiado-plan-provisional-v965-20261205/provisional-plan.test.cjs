'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const {
  transformCartera,
  transformPlanPagos,
  transformPlanPagosUI,
  transformAppInline
} = require('./apply-provisional-plan.cjs');

assert.ok(process.env.PRODUCT_DIR, 'PRODUCT_DIR must point to exact isolated product checkout');
const root = path.resolve(process.env.PRODUCT_DIR);

const base = {
  cartera: fs.readFileSync(path.join(root, 'docs/cartera.js'), 'utf8'),
  plan: fs.readFileSync(path.join(root, 'docs/plan-pagos.js'), 'utf8'),
  planUi: fs.readFileSync(path.join(root, 'docs/plan-pagos-ui.js'), 'utf8'),
  appInline: fs.readFileSync(path.join(root, 'src/app/app-inline-01.js'), 'utf8')
};

const cand = {
  cartera: transformCartera(base.cartera),
  plan: transformPlanPagos(base.plan),
  planUi: transformPlanPagosUI(base.planUi),
  appInline: transformAppInline(base.appInline)
};

const T_PLAN = Date.UTC(2026, 11, 1, 15, 0, 0);
const T_NOW = Date.UTC(2026, 11, 3, 15, 0, 0);

const fact = (id, tipo, datos, ts = T_PLAN) => ({ id, tipo, ts, datos });
const charge = fact('charge-1', 'cartera_cargo', { clienteId: 'c1', monto: 35, motivo: 'Fiado' }, T_PLAN - 60000);
const schedule = fact(
  'plan-1',
  'plan_pago_creado',
  {
    clienteId: 'c1',
    montoTotal: 35,
    numCuotas: 1,
    montoCuota: 35,
    primerVencimiento: '2026-12-02T12:00:00Z',
    frecuencia: 'mensual'
  },
  T_PLAN
);

async function probePlan(srcSet, hs, { integrityOk = true, batch = false } = {}) {
  const window = {
    AMG: {
      Hechos: {
        todos: async () => hs,
        verificarCadenas: async () => (integrityOk ? { ok: true } : { ok: false, razon: 'hash mismatch' })
      }
    }
  };
  const ctx = { window, console, Date };
  vm.runInNewContext(srcSet.cartera, ctx);
  vm.runInNewContext(srcSet.plan, ctx);
  const P = window.AMG.PlanPagos;
  const C = window.AMG.Cartera;
  const status = batch ? (await P.estadosDePlanes(['c1'], T_NOW))[0] : await P.estadoDelPlan('c1', T_NOW);
  const saldoInfo = await C.saldoDeCliente('c1');
  return { status, saldoInfo };
}

function extractPintarSaldoCartera(appInlineSrc) {
  const start = appInlineSrc.indexOf('async function pintarSaldoCartera(');
  assert.ok(start > 0);
  let depth = 0;
  let end = -1;
  for (let i = appInlineSrc.indexOf('{', start); i < appInlineSrc.length; i++) {
    if (appInlineSrc[i] === '{') depth++;
    else if (appInlineSrc[i] === '}' && --depth === 0) {
      end = i + 1;
      break;
    }
  }
  assert.ok(end > start);
  return appInlineSrc.slice(start, end);
}

async function renderCustomerCard(appInlineSrc, info, locale) {
  const fnSrc = extractPintarSaldoCartera(appInlineSrc);
  const el = { __carteraLectura: 0, innerHTML: '' };
  const fn = new Function(
    'document', 'fetch', 'API', 'window', 'escHtml', 'argHtml', 't', 'fmtMoney', 'esDueno',
    '_credExpOverride', '_accionesVinculoCartera', '_estadoConsumoCartera',
    fnSrc + '\nreturn pintarSaldoCartera;'
  )(
    { getElementById: () => el },
    async () => ({ ok: true, json: async () => info }),
    '/api',
    { OCI18n: { locale: () => locale } },
    (s) => String(s),
    (s) => JSON.stringify(String(s)),
    (k) => k,
    (n) => '$' + Number(n).toFixed(2),
    true,
    () => '',
    () => '',
    () => ''
  );
  await fn('c1');
  return el.innerHTML;
}

function runAdornar(planUiSrc, estadoObj, locale) {
  const created = [];
  const el = {
    id: 'cartera-c1',
    children: [],
    appendChild(node) { this.children.push(node); created.push(node); }
  };
  const document = {
    head: { appendChild() {} },
    body: { appendChild() {} },
    createElement(tag) {
      return { tag, id: '', className: '', style: {}, textContent: '', addEventListener() {} };
    },
    getElementById(id) { return id === 'cartera-c1' ? el : null; }
  };
  const window = {
    document,
    OCI18n: { locale: () => locale },
    OCAuth: { rolActual: () => 'dueno', usuarioActual: () => ({ id: 'u1', nombre: 'Owner' }) },
    OCTienda: { cuadernoId: () => 'nb1', licenciaActual: () => 'LIC1' },
    AMG: {
      Cartera: { alertaActiva: () => true },
      PlanPagos: {
        estadoDelPlan: async () => estadoObj,
        fechaEnPalabras: () => 'Dec 2'
      }
    },
    pintarSaldoCartera() { return Promise.resolve(true); },
    addEventListener() {}
  };
  vm.runInNewContext(planUiSrc, { window, document, console, Date, setTimeout, Promise, localStorage: { getItem: () => null } });
  return window.pintarSaldoCartera('c1', undefined, estadoObj).then(async () => {
    await new Promise((r) => setTimeout(r, 10));
    return created;
  });
}

test('1. RED -> GREEN: saldoProvisional with saldo >= 0 and broken integrity never claim green paid-off', async () => {
  const conflictA = fact('pay-1', 'cartera_abono', { clienteId: 'c1', monto: 20, motivo: 'Abono', opId: 'customer-payment:conflict-1' }, T_PLAN + 1000);
  const conflictB = fact('pay-2', 'cartera_abono', { clienteId: 'c1', monto: 25, motivo: 'Abono', opId: 'customer-payment:conflict-1' }, T_PLAN + 2000);
  const hs = [charge, schedule, conflictA, conflictB];
  const before = JSON.stringify(hs);

  const red = await probePlan(base, hs);
  assert.equal(red.saldoInfo.saldo, 10);
  assert.equal(red.saldoInfo.saldoProvisional, true);
  assert.equal(red.status.estado, 'cumplido', 'baseline bug confirmed: provisional +10 falsely returns cumplido');

  for (const batch of [false, true]) {
    const green = await probePlan(cand, hs, { batch });
    assert.equal(green.status.estado, 'en_revision');
    assert.equal(green.status.provisional, true);
    assert.equal(green.status.saldoProvisional, true);
    assert.equal(green.status.diferencia, null);
    assert.equal(green.status.razonProvisional, 'saldo_provisional');
  }

  const paidFull = fact('pay-full', 'cartera_abono', { clienteId: 'c1', monto: 35, motivo: 'Full', opId: 'customer-payment:full-1' }, T_PLAN + 1000);
  const redInt = await probePlan(base, [charge, schedule, paidFull], { integrityOk: false });
  assert.equal(redInt.status.estado, 'cumplido', 'baseline bug confirmed: broken integrity falsely returns cumplido');
  const greenInt = await probePlan(cand, [charge, schedule, paidFull], { integrityOk: false });
  assert.equal(greenInt.status.estado, 'en_revision');
  assert.equal(greenInt.status.integridadPendiente, true);
  assert.equal(greenInt.status.razonProvisional, 'integridad_pendiente');

  const greenClean = await probePlan(cand, [charge, schedule, paidFull], { integrityOk: true });
  assert.equal(greenClean.status.estado, 'cumplido');
  assert.equal(greenClean.status.proximoVencimiento, null);

  assert.equal(JSON.stringify(hs), before, 'no facts mutated');
});

test('2. RED -> GREEN: Customer card & Plan chip enforce non-green provisional state and Information Scent', async () => {
  const provisionalPositive = { saldo: 10, saldoProvisional: true, historial: [], integridad: { ok: true } };
  const provisionalZero = { saldo: 0, saldoProvisional: true, historial: [{ id: '1', tipo: 'abono', monto: 35 }], integridad: { ok: true } };

  for (const [locale, expectedBalanceWord] of [['en-US', 'Recorded balance'], ['es-EC', 'Saldo registrado']]) {
    const redHtml = await renderCustomerCard(base.appInline, provisionalPositive, locale);
    assert.ok(redHtml.includes('#00704A'), 'baseline bug confirmed: green color on provisional +10');
    assert.match(redHtml, /Paid · Credit balance|Pagado · Saldo a favor/);

    for (const info of [provisionalPositive, provisionalZero]) {
      const greenHtml = await renderCustomerCard(cand.appInline, info, locale);
      assert.ok(!greenHtml.includes('#00704A'), 'must not use green #00704A');
      assert.ok(!greenHtml.includes('#00C87A'), 'must not use green #00C87A');
      assert.ok(greenHtml.includes('#19354B'), 'uses neutral high-contrast slate #19354B');
      assert.ok(greenHtml.includes(expectedBalanceWord), 'shows honest recorded balance wording');
      assert.doesNotMatch(greenHtml, /Pagado|Paid|Cuenta saldada|Account settled|Saldo a favor|Credit balance/);
    }
  }

  const redNodes = await runAdornar(base.planUi, { hayPlan: true, estado: 'cumplido', diferencia: 0 }, 'en-US');
  const redChip = redNodes.find((n) => n.id === 'pp-chip-c1');
  assert.equal(redChip.style.background, '#00C87A');

  for (const [locale, estadoObj, expectedText] of [
    ['en-US', { hayPlan: true, estado: 'en_revision', provisional: true, razonProvisional: 'saldo_provisional', diferencia: null }, 'Verify balance'],
    ['es-EC', { hayPlan: true, estado: 'en_revision', provisional: true, razonProvisional: 'saldo_provisional', diferencia: null }, 'Verificar saldo'],
    ['en-US', { hayPlan: true, estado: 'en_revision', provisional: true, fechaAmbigua: true, razonProvisional: 'fecha_ambigua', diferencia: null }, 'Verify plan dates'],
    ['es-EC', { hayPlan: true, estado: 'en_revision', provisional: true, fechaAmbigua: true, razonProvisional: 'fecha_ambigua', diferencia: null }, 'Verificar fechas']
  ]) {
    const greenNodes = await runAdornar(cand.planUi, estadoObj, locale);
    const chip = greenNodes.find((n) => n.id === 'pp-chip-c1');
    assert.ok(chip, 'chip rendered');
    assert.equal(chip.style.background, '#19354B', 'non-green slate chip background');
    assert.equal(chip.textContent, expectedText, 'high-scent action label without guessed delta');
  }
});

test('3. RED -> GREEN: alias payment pairs straddling plan creation never depend on ID sort order', async () => {
  const opId = 'customer-payment:straddle-1';
  const beforePlanTs = T_PLAN - 5000;
  const afterPlanTs = T_PLAN + 5000;

  const orderA = [
    charge, schedule,
    fact('a-1', 'cartera_abono', { clienteId: 'c1', monto: 10, motivo: 'Abono', opId }, beforePlanTs),
    fact('z-1', 'cartera_abono', { clienteId: 'c1', monto: 10, motivo: 'Abono', opId }, afterPlanTs)
  ];
  const orderB = [
    charge, schedule,
    fact('z-1', 'cartera_abono', { clienteId: 'c1', monto: 10, motivo: 'Abono', opId }, beforePlanTs),
    fact('a-1', 'cartera_abono', { clienteId: 'c1', monto: 10, motivo: 'Abono', opId }, afterPlanTs)
  ];

  const redA = await probePlan(base, orderA);
  const redB = await probePlan(base, orderB);
  assert.equal(redA.status.abonadoDesdeElPlan, 0);
  assert.equal(redB.status.abonadoDesdeElPlan, 10, 'baseline bug confirmed: arbitrary ID order changes plan paid amount');

  for (const hs of [orderA, orderA.slice().reverse(), orderB, orderB.slice().reverse()]) {
    for (const batch of [false, true]) {
      const before = JSON.stringify(hs);
      const r = await probePlan(cand, hs, { batch });
      assert.equal(r.saldoInfo.saldo, -25);
      assert.equal(r.saldoInfo.saldoProvisional, false);
      assert.equal(r.status.estado, 'en_revision');
      assert.equal(r.status.provisional, true);
      assert.equal(r.status.fechaAmbigua, true);
      assert.equal(r.status.razonProvisional, 'fecha_ambigua');
      assert.equal(r.status.diferencia, null);
      assert.equal(JSON.stringify(hs), before);
    }
  }

  const bothAfter = [
    charge, schedule,
    fact('a-1', 'cartera_abono', { clienteId: 'c1', monto: 10, motivo: 'Abono', opId }, T_PLAN + 1000),
    fact('z-1', 'cartera_abono', { clienteId: 'c1', monto: 10, motivo: 'Abono', opId }, T_PLAN + 9000)
  ];
  const rAfter = await probePlan(cand, bothAfter);
  assert.equal(rAfter.status.estado, 'atrasado');
  assert.equal(rAfter.status.abonadoDesdeElPlan, 10);
  assert.equal(rAfter.status.diferencia, -25);

  const bothBefore = [
    charge, schedule,
    fact('a-1', 'cartera_abono', { clienteId: 'c1', monto: 10, motivo: 'Abono', opId }, T_PLAN - 9000),
    fact('z-1', 'cartera_abono', { clienteId: 'c1', monto: 10, motivo: 'Abono', opId }, T_PLAN - 1000)
  ];
  const rBefore = await probePlan(cand, bothBefore);
  assert.equal(rBefore.status.estado, 'atrasado');
  assert.equal(rBefore.status.abonadoDesdeElPlan, 0);
  assert.equal(rBefore.status.diferencia, -35);

  const settledDespiteStraddle = [
    ...orderA,
    fact('pay-rest', 'cartera_abono', { clienteId: 'c1', monto: 25, motivo: 'Rest', opId: 'customer-payment:rest-1' }, T_PLAN + 10000)
  ];
  const rSettled = await probePlan(cand, settledDespiteStraddle);
  assert.equal(rSettled.saldoInfo.saldo, 0);
  assert.equal(rSettled.status.estado, 'cumplido');
});

test('4. RED -> GREEN: legacy facts with h.fecha and NO h.ts remain compatible without rewriting history', async () => {
  const legacyNumeric = { id: 'leg-num', tipo: 'cartera_abono', fecha: T_PLAN + 1000, datos: { clienteId: 'c1', monto: 10, motivo: 'Legacy num' } };
  const legacyIso = { id: 'leg-iso', tipo: 'cartera_abono', fecha: new Date(T_PLAN + 5000).toISOString(), datos: { clienteId: 'c1', monto: 5, motivo: 'Legacy iso' } };
  const legacyBefore = { id: 'leg-old', tipo: 'cartera_abono', fecha: T_PLAN - 86400000, datos: { clienteId: 'c1', monto: 4, motivo: 'Legacy old' } };
  const hs = [charge, schedule, legacyNumeric, legacyIso, legacyBefore];
  const before = JSON.stringify(hs);

  const red = await probePlan(base, hs);
  assert.equal(red.status.abonadoDesdeElPlan, 0, 'baseline #156 regression confirmed: legacy h.fecha without ts silently dropped');

  for (const batch of [false, true]) {
    const green = await probePlan(cand, hs, { batch });
    assert.equal(green.saldoInfo.saldo, -16);
    assert.equal(green.status.abonadoDesdeElPlan, 15);
    assert.equal(green.status.diferencia, -20);
    assert.equal(green.status.estado, 'atrasado');
  }

  const legacyDateAfter = { id: 'leg-day-after', tipo: 'cartera_abono', fecha: '2026-12-02', datos: { clienteId: 'c1', monto: 10, motivo: 'Day after' } };
  const rDayAfter = await probePlan(cand, [charge, schedule, legacyDateAfter]);
  assert.equal(rDayAfter.status.abonadoDesdeElPlan, 10);
  assert.equal(rDayAfter.status.estado, 'atrasado');

  const legacyDateBefore = { id: 'leg-day-before', tipo: 'cartera_abono', fecha: '2026-11-30', datos: { clienteId: 'c1', monto: 10, motivo: 'Day before' } };
  const rDayBefore = await probePlan(cand, [charge, schedule, legacyDateBefore]);
  assert.equal(rDayBefore.status.abonadoDesdeElPlan, 0);

  const dPlan = new Date(T_PLAN);
  const sameLocalYmd = `${dPlan.getFullYear()}-${String(dPlan.getMonth() + 1).padStart(2, '0')}-${String(dPlan.getDate()).padStart(2, '0')}`;
  const legacySameDay = { id: 'leg-day-same', tipo: 'cartera_abono', fecha: sameLocalYmd, datos: { clienteId: 'c1', monto: 10, motivo: 'Same day' } };
  const rSameDay = await probePlan(cand, [charge, schedule, legacySameDay]);
  assert.equal(rSameDay.status.estado, 'en_revision');
  assert.equal(rSameDay.status.fechaAmbigua, true);

  assert.equal(JSON.stringify(hs), before, 'no legacy facts mutated');
});

test('5. Preserves #1158 final-installment rounding and avisarDesdeDias grace policy', async () => {
  const roundingPlan = fact(
    'plan-round',
    'plan_pago_creado',
    {
      clienteId: 'c1',
      montoTotal: 10,
      numCuotas: 3,
      montoCuota: 3.33,
      primerVencimiento: '2026-09-02T12:00:00Z',
      frecuencia: 'mensual',
      avisarDesdeDias: 5
    },
    T_PLAN
  );
  const r = await probePlan(cand, [charge, roundingPlan]);
  assert.equal(r.status.esperadoAHoy, 10, 'final installment reconciles to agreed $10.00 total');
  assert.equal(r.status.avisarDesdeDias, 5, 'grace setting preserved untouched');
});

test('6. RED -> GREEN (Graceful Degradation): async Cartera failure keeps active plan visible as en_revision', async () => {
  const hs = [charge, schedule];
  async function probeWithBrokenCartera(planSrc) {
    const window = {
      AMG: {
        Hechos: {
          todos: async () => hs,
          verificarCadenas: async () => ({ ok: true })
        },
        Cartera: {
          saldoDeCliente: async () => { throw new Error('transient IDB read error'); },
          saldoDesdeHechos: async () => { throw new Error('transient projection error'); }
        }
      }
    };
    vm.runInNewContext(planSrc, { window, console, Date });
    return window.AMG.PlanPagos.estadoDelPlan('c1', T_NOW);
  }

  const red = await probeWithBrokenCartera(base.plan);
  assert.equal(red.hayPlan, false, 'baseline bug confirmed: async Cartera failure erases active plan');
  assert.equal(red.estado, 'sin_plan');

  const green = await probeWithBrokenCartera(cand.plan);
  assert.equal(green.hayPlan, true);
  assert.equal(green.estado, 'en_revision');
  assert.equal(green.integridadPendiente, true);
  assert.equal(green.montoCuota, 35);
});
