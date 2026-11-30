# Interaction cost — regression gate (29 November 2026)

## Executed source fixture
Run `node projects/interaction-cost-20261129/expenses-cost.cjs /path/to/v937 /path/to/v938`. Exact references:
- baseline: 9d1f33e3e202e18255cf06b368476cbbfc43da54
- hotfix: f63cae4b027575c1710f048a882e18a93cac95a5

18 executions of the actual Expenses function, reader and financial projections with simulated DOM/IDB/API. Evidence: `evidence/expenses-source-fixture.json`. 6 history sizes on both refs + legacy index fallback, read error and role visibility. RED cost in v937; GREEN targeted read cost in v938. Returned-true defect remains both. No real browser timing inferred. Synthetic money is $35: $20 immediate sales + $15 current eligible payments. Old, tied, and credit-expiry payments are excluded.

## Native browser gate (initial implementation)
`node projects/interaction-cost-20261129/browser-expenses.cjs /path/to/v937 red`
`node projects/interaction-cost-20261129/browser-expenses.cjs /path/to/v938 green`
Install dependencies and browser binaries in the isolated product checkouts first. The runner uses the existing product e2e helper, a fresh browser context and a synthetic local notebook; external HTTP/WS denied; SW blocked by helper. Auth fixture uses existing enterAs shortcut, not real PIN. Real nav click, native IDB, actual app asset files, trace of full and indexed reads, render and 30s dwell. No production writes. Physical iPhone PWA and SW interaction are separate mandatory gates; browser tests do not certify either.

## Rollout checklist
- Every primary nav action: PIN to screen visible; expand/collapse, filters, writes, sync and reload. Map transitive calls, native IDB reads, bytes, CPU, DOM, long tasks, p50/p95/p99, memory where supported. No invented latency budgets.
- Audit other full readers: cartera, caja chica, payment plans, reconciliation, sync. Distinguish legitimate complete scans from inappropriate interactive reads.
- Native browser execution, then instrument each additional path with its own financial/stock/visibility oracle; no universal green based on a smoke.
- Expenses incident remains open until causal navigation path is reproduced and eliminated on physical PWA. No automatic rescue from normal business operations.

All tests confined to the workshop. No product release or changes to business data.