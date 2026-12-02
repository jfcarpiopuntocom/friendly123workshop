# Dashboard `F12` + liquidación en una sola pasada (`src/dashboard/dashboard-main.js`)

## Cornell

¿Qué corrige este injerto en `src/dashboard/dashboard-main.js` (portado desde Lab `3cae155` + `fd36280` sobre base `v0.9.58`)?
1. **Clave inyectiva de liquidación (`F12`, `3cae155`):** en `cmSaldos()`, `var key = [v.mes || "", v.ubicacionId || v.ubicacionNombre || "", o.payeeId || ""].join("|")` podía fusionar dos tuplas distintas cuando un identificador o nombre contenía `|` (p. ej. `("a|b", "c")` vs `("a", "b|c")`). Al codificar la tupla con `JSON.stringify([..., ..., ...].map(String))`, la clave es estrictamente inyectiva.
2. **Proyección local de liquidación en una sola pasada (`fd36280`):** `datosDesdeLocal()` invocaba `cmFilasDesde(...)` una vez por cada percha (`1 + R` pasadas totales) y calculaba `fechaLocalDashboard(...)` una vez extra por venta para acumuladores muertos (`entra`, `sale`, `nHoy`). Ahora agrupa las filas por percha en un `Map` durante la única pasada de `cmFilasDesde` y elimina el trabajo muerto sin cambiar un solo campo del resultado.

## Decisión

**GO técnico hacia producto (`v0.9.59` / `f123-shell-v959` / `golden497`), regenerando `docs/dashboard-main.min.js` vía `scripts/build-dashboard-entry.cjs` y `docs/version-manifest.json` vía `scripts/gen-manifest.js`.** Cero cambios de UI/CSS.

Resultados verificados:
- **Node (`verify.cjs`):** 3/3 PASS — RED → GREEN colisión de delimitador `|` (ambos órdenes), 3.000 historias ordinarias con paridad exacta + 1.000 pares en colisión, y reducción de llamadas `cmFilasDesde` de `1 + R → 1` (1, 10 y 50 perchas) con salida idéntica.
- **Chromium y WebKit nativos (`browser-native.cjs`, con `business-read-model.js` y `payout-ledger.js` reales):** `n=300, g=30`: `31 → 1` llamadas a `cmFilasDesde`, `360` conversiones de fecha redundantes eliminadas, paridad 100% de salida y `0` pageerrors en ambos motores.

## Runbook

1. Aplicar `product.patch` sobre `src/dashboard/dashboard-main.js` (y regenerar `docs/dashboard-main.min.js` con `node scripts/build-dashboard-entry.cjs` + `docs/version-manifest.json` con `node scripts/gen-manifest.js`).
2. Ejecutar `node verify.cjs <base>/src/dashboard/dashboard-main.js <candidata>`.
3. Ejecutar `node browser-native.cjs <base> <candidata> <app-repo> chromium` y repetir con `webkit`.

## Referencias

- Lab (solo lectura): https://github.com/jfcarpiopuntocom/friendly123lab/commit/3cae155 y https://github.com/jfcarpiopuntocom/friendly123lab/commit/fd36280
