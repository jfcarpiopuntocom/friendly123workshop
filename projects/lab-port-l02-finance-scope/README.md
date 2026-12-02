# L02 · Informes por percha y evento sobre v0.9.46

El parche aplica el hunk de [Workshop 5637a345](https://github.com/jfcarpiopuntocom/friendly123workshop/commit/5637a3453a434cb17e4bf1d0ff35b418b1cb4655) al producto [v0.9.46](https://github.com/jfcarpiopuntocom/friendly-123/commit/f24c61076f4618142b2cf208b490521c44c40599). La base ya exporta `indexReceipts`. La [evidencia del Lab](https://github.com/jfcarpiopuntocom/friendly123lab/blob/dc32cd8d9e435fad1d7272c7797b6ec63481cc45/lab/v941-research/L02-SCOPED-EVIDENCE.md) documenta los conflictos entre grupos, los ajustes sobre ventas históricas y el límite de referencias adicionales.

Desde un checkout de la app en esa base, guardar una copia independiente de `docs/core/finance-report.js` con la misma ruta relativa. Aplicar `product.patch` con `git apply --unidiff-zero` y ejecutar `node --test test/finance-scope.test.cjs`. Con Playwright instalado, ejecutar `node dashboard-native.cjs PRODUCTO COPIA chromium` y repetir con `webkit`. PRODUCTO y COPIA se pasan como rutas absolutas.

La prueba nativa carga el componente del Dashboard y el Worker real por loopback. Hace clic en Calcular reporte y compara toda la salida visible en las dos agrupaciones. Con ventas sintéticas, un conflicto cruzado, gastos y un ajuste histórico, las entradas al núcleo bajaron de 164.082 a 8.006 en cada recorrido. El test verifica también una sola carga del Worker por clic. La medición cuenta referencias entregadas al núcleo. El perfil es aislado y el ensayo usa datos sintéticos.

## Compatibilidad con históricos · 30 nov

El PR #1134 quedó como borrador tras reproducir un fallo con una venta borrada cuyo campo de ubicación o evento no podía convertirse en texto. El parche de este directorio conserva el recorrido original si el índice no puede calcular una clave. La corrección del índice combinado de ventas, gastos y ajustes está en [Lab 0352dc18](https://github.com/jfcarpiopuntocom/friendly123lab/commit/0352dc1858ad321c088a50bd2c22e347b0d49a83).

Para probar el histórico, añadir `--legacy` al comando del navegador en ambos motores. El botón del Dashboard conserva la misma tabla de v0.9.46 y vuelve al recorrido completo. Con el historial válido se mantienen las 8.006 referencias al núcleo, frente a 164.082 en la base. El parche va sobre v0.9.46. Antes de promoverlo, verificar la base vigente, regenerar la identidad de publicación y correr los controles de ese candidato. [PR borrador](https://github.com/jfcarpiopuntocom/friendly-123/pull/1134)


## Revalidación sobre Friendly v0.9.49 · 1 dic 2026

La base de producto es el [commit 0c8e943](https://github.com/jfcarpiopuntocom/friendly-123/commit/0c8e94377cc2bf8e4d2c14138046d0c511805f9b). El parche de Workshop reproduce el módulo del informe de v950 sin modificar Ganancias. En un checkout desechable de esa base, verificar primero que el blob de docs/core/finance-report.js empieza por bb06bc7 y aplicar el parche con git apply --unidiff-zero product.patch. El seguro previo a cambios debe contener ese archivo en docs/core/finance-report.js.

Ejecutar dashboard-native.cjs con los argumentos checkout, respaldo, chromium o webkit, y el indicador --pdf. Repetir con --legacy para el historial borrado con clave no convertible. El ensayo usa controles y Worker reales del informe, una sesión sintética abierta y los activos locales de PDF. Compara tabla, descarga y bytes del PDF normalizando exclusivamente fecha e ID creados por jsPDF. La red se limita al servidor local.

El conjunto ordinario conserva los importes, los pendientes por conflicto y el ajuste vinculado a una venta anterior, con 8.006 referencias de ventas en lugar de 164.082 por informe. Con el historial antiguo se conserva el recorrido completo. Los tiempos de clic variaron y el ensayo no permite estimar p50 ni p95. La comprobación de carrera histórica de dashboard-v479-async-finance.test.js falló con la misma aserción en la base y en la candidata; el ensayo existente de descarte de respuestas de una foto desactualizada sí pasó. Falta validación en Safari PWA instalado.
