# Reportes financieros `L02` · Índice de gastos y ajustes por alcance (`docs/core/finance-report.js`)

## Cornell

¿Qué corrige este injerto en `docs/core/finance-report.js` (portado desde Lab `0932faa` + `c7d0258` conservando el fallback ante `TypeError` de registros legacy)?
En `build()`, cada percha o evento re-escaneaba todos los arreglos `expenses` y `adjustments` completos (`(1 + S) × N`). Ahora `recordsByScope()` reutiliza `RM.indexReceipts()` para indexar ventas, gastos (manteniendo los gastos generales `ALL` en todos los alcances) y ajustes (heredando todos los alcances de su venta referenciada, incluidas copias históricas, borradas o en cuarentena), con tope de expansión adversarial (`extra > records.length` → fallback al recorrido completo) y protección `try/catch (TypeError)` para registros legacy omitidos.

## Decisión

**GO técnico hacia producto (`v0.9.60` / `f123-shell-v960` / `golden498`), regenerando `docs/version-manifest.json` vía `scripts/gen-manifest.js`.** Cero cambios de UI/CSS.

Resultados verificados:
- **Node (`verify.cjs`):** 3/3 PASS — RED → GREEN reducción de escaneos en gastos y ajustes disjuntos (`(1+50)×500 = 25.500 → 1.000 = 2N`), preservación exacta de conflictos globales/cruzados, tope adversarial con fallback, compatibilidad `TypeError` con registros legacy y 3.000 historias aleatorias en modo perchas y eventos bit a bit idénticas.
- **Chromium y WebKit nativos (`browser-native.cjs`):** paridad 100% en navegador real con `business-read-model.js`, reducción exacta de escaneos y `0` pageerrors en ambos motores.

## Runbook

1. Aplicar `product.patch` sobre `docs/core/finance-report.js` (y regenerar `docs/version-manifest.json` con `node scripts/gen-manifest.js`).
2. Ejecutar `node verify.cjs <base>/docs/core/finance-report.js <candidata> <app-repo>`.
3. Ejecutar `node browser-native.cjs <base> <candidata> <app-repo> chromium` y repetir con `webkit`.

## Referencias

- Lab (solo lectura): https://github.com/jfcarpiopuntocom/friendly123lab/commit/0932faa y https://github.com/jfcarpiopuntocom/friendly123lab/commit/c7d0258
