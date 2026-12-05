'use strict';

// Schedule for a customer-level plan. Each row is a commitment, not a purchase.
function schedule(plan, sumarPeriodos) {
  if (!plan) return { status: 'no-plan' };
  const { montoTotal, montoCuota, numCuotas, frecuencia, primerVencimiento, diaAncla } = plan;
  const total = Math.round(montoTotal * 100);
  const regular = Math.round(montoCuota * 100);
  if (!Number.isSafeInteger(total) || !Number.isSafeInteger(regular) ||
      !Number.isSafeInteger(numCuotas) || numCuotas < 1 || numCuotas > 1200 ||
      total <= 0 || regular <= 0 ||
      !['mensual', 'quincenal', 'semanal'].includes(frecuencia) ||
      !Number.isFinite(Date.parse(primerVencimiento))) return { status: 'pending' };

  const last = total - regular * (numCuotas - 1);
  if (!Number.isSafeInteger(last) || last <= 0) return { status: 'pending' };

  const installments = [];
  for (let index = 0; index < numCuotas; index++) {
    const date = sumarPeriodos(primerVencimiento, frecuencia, index, diaAncla);
    if (!Number.isFinite(date.getTime())) return { status: 'pending' };
    const [year, month, day] = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
    const due = [String(year).padStart(4, '0'), String(month).padStart(2, '0'),
      String(day).padStart(2, '0')].join('-');
    installments.push({ due, cents: index === numCuotas - 1 ? last : regular });
  }
  return { status: 'ready', total, installments };
}

function planBalance(calendar, state, cutoff) {
  if (calendar.status !== 'ready') return { status: calendar.status };
  const paid = Math.round(state.abonadoDesdeElPlan * 100);
  if (state.hayPlan !== true || Math.round(state.montoTotal * 100) !== calendar.total ||
      !Number.isSafeInteger(paid) || paid < 0 ||
      typeof cutoff !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(cutoff)) return { status: 'pending' };
  const date = new Date(cutoff + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== cutoff)
    return { status: 'pending' };

  let remainingPayment = paid;
  const totals = { overdue: 0, dueToday: 0, future: 0, oldestOverdue: null };
  for (const installment of calendar.installments) {
    const covered = Math.min(remainingPayment, installment.cents);
    remainingPayment -= covered;
    const outstanding = installment.cents - covered;
    if (!outstanding) continue;
    if (installment.due < cutoff) {
      totals.overdue += outstanding;
      totals.oldestOverdue ??= installment.due;
    } else if (installment.due === cutoff) {
      totals.dueToday += outstanding;
    } else {
      totals.future += outstanding;
    }
  }
  return { status: 'ready', ...totals, excessPayments: remainingPayment };
}

module.exports = { schedule, planBalance };
