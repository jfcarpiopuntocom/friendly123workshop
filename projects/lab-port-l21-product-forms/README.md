# L21 · Formularios de alta de producto

Port selectivo de [friendly123lab f7493a16](https://github.com/jfcarpiopuntocom/friendly123lab/commit/f7493a16503686709e48021353439f438b9c7be8) sobre [Friendly v0.9.41 · f9c18bd8](https://github.com/jfcarpiopuntocom/friendly-123/commit/f9c18bd898426c2c9cb7cbaa706007dc576629a3).

## Cornell

**Pregunta.** ¿El alta por escaneo y el alta por modal conservan su HTML y sus llamadas de traducción y escape?

**Evidencia.** El parche aplica sobre la fuente exacta v941. La prueba diferencial ejecuta ambos fragmentos antes y después, con datos sintéticos. Pide el mismo HTML y las mismas llamadas de helpers en el mismo orden.

## Decisión

Se traslada la extracción de los dos fragmentos de formulario a Workshop para revisión. Los handlers de alta, el esquema y los datos quedan fuera del parche. Producción se decide por un candidato integrado con prueba de ambos recorridos y artefacto canónico.

## Repetir

En una copia de Friendly fijada al SHA anterior, guardar una copia de `src/app/app-inline-01.js`. Desde esa copia del producto, aplicar `git apply --check /ruta/l21-product-forms.patch` y `git apply /ruta/l21-product-forms.patch`. Definir `F123_L21_BASE_SOURCE` como la ruta de la copia anterior y ejecutar `node --test /ruta/product-form-equivalence.test.cjs` desde el producto. Antes de promoción, compilar con el proceso de producto y probar interacción de teclado, escáner y persistencia.

SHA-256 de la fuente antes `2a20645570fcc78806cfff3722f435ff2e03f1af1fb2d9dd63e8908367685fe0`. Candidata `7609c0075058be59844102bd75ab868497838b5db357093507da6a6fd17f9576`.

## Verificación sobre v0.9.45

Base [0f814548](https://github.com/jfcarpiopuntocom/friendly-123/commit/0f81454849e7fc482c3d8c923a529b98f122e6f8). El HTML equivalente se comprobó otra vez contra esa base. El parche v945-app-creation-reopen-test.patch añade la aceptación con el navegador real, inicio del dueño sintético, búsqueda por código, alta manual y reapertura. En ambos motores, el ticket recupera código, precio, costo, stock y fecha del evento, y el alta manual conserva su precio, costo, stock, caducidad y exención. El ensayo también pasa sin el injerto, como control de paridad.

Aplicar el parche de pruebas en la copia del producto y ejecutar node --test --test-name-pattern=L21 test/tab-session-handoff.test.js con Playwright instalado. Para el injerto, aplicar el parche de formularios ya publicado y compilar la entrada del producto. La prueba usa el código escaneado como entrada sintética y evita la red externa.
