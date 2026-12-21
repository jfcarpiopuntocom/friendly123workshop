# `money-core` Candidate — `dinero.js` v2.0.2 (`bigint`) + RFC 8785 `canonicalJson` (2026-12-21)

Workshop candidate derived from the executed lab benchmark:
- `friendly123lab` commit `52735b6` (`projects/money-benchmark-20261221/REPORT.md`)
- Production `friendly-123` HEAD `2558774` **NOT modified**.

## Contents

- `vendor/dinero-bigint.production.js` — unmodified UMD production build from `dinero.js@2.0.2` (`dist/umd/bigint/index.production.js`, 19,239 B raw / 5,204 B gzipped).
  - SHA-256: `c8507befff3183ec157474955e51abcff1e9304386a5fad0c2feebb3dd06000d`
- `money-core.js` — pure UMD adapter (`OCMoneyCore`), zero DOM/storage/network/clock:
  - `ENGINE = "dinero-2.0.2-bigint-half-up"`
  - `parseDecimal(value)` — exact `{ int: BigInt, scale }` parser supporting scientific notation (`1e-7`)
  - `toCentsBig(value)` / `toCents(value)` — commercial symmetric `halfAwayFromZero` rounding (so `-1.005` reverses to `-101¢`), throws `RangeError` if outside `Number.isSafeInteger`
  - `mulHalfUpCentsBig(value, factor)` / `mulHalfUpCents(value, factor)` — exact decimal multiplication (`0.50 × 1.15 → 58¢`, `0.10 × 0.15 → 2¢`, `0.335 × 3 → 101¢`)
  - `allocateCentsBig(totalCents, ratios)` / `allocateCents(totalCents, ratios)` — sum-preserving positive/negative splits via `dinero.js` `allocate`
  - `canonicalJson(value)` — RFC 8785-aligned JSON serializer fixing the invalid-JSON bug in `friendly-123/docs/core/payout-ledger.js` `stableJSON()` (`undefined` properties and array elements)
  - `formatUSD(cents, locale = "es-EC")` — display-only `Intl.NumberFormat` helper
- `test/money-core.test.cjs` — RED/GREEN contract test suite (6 tests, 1,900 installment conservation cases + negative reversals + real `payout-ledger.js` RED check)
- `test-output.txt` — last executed TAP output (**6/6 PASS, 0 fail, 0 skipped**)

## Note on `dinero.js` v2.0.2 `bigint` API

First test run caught a real type constraint: `dinero.js` v2.0.2 `bigint` build requires `scale` and `targetScale` to be `BigInt` (`2n`, not `2`), otherwise `transformScale`/`allocate` throw `TypeError: Cannot mix BigInt and other types`. Fixed in `money-core.js` before saving GREEN output.

## Reproduce

```bash
set -o pipefail && node --test projects/money-core-candidate-20261221/test/money-core.test.cjs
```

## Promotion Checklist (only after JFC approval)

1. Vendor `dinero-bigint.production.js` into `docs/vendor/` of `friendly-123`.
2. Reuse `OCMoneyCore.canonicalJson` inside `docs/core/payout-ledger.js` (replacing broken `stableJSON`).
3. Replace naive `Math.round(Number(n) * 100)` calls in `sales-audit.js`, `cartera.js`, `plan-pagos.js`, `caja-chica.js`, `commissions-by-person.js` for **new operations** only, keeping historical facts untouched.
4. Run full money/commissions/fiados regression suite + browser verification before live rollout.
