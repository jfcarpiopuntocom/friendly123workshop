# Editor de tramos de comisión `L21` · Consolidación interna sin cambios visuales (`src/app/app-inline-01.js`, Lab `c21b9c9`)

## Cornell

¿Qué mejora este injerto en `src/app/app-inline-01.js` (portado desde Lab `c21b9c9` sobre base `v0.9.62`)?
Los dos editores de tramos de comisión (`abrirEditorComision` para perchas y `abrirEditorComisionista` para personas) duplicaban el bloque HTML de tramos, el bloque de botones guardar/cancelar y el listener del botón `#oc-com-agregar`. Extraer `_comisionTramosHtml(escalas, pad)`, `_comisionFooterHtml()` y `_comisionAtarAgregar(caja, contador)` elimina esa duplicación preservando carácter por carácter el HTML, los eventos, la validación y el envío. Cero cambios visuales ni de CSS.

## Decisión

**GO técnico hacia producto (`v0.9.63` / `f123-shell-v963` / `golden501`), regenerando `docs/app-inline-01.min.js` vía `scripts/build-app-entry.cjs` y `docs/version-manifest.json` vía `scripts/gen-manifest.js`.** Cero cambios de UI/CSS.

Resultados verificados:
- **Node (`verify.cjs`):** 1.000 entradas generadas × 2 editores (`abrirEditorComision` y `abrirEditorComisionista`) = 2.000 trazas con HTML, eventos, inserciones y `fetch` 100% idénticos carácter por carácter a la base.
- **Chromium y WebKit nativos (`browser-native.cjs`):** HTML antes y después de pulsar `#oc-com-agregar` idéntico carácter por carácter en ambos editores y ambos motores, `0` pageerrors.

## Runbook

1. Aplicar `product.patch` sobre `src/app/app-inline-01.js` (y regenerar `docs/app-inline-01.min.js` con `node scripts/build-app-entry.cjs` + `docs/version-manifest.json` con `node scripts/gen-manifest.js`).
2. Ejecutar `node verify.cjs <base>/src/app/app-inline-01.js <candidata>`.
3. Ejecutar `node browser-native.cjs <base>/src/app/app-inline-01.js <candidata> chromium` y repetir con `webkit`.

## Referencias

- Lab (solo lectura): https://github.com/jfcarpiopuntocom/friendly123lab/commit/c21b9c9
