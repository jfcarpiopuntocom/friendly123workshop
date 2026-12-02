# F27 · Totales derivados exactos (`contributionCents` y `houseAfterExpensesCents`) sobre v0.9.51

## Cornell

¿Qué corrige este injerto en `docs/core/business-read-model.js`? En `v0.9.51`, `contributionCents` y `houseAfterExpensesCents` se suman con `sum([...])` (aritmética `Number`). Cuando `houseShareCents` está en `Number.MAX_SAFE_INTEGER` y existe un costo devuelto de un mes anterior (`-i`) junto con un gasto directo equivalente (`+i`), la suma parcial `M - (-i)` rebasa `MAX_SAFE_INTEGER` y la función devuelve `null` aunque el total final exacto (`M`) es seguro y representable. El helper `sumCents` delega a los ya existentes `accumulate` (promoción exacta a `BigInt`) y `seal` (comprobación final de `Number.isSafeInteger`), igual que el resto de acumuladores de `businessResult`.

## Decisión

**GO técnico hacia Workshop (listo para siguiente PR tras `v0.9.52`, recordando regenerar `docs/core/business-read-model.min.js` vía `scripts/build-min-scripts.cjs`).** Conserva todos los controles cerrados (`null` ante desbordamiento real, evidencia faltante, cobertura incoherente o gasto de inventario no clasificado).

Resultados verificados sobre base `v0.9.51` (`8b38c58`):
- **Node (`verify.cjs`):** 3/3 PASS — RED en base (`null`) → GREEN en candidata (`M` en 1.000 valores × 2 órdenes), controles de desbordamiento real/evidencia faltante/cobertura/inventario, y 3.000 historias ordinarias con semilla `952` idénticas a `v0.9.51`.
- **Chromium y WebKit nativos (`browser-native.cjs`, Worker real `finance-report-worker.js`):** paridad total en escenario ordinario y RED (`—`) → GREEN (cifra exacta) en el escenario de desbordamiento intermedio, `0` pageerrors.

## Runbook

1. Aplicar `product.patch` sobre `docs/core/business-read-model.js` (y al promover a producto, regenerar `docs/core/business-read-model.min.js` con `node scripts/build-min-scripts.cjs` y `docs/version-manifest.json` con `node scripts/gen-manifest.js`).
2. Ejecutar `node verify.cjs <base>/docs/core/business-read-model.js <candidata>`.
3. Ejecutar `node browser-native.cjs <checkout> <candidata> chromium` y repetir con `webkit`.

## Referencias

- Lab (solo lectura): https://github.com/jfcarpiopuntocom/friendly123lab/commit/26ff05ee
- Producto base (`v0.9.51`): https://github.com/jfcarpiopuntocom/friendly-123/blob/8b38c58830cac4b6bbf2a9c4f7a4d781444d3fd8/docs/core/business-read-model.js
