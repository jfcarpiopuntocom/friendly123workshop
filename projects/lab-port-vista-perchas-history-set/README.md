# Historial de fotos `vista-perchas.js` · Deduplicación ordenada O(N) con `Set` (Lab `dddbbc7`)

## Cornell

¿Qué mejora este injerto en `docs/vista-perchas.js` (portado desde Lab `dddbbc7` sobre base `v0.9.61`)?
En `historyHashes()`, la deduplicación hacía `if (h && out.indexOf(h) < 0) out.push(h)` sobre un arreglo creciente (O(N²)). Reemplazarlo por `out = new Set(); ... if (h) out.add(h); return [...out];` conserva el orden exacto de inserción (primero historial Yjs invertido y luego checkpoints locales, manteniendo intacta la guarda `Object.prototype.hasOwnProperty.call(...)`) en tiempo O(N) con `0` escaneos lineales `Array.prototype.indexOf`.

## Decisión

**GO técnico hacia producto (`v0.9.62` / `f123-shell-v962` / `golden500`), regenerando `docs/vista-perchas.min.js` vía `scripts/build-min-scripts.cjs` y `docs/version-manifest.json` vía `scripts/gen-manifest.js`.** Cero cambios de UI/CSS.

Resultados verificados:
- **Node (`verify.cjs`):** 2/2 PASS — RED (`>400.000` escaneos `indexOf` en 1.000 entradas) → GREEN (`0` escaneos `indexOf`), y 4.000 historiales aleatorios (incl. claves heredadas y arreglos dispersos) con paridad bit a bit exacta.
- **Chromium y WebKit nativos (`browser-native.cjs`):** paridad exacta en 3.000 entradas + clave `constructor` segura, `0` pageerrors en ambos motores.

## Runbook

1. Aplicar `product.patch` sobre `docs/vista-perchas.js` (y regenerar `docs/vista-perchas.min.js` + `docs/version-manifest.json`).
2. Ejecutar `node verify.cjs <base>/docs/vista-perchas.js <candidata>`.
3. Ejecutar `node browser-native.cjs <base>/docs/vista-perchas.js <candidata> chromium` y repetir con `webkit`.

## Referencias

- Lab (solo lectura): https://github.com/jfcarpiopuntocom/friendly123lab/commit/dddbbc7
