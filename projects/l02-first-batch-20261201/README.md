# Friendly · primera tanda de investigación sobre v950

## Cornell

¿Qué cambió al corregir la prueba de Finanzas? El arnés viejo respondía a getAll y esperaba hechos visibles. La fuente actual espera el cierre de la transacción y el verificador de cadena. La prueba corregida resuelve B antes que A y conserva B. Un mutante sin la comparación de generación hace fallar la aserción.

¿Qué pasa en el reporte visible? Con el Worker real se retuvo el cálculo A hasta que la vista recibió B. El módulo permite un cálculo a la vez. Ambos motores descartaron A, mostraron B al volver a calcular y produjeron el PDF de B. Quitar la comprobación de revisión dejó que A pintara y puso la prueba en rojo.

¿Qué conserva recencia? La ruta histórica recupera la salida cuando el índice encuentra una fecha ajena o un nombre que el recorrido anterior no evaluaba. Una fecha no convertible de una venta atribuida sigue siendo un error. En el fixture Chromium, la proyección bajó de 86.400 a 1.440 lecturas de identidad. La tabla hizo 28.800 lecturas y exportar a PDF hizo 86.400 en ambas versiones. El fixture usa todas las columnas de Clientes y el código de exportación de la tabla, con un host aislado. Son inspecciones del fixture, sin medición de latencia de usuario.

¿Qué falla en comisiones? La API aislada de v950 aceptó una venta con comisión de USD 20 repartida entre dos roles de la misma persona. El recibo fue de USD 10. La proyección y el resumen dejaron pagados USD 20 y saldo cero. El error persistió al reabrir con el mismo almacenamiento sintético. Revertir el abono devolvió el saldo a USD 20. Dos obligaciones reciben el mismo abono porque coinciden en tipo, venta y beneficiario.

¿Qué borró la transición PWA? El dominio propio devolvió 307 a Pages al pedir el documento. En un origen desechable, Chromium ejecutó los bytes públicos del script de rescate. Se eliminaron la caché del shell y otra del mismo origen. El Service Worker quedó desregistrado. Se conservaron el cuaderno sintético de IndexedDB y el valor de localStorage. Falta la transición de una PWA física.

## Registro de decisiones

JFC aprobó la primera tanda de Ingeniería 2.0. El producto de referencia es 4a640ab19b24d525a802034a179f497c948b58ff. El índice de recencia queda como candidata de Workshop. La protección de Finanzas está en la app vigente y el parche de prueba deja su causa comprobable. La reproducción de comisiones justifica un hotfix. La intervención sobre el Worker del dominio propio conserva su autorización específica.

## Runbook

En un checkout aislado del SHA de producto comprobar el SHA anterior del archivo y aplicar recency-product.patch con git apply --unidiff-zero y correr compatibility.cjs del proyecto lab-port-l02-customer-recency con la fuente anterior y la candidata. El ensayo customers-view.cjs recibe checkout, fuente candidata, Tabulator 6.3.1 y chromium o webkit.

Comprobar el SHA anterior del test y aplicar finance-fixture.patch con git apply --unidiff-zero en un checkout de prueba y correr node --test test/dashboard-v479-async-finance.test.js. La prueba de navegador report-revision.cjs recibe checkout y motor. Usar --mutant para demostrar que el caso rechaza la salida vieja en un fixture, sin modificar el checkout.

Ejecutar same-payee.cjs con el checkout de producto. El caso debe fallar en v950 con 2.000 centavos aplicados a partir de un recibo de 1.000. Mantener el saldo, la reapertura y la reversión al verificar cualquier candidata.

El arnés pwa-cache-scope.cjs recibe una copia del script público. SHA-256 observado 2502a2db7e1c4ae51eae048644060c278a66deec922cf6497dc376720d1dfdac. Correrlo en loopback con perfil temporal. Las trazas corresponden a ese origen aislado.

Dossier de Ingeniería 2.0
https://app.notion.com/p/42a1642b67f381da84d4d8096a8ae9e3

Identidad estable
https://jfcarpiopuntocom.github.io/friendly-123/release-proof.json
