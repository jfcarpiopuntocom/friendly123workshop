# Workshop Export — Progressive Simple→Complex Dashboard Home (`friendly-123`)

- **Base commit:** `f24c6107` (`v0.9.46` / `f123-shell-v946`)
- **Lab branch / commit:** `lab-dash-progressive-v946` (`f8f93dfb`)
- **Methodology:** Ponytail 100%, Lab → Workshop → Production (zero mutation of `friendly-123` master/origin or `D:\work\friendly-123-v937`).

## What Changed
1. **Zone 1 (`#hub-finanzas` above `.tiles` in `docs/dashboard.html`, `src/dashboard/dashboard-main.css`, `src/dashboard/dashboard-main.js`):**
   - Calm, Expenses-parity monthly financial header (`This month` + `YYYY-MM · Monthly snapshot` + inline `Today` pill).
   - 5 primary above-the-fold financial cards (`#hub-fin-core`): `Sales this month`, `Money received this month`, `Expenses this month`, `Sales less expenses`, `House after costs, split and recorded expenses` + honest 1-line split disclaimer (`#hub-fin-nota`).
   - Native progressive disclosure `<details id="hub-fin-mas">` (`min-height: 44px` summary, collapsed by default) revealing the 4 secondary Expenses cards (`Expenses (all time)`, `Margin after product costs and recorded expenses`, `Accrued commissions this month · house pays`, `Accrued house share this month · associate pays`).
   - Sorted monthly expense category `<span>` pills (`#hub-gastos-cats`) + `min-height: 44px` deep-link `<a id="hub-ver-gastos" href="#/hoy?tab=gastos">View expenses →</a>`.
2. **Zone 2 (`#hub-pulso-alertas`):** Conditional actionable alert strip (`hidden` when 0 alerts; `min-height: 44px` jump links to `#/inventario`, `#/comisiones`, `#/equipo`).
3. **Zone 3 (`#hub-areas-tit` + existing `.tiles`):** Preserves 100% of existing 7 operational tiles, DOM IDs, SIMON chips, and routes.
4. **Zone 4 (`aplicarRuta()` + i18n + `aislamiento.js` IDB prefix fix):**
   - Additive `?tab=<key>` hash query support in `aplicarRuta()` (e.g. `#/hoy?tab=gastos`) preserving browser Back natively.
   - Complete EN/ES pairs in `PARES` (`src/dashboard/dashboard-main.js`).
   - Dark-mode immunity (`@media (prefers-color-scheme: dark)` solid ink on `#FFFFFF`) and `@media print` card rules.
   - **Real pre-existing local-journal bug fixed (`src/dashboard/dashboard-main.js`):** `indexedDB.databases()` returns `aislamiento.js`-namespaced DB names (`f123::f123_hechos_db`), while the previous check only matched unprefixed `"f123_hechos_db"`, leaving local-mode `hechosFinancieros` permanently `"sin-almacen"`. Now checks `(AMG.Aislamiento.idbInstalado ? namespace + "::" : "") + "f123_hechos_db"`, preserving 8/8 `p0-belen-dashboard-hechos-browser.test.cjs` PASS AND unlocking real `Money received this month` parity in local mode.
5. **Rebuilt canonical assets:** `docs/dashboard-main.min.js` & `docs/dashboard-main.min.css` (`node scripts/build-dashboard-entry.cjs` + `--check`).
6. **New verification suite:** `test/dashboard-home-progressive-ia.test.js` (9 tests across Chromium + WebKit + strict coverage/coherence guard).

## Apply & Verify Runbook (Clean `f24c6107` Checkout)
```powershell
git -c core.autocrlf=false apply _workshop_export/candidate.patch
$env:NODE_PATH='D:\work\friendly-123-v937\node_modules'
$env:PLAYWRIGHT_BROWSERS_PATH="$env:LOCALAPPDATA\ms-playwright"
node scripts/build-dashboard-entry.cjs --check
node --test test/dashboard-home-progressive-ia.test.js
node --test test/p0-belen-dashboard-hechos-browser.test.cjs test/dashboard-values-v525.test.js test/dashboard-d2-periodos-rapidos.test.js test/dashboard-d3-ui.test.js
```

## Pre-Existing `f24c6107` Baseline Notes (Unrelated to This Patch)
Running the older regression files against unmodified `f24c6107` already exhibits 3 known pre-existing mismatches (all new Progressive Home IA assertions and all other subtests in those files pass 100%):
- `test/dashboard-hub-v462.test.js:117`: `TABLAS.hoy` predates D3 adding `'ganancia'` to `RUTAS.hoy.tablas` (subtests `(a2)`, `(b)`, `(c)`, `(d)`, `(e)` 375px & 1280px, `(f)`, `(g)` JFC visual rules all PASS).
- `test/dashboard-idioma-es-en.test.js:135`: D3 column `"Net sales"` is missing from `PARES` on `f24c6107` (EN passes 100% Chromium + WebKit; zero new strings from this patch appear in ES failures).
- `test/dashboard-v479-async-finance.test.js:31`: its synthetic IDB mock predates Hermes H6 (`tx.oncomplete` + `F123HechosChain.verificarCadenas`); real browser verification in `test/p0-belen-dashboard-hechos-browser.test.cjs` passes 8/8 (Chromium + WebKit).
