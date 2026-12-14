'use strict';

const { statement } = require('./statement.cjs');

function dayNumber(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date.getTime() / 86400000;
}

// Due dates must come from the original obligation or an explicitly linked term.
function aging(view, cutoff, dueDatesByChargeId = new Map()) {
  const result = statement(view);
  if (result.status !== 'ready') return result;
  const day = dayNumber(cutoff);
  if (day === null) return { status: 'pending' };

  const buckets = { current: 0, days1to30: 0, days31to60: 0, days61to90: 0, over90: 0, undated: 0 };
  for (const row of result.rows) {
    if (row.tipo !== 'cargo' || !row.remainder) continue;
    const due = dayNumber(dueDatesByChargeId.get(row.id));
    if (due === null) {
      buckets.undated += row.remainder;
      continue;
    }
    const days = day - due;
    const bucket = days <= 0 ? 'current' : days <= 30 ? 'days1to30'
      : days <= 60 ? 'days31to60' : days <= 90 ? 'days61to90' : 'over90';
    buckets[bucket] += row.remainder;
  }
  return { status: 'ready', cutoff, buckets, chargesOpen: result.chargesOpen,
    unapplied: result.unapplied, due: result.due, credit: result.credit };
}

module.exports = { aging };
