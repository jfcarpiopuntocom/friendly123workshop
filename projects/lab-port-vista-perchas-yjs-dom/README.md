# Fotos `vista-perchas.js` parte 2 · Caché Yjs ligada al contexto + índice DOM incremental O(N)

## Cornell

¿Qué corrige este injerto en `docs/vista-perchas.js` (portado desde Lab `8a79b4a` + `b57818d` sobre base `v0.9.57` `893bb832`)?
1. **Aislamiento de caché Yjs (`b57818d`):** `historialFotosExacto()` cacheaba `_historialFotosExactoPromise` sin identidad de origen. Si cambiaba `OCYjs`, `doc`, `idb`, `roomId`, `codigoCuaderno`, `licenciaActual()`, `cuadernoId()` o `f123_tienda_activa`, o si un `doc` estaba destruido o desfasado respecto a la licencia activa, devolvía evidencia fotográfica del cuaderno anterior (o entregaba respuestas tardías tras cambiar/invalidar). Ahora captura el contexto completo, falla cerrado (`{}`) si el proveedor está destruido/desfasado o sin identidad, evita disparar lecturas ya invalidadas y descarta resultados tardíos.
2. **Índice DOM incremental O(N) (`8a79b4a`):** `pintarFotosPerchas()` hacía `Array.from(visuales).find(...)` por cada percha (O(N²)). Ahora indexa perezosamente `[data-vp-foto-visual]` en un `Map` con cursor único preservando el primer nodo coincidente (paridad exacta de `outerHTML`, 0 cambios visuales/CSS).

## Decisión

**GO técnico hacia producto (`v0.9.58` / `f123-shell-v958` / `golden496`), regenerando `docs/vista-perchas.min.js` vía `scripts/build-min-scripts.cjs` y `docs/version-manifest.json` vía `scripts/gen-manifest.js`.** Cero cambios de UI/CSS.

Resultados verificados sobre base `v0.9.57` (`893bb832`):
- **Node (`verify.cjs`):** 5/5 PASS — RED → GREEN fuga Yjs al cambiar proveedor, invalidación por `doc`/`idb`/`roomId`/función/`cuadernoId`/namespace, fallo cerrado ante licencia desfasada/`doc.isDestroyed`/error de identidad, rechazo de respuestas tardías (switch, invalidación, ABA), coalescing, 500 transiciones sembradas, compatibilidad legacy sin `OCTienda` y paridad ordinaria.
- **Chromium y WebKit nativos (`browser-native.cjs`):** 300 historias DOM con paridad exacta de `outerHTML` + benchmark 1.500 perchas + RED → GREEN en cambio de proveedor Yjs, `0` pageerrors en ambos motores.

## Runbook

1. Aplicar `product.patch` sobre `docs/vista-perchas.js` (y regenerar `docs/vista-perchas.min.js` + `docs/version-manifest.json`).
2. Ejecutar `node verify.cjs <base>/docs/vista-perchas.js <candidata>`.
3. Ejecutar `node browser-native.cjs <base>/docs/vista-perchas.js <candidata> chromium` y repetir con `webkit`.

## Referencias

- Lab (solo lectura): https://github.com/jfcarpiopuntocom/friendly123lab/commit/8a79b4a y https://github.com/jfcarpiopuntocom/friendly123lab/commit/b57818d
- Producto base (`v0.9.57`): https://github.com/jfcarpiopuntocom/friendly-123/blob/893bb832ca641d9109587f5f16aed5c9b29f5dc0/docs/vista-perchas.js
