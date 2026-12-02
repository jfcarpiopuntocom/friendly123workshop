# H6 · Verificación acotada de hashes en cadena de hechos (ventana 64) sobre v0.9.50

## Cornell

¿Qué problema resuelve este injerto? En `v0.9.50` (`4a640ab`), `F123HechosChain.verificarCadenas` (`docs/core/hechos-chain-readonly.js`, blob `2f4aac04`) ejecuta `Promise.all(lista.map(...))` sobre toda la historia a la vez. Con 256 hechos dispara 256 llamadas simultáneas a `crypto.subtle.digest` (y en historias grandes de miles de hechos eleva el pico de memoria en Safari/iPhone). El injerto de [Lab 7d712417](https://github.com/jfcarpiopuntocom/friendly123lab/commit/7d712417) procesa los digests en ventanas de 64 hechos y detiene la verificación al terminar la primera ventana fallida. Además, esta candidatura toma una copia superficial (`items = lista.slice()`) al entrar para que una mutación del arreglo origen entre ventanas asíncronas no pueda desincronizar `checks[n]` de `lote[n].hash` ni alterar `hechos`.

## Decisión

**GO técnico hacia PR en producto (`v0.9.51`).** Se conserva el contrato de solo lectura, el orden de rechazo por índice de entrada, la lectura de hechos legados con hash débil (`w:`) sin WebCrypto, el rechazo cerrado ante WebCrypto ausente o payload no serializable, y el aislamiento de autores con nombres heredados de `Object.prototype` (`constructor`, `toString`, `hasOwnProperty`, `__proto__`).

Resultados verificados sobre base `v0.9.50` (`4a640ab19b24d525a802034a179f497c948b58ff`):
- **Node (`verify.cjs`):** 5/5 PASS — RED en base (`peak = 256` para 256 hechos) → GREEN en candidata (`peak <= 64` para 2048 hechos, `calls = 2048`, `active = 0`), fronteras `0/1/63/64/65/127/128/129/256`, 240 historias mixtas aleatorias con semilla `950`, precedencia de error entre ventanas y parada temprana (`calls = 64`), mutación del arreglo durante `await` y autores con nombres de prototipo.
- **Chromium nativo (`browser-native.cjs`, IndexedDB + WebCrypto reales):** `valid256` `oldPeak=256 → newPeak=64` (`count=256`), `tamperAt65` `cadena-invalida` idéntico (`newPeak=64`), `mixed130` (`count=130`, `newPeak=43`), `0` pageerrors.
- **WebKit nativo (`browser-native.cjs`, IndexedDB + WebCrypto reales):** `valid256` `oldPeak=256 → newPeak=64` (`count=256`), `tamperAt65` `cadena-invalida` idéntico (`newPeak=64`), `mixed130` (`count=130`, `newPeak=43`), `0` pageerrors.
- **Suites de producto `friendly-123`:** `p0-belen-dashboard-hechos-readonly`, `p0-belen-hechos-chain-parity`, `p0-belen-dashboard-hechos-chain` (16/16 PASS) y `p0-belen-dashboard-hechos-browser` Chromium + WebKit (8/8 PASS).
- **Límites:** ensayos sintéticos locales; falta adopción y verificación en Safari PWA físico.

## Runbook

1. Desde un checkout limpio de `friendly-123` en `4a640ab19b24d525a802034a179f497c948b58ff`, guardar una copia de `docs/core/hechos-chain-readonly.js` (blob `2f4aac04`) como respaldo.
2. Aplicar `product.patch` con `git apply product.patch`.
3. Ejecutar `node verify.cjs <respaldo> <checkout>/docs/core/hechos-chain-readonly.js`.
4. Con Playwright instalado, ejecutar:
   - `node browser-native.cjs <checkout> <respaldo> chromium`
   - `node browser-native.cjs <checkout> <respaldo> webkit`

## Referencias

- Producto base (`v0.9.50`): https://github.com/jfcarpiopuntocom/friendly-123/blob/4a640ab19b24d525a802034a179f497c948b58ff/docs/core/hechos-chain-readonly.js
- Lab (solo lectura): https://github.com/jfcarpiopuntocom/friendly123lab/blob/a3ccc51e84bc4557fcda72b1f8e6b389419b2f33/docs/core/hechos-chain-readonly.js
