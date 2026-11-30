# F12/F29 · Reparto legado de comisiones

Fuente [Lab 11c7647a](https://github.com/jfcarpiopuntocom/friendly123lab/commit/11c7647a06536d032189c78a37ee0ec946b3a41e). Base pública [v0.9.44](https://github.com/jfcarpiopuntocom/friendly-123/commit/3527ce32f2a8eb03e33a0edaf4c8f4afb32c2b3a).

## Cornell

**Pregunta.** ¿Cómo se muestra un reparto ambiguo si el importe total está respaldado?

**Evidencia.** Dos copias del mismo recibo con participaciones de 7 y 3 dólares invertían quién cobraba por el orden de llegada. El cambio conserva 10 dólares en el total y deja pendiente la persona si el reparto discrepa. Identidades y roles explícitos preservan ambas cifras. Se comprobó el informe renderizado en español e inglés dentro de Chromium y WebKit sobre datos sintéticos.

## Decisión

Port selectivo del modelo compartido por mostrador y Dashboard. El aviso dice que las copias discrepan sobre el reparto. El cambio es de consulta y no reasigna pagos ni reescribe recibos.

## Repetir

Guardar una copia de la fuente en una copia privada de Friendly sobre la base indicada. Aplicar primero git apply --check con f29-commission-attribution.patch y después aplicar el parche. Ejecutar node --test test/risk75-f29-legacy-commission-attribution.test.cjs. Con Playwright disponible desde dicha carpeta o NODE_PATH, ejecutar el archivo f29-render.browser.cjs con la ruta de la copia del producto como primer argumento.

Huella SHA-256 de commission-history.js candidato: 03ae326086c0be8a45ca83dd62f86ab839094f0a477764e708bbec467dad4f62.
