'use strict';

const { statement } = require('./statement.cjs');

function renderStatement(view, { customer, locale = 'es-EC', currency = 'USD' } = {}) {
  const model = statement(view);
  if (model.status !== 'ready') return model;

  const es = locale.startsWith('es');
  const t = es ? {
    title: 'Estado de cuenta', cut: 'Al corte de este dispositivo', due: 'Saldo por cobrar', credit: 'Crédito a favor',
    open: 'Consumos por aplicar', unapplied: 'Abonos sin asignar', date: 'Fecha',
    movement: 'Movimiento', amount: 'Importe vigente', applied: 'Aplicado',
    remainder: 'Sin aplicar', charge: 'Consumo', payment: 'Abono', empty: 'Sin movimientos',
  } : {
    title: 'Account statement', cut: 'As of this device’s latest available records', due: 'Balance due', credit: 'Customer credit',
    open: 'Unpaid purchases', unapplied: 'Unallocated payments', date: 'Date',
    movement: 'Transaction', amount: 'Current amount', applied: 'Applied',
    remainder: 'Unallocated', charge: 'Purchase', payment: 'Payment', empty: 'No transactions',
  };
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'America/Guayaquil' });
  const html = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[ch]);
  const formatMoney = cents => html(money.format(cents / 100));
  const totals = [[t.due, model.due], [t.credit, model.credit], [t.open, model.chargesOpen],
    [t.unapplied, model.unapplied]].map(([label, cents]) =>
    '<div><dt>' + label + '</dt><dd>' + formatMoney(cents) + '</dd></div>').join('');
  const rows = model.rows.map(row => {
    const when = new Date(row.fecha);
    const description = row.tipo === 'cargo' ? t.charge : t.payment;
    return '<tr><td>' + (row.fecha > 0 && Number.isFinite(when.getTime()) ? html(date.format(when)) : '—') +
      '</td><th scope="row">' + description + (row.motivo ? ' · ' + html(row.motivo) : '') +
      '</th><td>' + formatMoney(row.amount) + '</td><td>' + formatMoney(row.applied) +
      '</td><td>' + formatMoney(row.remainder) + '</td></tr>';
  }).join('');
  return { status: 'ready', html: '<!doctype html><html lang="' + html(locale) +
    '"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + t.title + '</title><style>' +
    'body{font:1rem system-ui,sans-serif;color:#172634;background:white;margin:1rem auto;padding:0 1rem;max-width:52rem}' +
    'dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr));gap:.75rem}dd{margin:.25rem 0;font-weight:700}' +
    '.scroll{overflow:auto}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:.45rem;border-bottom:1px solid #bcc4cc}' +
    'td:nth-child(n+3){white-space:nowrap;font-variant-numeric:tabular-nums;text-align:right}' +
    '@media print{body{margin:0;padding:0;max-width:none}.scroll{overflow:visible}thead{display:table-header-group}tr{break-inside:avoid}}' +
    '</style><main><h1>' + t.title + '</h1><p>' + html(customer) + '</p><p>' + t.cut + '</p><dl>' + totals +
    '</dl><div class="scroll"><table><thead><tr>' + [t.date,t.movement,t.amount,t.applied,t.remainder]
      .map(label => '<th scope="col">' + label + '</th>').join('') + '</tr></thead><tbody>' +
    (rows || '<tr><td colspan="5">' + t.empty + '</td></tr>') + '</tbody></table></div></main></html>' };
}
async function fetchStatement({ customerId, customer, locale, currentScope, fetch }) {
  const scope = currentScope();
  if (!scope?.key || !['dueno', 'admin'].includes(scope.role)) return { status: 'restricted' };
  const stillAuthorized = () => {
    const current = currentScope();
    return current?.key === scope.key && current.role === scope.role;
  };
  const id = String(customerId);
  try {
    const response = await fetch('/api/clientes/carteras?' + new URLSearchParams({ id }));
    if (!stillAuthorized()) return { status: 'restricted' };
    if (!response.ok) return { status: response.status === 403 ? 'restricted' : 'pending' };
    const { resultados } = await response.json();
    if (!stillAuthorized()) return { status: 'restricted' };
    const info = resultados?.find(row => row.id === id)?.info;
    return info ? renderStatement(info, { customer, locale }) : { status: 'pending' };
  } catch {
    return { status: stillAuthorized() ? 'pending' : 'restricted' };
  }
}

module.exports = { fetchStatement, renderStatement };
