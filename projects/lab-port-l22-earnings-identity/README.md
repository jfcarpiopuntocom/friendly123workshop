# L22 · Identidad de recibos en Ganancias

Fuente [Lab f61f4a24](https://github.com/jfcarpiopuntocom/friendly123lab/commit/f61f4a24719ace85bf09e1044c7351966a85ee5c). Base [Friendly v0.9.42](https://github.com/jfcarpiopuntocom/friendly-123/commit/7f10634be077da8534cb84bf785d89d51a1d1e5f).

## Cornell

**Pregunta.** ¿El orden de llegada o de las claves JSON cambia el dinero mostrado?

**Evidencia.** En v0.9.42, el mismo recibo con claves permutadas podía marcarse en conflicto. Ante recibos incompatibles, el grupo podía conservar una ganancia elegida por orden de llegada. El parche comparte el índice de recibos del núcleo. Mantiene un importe para copias equivalentes y un dato pendiente para la suma y los grupos afectados por un conflicto. Se verificó el Worker con Tabulator en Chromium y WebKit y se compararon proyecciones completas contra la base.

## Decisión

Port selectivo de las dos fuentes y del caso de navegador. El resultado mensual exacto de v0.9.42 permanece en los controles. Las pruebas usan datos sintéticos y no escriben en un cuaderno.

## Repetir

Guardar una copia de docs/core de la base exacta, con los nombres de archivo originales. Desde el producto aplicar primero git apply --check con ambos parches y luego git apply. Definir F123_L22_PRODUCT con la ruta de la copia de trabajo y F123_L22_BASE con la ruta del respaldo que contiene docs/core. Ejecutar node --test con la ruta de l22-property.test.cjs. Regenerar los artefactos de producto y ejecutar el test D3 con Tabulator 6.3.1 y los navegadores del proyecto.

SHA-256 candidato de `docs/core/business-read-model.js`: `5913fae41b3465bf590a78a0801699752aa365a210cdeb8ad0ff574c8cc3b033`.

SHA-256 candidato de `docs/core/finance-report.js`: `1222be69f7efa0a62e2d19277b4c8ee5f05d275f3679697a31e5070245ac3cd1`.
