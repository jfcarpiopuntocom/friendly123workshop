# Belén v0.9.46 · Unified Workshop Candidate (Layers A + B + C + D + Legacy Fence)

- **Base product commit:** `f24c61076f4618142b2cf208b490521c44c40599` (`v0.9.46`, offline preview shell only — do not publish without new shell/version identity and explicit release authorization).
- **Unified layers (7 source files, 12 built files):**
  1. **Layer A (`51c5f163`):** `#sold-products-fold` collapsible Sold product grid (`docs/index.html`, `docs/i18n.js`), UI2 search filter `setProperty("display", ..., "important")` (`src/app/app-inline-01.js`), `[data-belen-fold]` black 9x9 chevron with `>=44px` touch targets on Sold + Commissions directory/ranking (`docs/ui2.css`, `src/app/app-inline-01.js`), base confirmed-$0 hiding (`docs/core/commission-history.js`, `src/app/app-inline-01.js`, `src/dashboard/dashboard-main.js`), and `generacionSesionPlanes` payment session fence (`docs/plan-pagos-ui.js`).
  2. **Layer B (`46af07e9`):** `visibleCommissionRows`, `v.reparto` protection, and `"Commission details"` / `"Detalle de comisiones"` label.
  3. **Layer C (`77833e50` + row-level parity fix):** Preserve `unknownGross > 0` / `r.gross === null` (non-comisionista views), `__f123_cliente_por_verificar__`, and `__f123_comisionista_por_verificar__` in **both** `visibleCommissionGroups` and `visibleCommissionRows`, plus truthful empty-state messages (`"No commission groups to display."` / `"No verified groups to display."` in EN & ES) in both `commission-history.js` and `app-inline-01.js`.
  4. **Layer D (`751356b9`):** `commissionZeroContextKnown(v)` so sales missing valid `comisionPct`/`precioUnit`/`cantidad` (unless `noCommission === true`) are never hidden as confirmed `$0`, matching Dashboard's `comisionesConImportePendiente`.
  5. **Supplemental Legacy Fence (`53f9d468`, reconciled with `generacionSesionPlanes`):** Preserves notebook identity and generation fencing when IndexedDB/SubtleCrypto fall back to legacy storage, while scoping the post-POST fence inside direct payments (`!conservarIntencion`) so two-phase allocations preserve the structured `F123_REFERENCIA_PAGO_NO_GUARDADA` / `cobroConfirmado: true` contract.

## Runbook (Isolated Checkout)

`candidate.patch` uses standard `-U3` context (plain `git apply` works without `--unidiff-zero`):

```bash
git -c core.autocrlf=false apply candidate.patch
node scripts/build-app-entry.cjs
node scripts/build-dashboard-entry.cjs
node scripts/build-min-scripts.cjs
node scripts/gen-manifest.js
node scripts/build-app-entry.cjs --check
node scripts/build-dashboard-entry.cjs --check
```

## Verification Gates

Run against the exact rebuilt checkout (`CHECKOUT_DIR`):

```bash
node exact-real-ledger.test.cjs CHECKOUT_DIR
node exact-monthly.test.cjs CHECKOUT_DIR
node commission-host-empty-gate.cjs CHECKOUT_DIR
node run-unified-gates.cjs CHECKOUT_DIR
node belen-payment-session.native.cjs CHECKOUT_DIR/docs chromium fixed
node belen-payment-session.native.cjs CHECKOUT_DIR/docs chromium fixed-aba
node belen-payment-session.native.cjs CHECKOUT_DIR/docs webkit fixed
node belen-payment-session.native.cjs CHECKOUT_DIR/docs webkit fixed-aba
LAB_PAYMENT_ASSET=plan-pagos-ui.min.js node belen-payment-session.native.cjs CHECKOUT_DIR/docs chromium fixed-aba
LAB_PAYMENT_ASSET=plan-pagos-ui.min.js node belen-payment-session.native.cjs CHECKOUT_DIR/docs webkit fixed-aba
```

## Promotion Note for `friendly-123` CI

- **Expected legacy test delta (`test/commissions-orden-sin-comision.test.js:43`):** This existing v431 test fails against the unified candidate because it explicitly asserts that confirmed `$0` products remain rendered inside `#comm-sin-comision`. The Belén change intentionally hides confirmed `$0` products/groups while keeping unresolved/unknown/offset/review items and all financial totals unchanged. Update `test/commissions-orden-sin-comision.test.js` in the future `friendly-123` promotion PR so CI reflects the approved Belén behavior cleanly.
- Synthetic tests only (zero real customer data, zero production writes, zero unrelated RISK75 or `expenses-i18n-v945` changes).
- Physical hardware verification (Opera Air PC + iPhone Safari/PWA) and confirmation of real-world customer payment root cause remain mandatory before any production promotion.
