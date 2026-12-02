# Inventario inactivo al corregir o anular ventas (`docs/mock-backend.js`, Lab `e001f97`)

## Cornell

¿Qué corrige este injerto en `docs/mock-backend.js` (portado desde Lab `e001f97` sobre base `v0.9.60` `a71761eb`)?
Anteriormente `cacheUltimaVenta = { n: -1, map: null }` cacheaba el mapa de última venta por producto usando únicamente `ventas.length` como clave de invalidación. Cuando una venta se anulaba en el sitio (`v.anulada = true`), se corregía o llegaba una anulación por sincronización, `ventas.length` no cambiaba: el caché quedaba desfasado y el producto seguía apareciendo en estado `"verde"` en lugar de volver a `"negro"` (inventario dormido).

Ahora `ultimasVentasPorConsulta()` construye el mapa fresco una vez por consulta (manteniendo complejidad O(P + V) sin escanear `ventas` por cada producto) y lo pasa explícitamente a `estadoDe(p, ultimas)`.

## Decisión

**GO técnico hacia producto (`v0.9.61` / `f123-shell-v961` / `golden499`), regenerando `docs/mock-backend.min.js` vía `scripts/build-min-scripts.cjs` y `docs/version-manifest.json` vía `scripts/gen-manifest.js`.** Cero cambios de UI/CSS.

Resultados verificados sobre base `v0.9.60` (`a71761eb`):
- **Node (`verify.cjs`):** 2/2 PASS — RED (`verde`) → GREEN (`negro`) al anular una venta con el mismo `ventas.length`, y RED (`verde`) → GREEN (`negro`) al recibir una anulación por catálogo/sync.
- **Chromium y WebKit nativos (`browser-native.cjs`):** RED (`verde`) → GREEN (`negro`, stock `20`) en ambos motores reales, `0` pageerrors.

## Runbook

1. Aplicar `product.patch` sobre `docs/mock-backend.js` (y regenerar `docs/mock-backend.min.js` + `docs/version-manifest.json`).
2. Ejecutar `node verify.cjs <base>/docs/mock-backend.js <candidata> <app-repo>`.
3. Ejecutar `node browser-native.cjs <base>/docs/mock-backend.js <candidata> <app-repo> chromium` y repetir con `webkit`.

## Referencias

- Lab (solo lectura): https://github.com/jfcarpiopuntocom/friendly123lab/commit/e001f97
- Producto base (`v0.9.60`): https://github.com/jfcarpiopuntocom/friendly-123/blob/a71761eb84a70b9a093789e4c2d1d27b5f5e76cc/docs/mock-backend.js
