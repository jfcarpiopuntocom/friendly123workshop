# Invariantes al arrancar · reparación O(N+M) y aislamiento de claves heredadas sobre v0.9.50

## Cornell

¿Qué corrige y acelera este injerto en `docs/invariantes.js` (blob `debe054`)?
1. **Colisión con claves de `Object.prototype` en `revisar()`:** En `v0.9.50`, `prodPorId` y `vistos` se inicializan con `{}`. Si un registro tiene `id` o `productoId` igual a `"constructor"`, `"toString"` u otra propiedad heredada, la primera venta se marca falsamente como `id-duplicado` y un producto inexistente no se reporta como `producto-huerfano`. Con `Object.create(null)` se aíslan las claves heredadas.
2. **Reparación cuadrática en `aplicar()`:** En `v0.9.50`, cada reparación recorre todo el arreglo `ventas` (`O(R × V)`). Indexar las ventas con `ubicacionId` vacío en un `Map` por `v.id` (descartando `NaN` mediante `v.id !== v.id` para mantener paridad exacta con `===`) reduce el coste a `O(V + R)` sin cambiar ningún campo monetario ni sobrescribir ubicaciones existentes.
3. **Resguardo de compatibilidad adicional sobre Lab (`cf18ea6e`):** Se añade `if (!r || ...)` en el recorrido de `reparaciones` para no lanzar `TypeError` si `reparaciones` contiene entradas `null`/`undefined` (caso en que `v0.9.50` devolvía `0` con `ventas` vacío).

## Decisión

**GO técnico hacia PR en producto (`v0.9.52`, tras sellar `v0.9.51`).** Conserva íntegramente la regla de JFC («reparar solo lo derivable; avisar siempre en lo que toque dinero»).

Resultados verificados sobre base `v0.9.50` (`4a640ab19b24d525a802034a179f497c948b58ff`):
- **Node (`verify.cjs`):** 5/5 PASS — RED→GREEN en `constructor`/`toString`/`__proto__`, 5.000 secuencias diferenciales con semilla `951` idénticas byte-a-byte al oráculo `v0.9.50`, dominio finito exhaustivo e idempotencia, entradas `null`/`undefined` en `reparaciones`, y prueba 5.000 ventas × 2.500 reparaciones (`1149.42 ms → 3.64 ms`).
- **Chromium nativo (`browser-native.cjs`):** 4.000 ventas × 2.000 reparaciones `232.3 ms → 1.4 ms`, `applied=2000`, `second=0`, `toString` corregido de `["id-duplicado"]` a `["producto-huerfano"]`, `0` pageerrors.
- **WebKit nativo (`browser-native.cjs`):** 4.000 ventas × 2.000 reparaciones `145 ms → 3 ms`, `applied=2000`, `second=0`, `toString` corregido de `["id-duplicado"]` a `["producto-huerfano"]`, `0` pageerrors.
- **Límites:** ensayos sintéticos locales; adopción en PWA física iPhone pendiente tras publicación.

## Runbook

1. En un checkout limpio de `friendly-123` (`4a640ab19b24d525a802034a179f497c948b58ff`), guardar copia de `docs/invariantes.js` (blob `debe054`).
2. Aplicar `product.patch` con `git apply product.patch`.
3. Ejecutar `node verify.cjs <respaldo> <checkout>/docs/invariantes.js`.
4. Con Playwright instalado, ejecutar:
   - `node browser-native.cjs <respaldo> <checkout>/docs/invariantes.js chromium`
   - `node browser-native.cjs <respaldo> <checkout>/docs/invariantes.js webkit`

## Referencias

- Producto base (`v0.9.50`): https://github.com/jfcarpiopuntocom/friendly-123/blob/4a640ab19b24d525a802034a179f497c948b58ff/docs/invariantes.js
- Lab (solo lectura): https://github.com/jfcarpiopuntocom/friendly123lab/blob/a3ccc51e84bc4557fcda72b1f8e6b389419b2f33/docs/invariantes.js
