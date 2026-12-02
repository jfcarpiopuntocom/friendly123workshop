# Fotos `vista-perchas.js` · Caché de checkpoints aislada por cuaderno/namespace + aislamiento de claves heredadas

## Cornell

¿Qué corrige este injerto en `docs/vista-perchas.js` (portado desde Lab `d865a2ba` + `ec8c9bb5` sobre base `v0.9.55` `69edd8f`)?
1. **Fuga entre cuadernos/tiendas (`ec8c9bb5`):** `_historialFotosCheckpointsPromise` cacheaba una promesa sin llave de contexto. Al cambiar de tienda (`f123_tienda_activa`) o de cuaderno (`OCTienda.cuadernoId()`), la lectura devolvía la evidencia fotográfica del cuaderno anterior, y una lectura asíncrona rezagada podía entregar datos viejos tras el cambio o tras `oc-fotos-actualizadas`. Ahora la caché se liga a `key = JSON.stringify([namespace, notebookId])`, descarta cualquier resultado tardío si la identidad cambió durante el `await`, y limpia la caché si no hay identidad válida.
2. **Colisión con propiedades heredadas de `Object.prototype` (`d865a2ba`):** `out` en `historialFotosCheckpointsExacto()` pasa a `Object.create(null)` y `historyHashes()` verifica `Object.prototype.hasOwnProperty.call(...)` en `hist` y `histCheckpoints`, evitando que un ID de percha como `constructor`, `__proto__` o `toString` rompa la lectura de checkpoints (borrando perchas vecinas) o lance error al concatenar historiales.

## Decisión

**GO técnico hacia producto (`v0.9.56` / `f123-shell-v956` / `golden494`), regenerando `docs/vista-perchas.min.js` vía `scripts/build-min-scripts.cjs` y `docs/version-manifest.json` vía `scripts/gen-manifest.js`.** Cero cambios de UI/CSS.

Resultados verificados sobre base `v0.9.55`:
- **Node (`verify.cjs`):** 4/4 PASS — RED → GREEN fuga al cambiar cuaderno, aislamiento por `[namespace, notebookId]`, descarte de respuestas tardías tras cambio o invalidación, coalescing en mismo contexto, identidad faltante/fallida, claves `Object.prototype` (`constructor`, `__proto__`, `toString`, `hasOwnProperty`, `valueOf`), 500 cambios aleatorios de contexto y 300 historias ordinarias con paridad 100% respecto a la base.
- **Chromium y WebKit nativos (`browser-native.cjs`, `localStorage` + WebCrypto SHA-256 reales):** RED (fuga `book-A -> book-B` y fallo en `constructor`) → GREEN (aislamiento exacto, `constructor` + `shelf-1` preservados, respuesta tardía descartada `{}`), `0` pageerrors en ambos motores.

## Runbook

1. Aplicar `product.patch` sobre `docs/vista-perchas.js` (y al promover a producto, regenerar `docs/vista-perchas.min.js` con `node scripts/build-min-scripts.cjs` y `docs/version-manifest.json` con `node scripts/gen-manifest.js`).
2. Ejecutar `node verify.cjs <base>/docs/vista-perchas.js <candidata>`.
3. Ejecutar `node browser-native.cjs <base>/docs/vista-perchas.js <candidata> chromium` y repetir con `webkit`.

## Referencias

- Lab (solo lectura): https://github.com/jfcarpiopuntocom/friendly123lab/commit/d865a2ba y https://github.com/jfcarpiopuntocom/friendly123lab/commit/ec8c9bb5
- Producto base (`v0.9.55`): https://github.com/jfcarpiopuntocom/friendly-123/blob/69edd8f6651f84522573790326c34a6f9ae777a1/docs/vista-perchas.js
