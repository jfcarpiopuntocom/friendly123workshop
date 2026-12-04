'use strict';

// Read-only projection from the existing role-filtered Cartera response.
function statement(view) {
  if (view.puedeExportar !== true) return { status: 'restricted' };
  if (view.historialEnConflicto || view.saldoProvisional || view.conflictosAplicacion || view.consumosEnRevision ||
      view.integridad?.ok !== true || !Array.isArray(view.historial)) return { status: 'pending' };

  function cents(value) {
    if (!Number.isFinite(value)) return null;
    const rounded = Math.round(value * 100);
    return Number.isSafeInteger(rounded) && Math.abs(rounded / 100 - value) < 1e-8
      ? rounded : null;
  }

  const totals = { charges: 0, payments: 0, chargesOpen: 0, unapplied: 0 };
  const rows = [];
  for (const movement of view.historial) {
    const { id, tipo, fecha, motivo } = movement;
    const charge = tipo === 'cargo';
    if (!charge && tipo !== 'abono') return { status: 'pending' };
    const amount = cents(movement.monto);
    const remainder = cents(charge ? movement.pendiente : movement.sinAsignar);
    if (amount === null || remainder === null || remainder < 0 || remainder > amount)
      return { status: 'pending' };

    totals[charge ? 'charges' : 'payments'] += amount;
    totals[charge ? 'chargesOpen' : 'unapplied'] += remainder;
    rows.push({ id, tipo, fecha, motivo, amount, applied: amount - remainder, remainder });
  }

  const balance = cents(view.saldo);
  if (!Object.values(totals).every(Number.isSafeInteger) ||
      balance === null || balance !== totals.payments - totals.charges ||
      balance !== totals.unapplied - totals.chargesOpen) return { status: 'pending' };
  return { status: 'ready', rows, ...totals, due: Math.max(0, -balance), credit: Math.max(0, balance) };
}

module.exports = { statement };
