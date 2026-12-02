# I-016 · Liquidación exacta cuando el mismo `payeeId` acumula múltiples roles en una venta (`docs/core/payout-ledger.js`)

## Cornell

¿Qué corrige este hotfix en `docs/core/payout-ledger.js`? En `v0.9.54` (`34d60dd`), cuando una venta reparte comisiones en dos o más roles al mismo `payeeId` (p. ej. `vendedor` $10 + `asistente` $10 para `pA`), `buildObligations()` genera una fila por cada rol pero comparte la misma clave lógica `(saleId, payeeId)` al leer `paidBySalePayee.get(key)`. Al registrar un pago parcial de $10, ambas filas consumen los $10 completos (`paidCents = 2000`, `dueCents = 0`), duplicando el crédito y borrando los $10 aún adeudados. El mismo error ocurre al generar filas de ajuste por devolución (`return_adjustment`) y al emitir filas `void` de recuperación por ventas anuladas donde el mismo `payeeId` tenía múltiples roles (duplicando la recuperación de efectivo cobrado).

El cambio aplica tres correcciones mínimas y reversibles (Ponytail Full):
1. `allocateByKey(map, key, capCents)` consume saldo del mapa de pagos/devoluciones una sola vez de forma secuencial a través de las filas que comparten `(saleId, payeeId)` (conservando exactamente las 2+ filas de obligación por rol).
2. El excedente real de pago (`overpaid`) se atribuye únicamente a la última fila del grupo `(saleId, payeeId)` cuando el total pagado supera la suma de comisiones de ese grupo.
3. En ventas anuladas (`void`), las filas del mismo `(saleId, payeeId)` se agrupan en una única recuperación `void` igual al efectivo real pagado (`paidCents`), sin duplicar recuperaciones.

## Decisión

**GO técnico hacia producto (`v0.9.55` / `f123-shell-v955` / `golden493`), recordando regenerar `docs/core/payout-ledger.min.js` vía `scripts/build-min-scripts.cjs` y actualizar el hash fijado de `test/p0-v767-payout-devoluciones-agrupadas.test.js` (donde 566/566 filas con beneficiarios distintos permanecen bit a bit idénticas y únicamente se eliminan las 6 filas `void` duplicadas por mismo beneficiario: `voids 52 → 46`).**

Resultados verificados sobre base `v0.9.54` (`34d60dd`):
- **Workshop repro Codex (`same-payee.cjs`):** RED (`paid:2000, due:0, dashboardDue:0`) → GREEN (`paid:1000, due:1000, dashboardDue:1000`, reapertura y reverso exactos).
- **Node (`verify.cjs`):** 5/5 PASS — RED → GREEN pago parcial $10, ciclo multi-paso ($10 → $6 → $4 → reverso $6 → sobrepago $25), anulación `void` sin doble recuperación, ajuste de devolución multi-rol sin doble consumo, y paridad 100% bit a bit en 1.000 historias sembradas con beneficiarios distintos.
- **Chromium y WebKit nativos (`browser-native.cjs`):** RED (`paid1:2000, due1:0`) → GREEN (`rows:2, paid1:1000, due1:1000, paidRev:0, dueRev:2000`), `0` pageerrors en ambos motores.

## Runbook

1. Aplicar `product.patch` sobre `docs/core/payout-ledger.js` (y al promover a producto, regenerar `docs/core/payout-ledger.min.js` con `node scripts/build-min-scripts.cjs` y `docs/version-manifest.json` con `node scripts/gen-manifest.js`).
2. Ejecutar `node verify.cjs <base>/docs/core/payout-ledger.js <candidata> <app-repo>`.
3. Ejecutar `node browser-native.cjs <base>/docs/core/payout-ledger.js <candidata> chromium` y repetir con `webkit`.

## Referencias

- Repro origen en Workshop: `projects/l02-first-batch-20261201/same-payee.cjs`
- Producto base (`v0.9.54`): https://github.com/jfcarpiopuntocom/friendly-123/blob/34d60dd/docs/core/payout-ledger.js
