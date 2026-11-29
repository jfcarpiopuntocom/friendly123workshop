# Lecciones y Aprendizajes — 33 Mejoras Micro UX → UI (`friendly-123 v0.9.37`)

Este cuaderno registra aprendizajes reales extraídos durante la auditoría, implementación incremental por tandas y verificación en vivo (**Playwright Chromium + WebKit**) dentro de `projects/ux-ui-33-v0937`. No es teoría genérica: cada lección nació de un hallazgo verificable en el código o en el navegador.

---

## Lecciones transversales (Auditoría + Orquestación)

1. **Los agentes baratos aceleran la cobertura, pero jamás reemplazan la verificación determinista.**
   - En la auditoría inicial, un subagente rápido inventó números de línea inexistentes (`L210–L450` en `docs/ui2.css`, que solo tiene `77` líneas) y selectores ficticios.
   - **Regla aprendida:** Usar agentes rápidos para mapa amplio, pero correr un escáner determinista (script puntual) antes de comprometer una especificación. Cada recomendación de las 33 lleva archivo y rango de líneas verificado en disco.

2. **Micro y marginal no significa cosmético: 10–25 líneas bien ubicadas mueven la aguja sin tocar el motor.**
   - Toda la cartera, el motor de sync/Yjs, el ledger, los modales de respaldo y la identidad (`Made In Cuenca`, `powered by jfcarpio.com`) quedaron intactos.
   - **Regla aprendida (Ponytail):** Cuando el cambio es quirúrgico y reversible, el costo de probar en dos motores de navegador (Chromium + WebKit) es mínimo y el riesgo de regresiones tiende a cero.

3. **Separar UX primero (`#1–#22`) y UI después (`#23–#33`) evita pintar encima de fricción real.**
   - Si hubiéramos empezado por estilos, habríamos maquillado botones de un flujo que perdía el cliente preseleccionado (`#1`), ocultaba el Undo en 5 s (`#2`) o no dejaba escribir el PIN con teclado físico (`#5`). Arreglar el flujo primero hizo que las mejoras visuales posteriores multiplicaran velocidad real en mostrador.

---

## Tanda 1 — Mostrador, Cobro Rápido, Búsqueda y PIN (`#1–#8`, `#24`, `#26` canasta)

**Verificación real:** `build-app-entry.cjs --check` (`43` `.min.js`) + `tests/tanda1-counter-ux.test.cjs` **PASS en Chromium y WebKit (0 `pageerrors`)**.

### Qué nos enseñó esta tanda en vivo

4. **Nunca calcules ni muestres un total de cobro sobre un botón deshabilitado (atrapado por Playwright en vivo).**
   - El primer producto del catálogo demo (`p13`) está **vencido** (`estado: "vencido"`): la tarjeta en `Sold` se abre para que el cajero vea *por qué* está bloqueado, pero el botón de confirmar venta (`button.vender`) nace `disabled`.
   - En nuestro primer borrador de `#3`, `pintarTotalBoton()` sobrescribía el texto del botón con `· $16.00` incluso cuando estaba deshabilitado, contradiciendo el bloqueo visual.
   - **Fix + lección:** Agregar guardia `if (!btnOk || btnOk.disabled) return;` y probar tanto productos vendibles como vencidos. Un botón deshabilitado nunca debe anunciar un monto listo para cobrar.

5. **Los atributos HTML duplicados pasan silenciosamente en la mente, pero el DOM descarta el segundo.**
   - Al añadir los botones táctiles `−`/`+` de `44×44px` en `#vi-cantidad` (`#3`), la constante `${inp}` ya traía un atributo `style="..."`, lo que habría creado dos `style=` en el mismo `<input>`.
   - **Fix + lección:** En templates JS con estilos inline compartidos, revisar la variable interpolada antes de concatenar atributos; fusionar siempre en un único `style="..."`.

6. **El orden `UX de recuperación` (`Undo` + `Limpiar filtros` + `Escape`) reduce estrés del cajero más que cualquier modal de confirmación.**
   - Elevar el toast de anulación a `8 s` con pastilla táctil `44px`, candado anti doble-toque y refresco completo (`cargarGridVender`, `cargarCierreLista`, `cargarVentasSold`, `OCReactivo.emitir("ventas")`, `pintarFicha`) permite cobrar en 1–2 toques sin miedo a equivocarse.
   - Igual en búsqueda (`#8`): un `0 resultados` sin botón `"Limpiar filtros"` ni `Escape` hace sentir que "desapareció el inventario".

7. **Diferencia real entre clases CSS e identidad de estado en el grid de ventas.**
   - Las tarjetas de `#gridVender` no usan clases `.verde`/`.amarillo`; su semáforo vive en `border:2px solid var(--sim-${p.estado})` y su estado de negocio en `OCBusinessReadModel.stock(p)`.
   - **Lección de pruebas E2E:** Seleccionar datos de prueba desde el read-model o atributos `data-*`, no desde clases visuales que pueden cambiar.

8. **Teclado físico en PIN (`#5`) + estado `"Checking PIN…"` (`#6`) hacen que tablets/laptops y teléfonos lentos se sientan nativos.**
   - En pruebas Chromium y WebKit, digitar `4`, `5`, `Backspace`, `5`, `6` desbloqueó el gate sin tocar un solo botón virtual, y `#oc-pad` bloquea doble toque durante la validación dentro de `try/finally`.

---

## Tanda 2 — Fiados, Abonos, Perchas, Gastos, Formularios y Áreas Táctiles (`#9–#20`, `#25`)

**Verificación real:** `build-app-entry.cjs --check` (`43` `.min.js`) + `tests/tanda2-credit-racks-ux.test.cjs` **PASS en Chromium y WebKit (0 `pageerrors`, 0 `alert()` nativos)**.

### Qué nos enseñó esta tanda en vivo

9. **Validar ANTES de bloquear un botón ahorra frustración innecesaria al cajero (`#13`).**
   - En `modalFiar`, `btn.disabled = true` con `setTimeout(..., 1000)` corría *antes* de validar `monto`/`nCuotas`/`fechaPlan`. Un typo obligaba a esperar un segundo entero frente al cliente. Mover el candado anti-doble-envío *después* de la validación síncrona (y devolver el foco al campo inválido) da respuesta instantánea sin perder la protección contra doble fiado.

10. **En cobro de cartera, el resumen vivo (`Elegido vs Abonas`) previene rechazos antes de pulsar guardar (`#9`, `#10`, `#12`).**
    - Mostrar en tiempo real si el abono coincide exactamente, deja saldo pendiente o excede los consumos elegidos —junto con pastillas `44px` de 1 toque (`Pay full`, `Bring current` / `1 installment`) y poner consumos `parcial` primero en la proyección de solo lectura— convierte un flujo propenso a cálculo mental en 2 toques sin tocar una sola línea del ledger ni de las referencias durables en IDB.
    - **Lección de contrato (Ponytail):** Al tocar `plan-pagos-ui.js`, conservar intactas las guardas de durabilidad (`leerReferenciaDurable(clienteId, "allocation")` de 2 argumentos y `guardarReferenciaPagoDurable` de 6 argumentos con `observacionAsignacion`). Nunca mezclar mejoras UX con cambios de persistencia financiera.

11. **Los `alert()` nativos en iOS PWA rompen la inmersión y esconden la falta de candado anti doble-envío (`#18`).**
    - Al reemplazar los `alert()` de renombrar percha y transferencias por mensajes inline (`#vp-g-msg`, `#vp-transf-msg`) vimos que ninguno de los 3 botones de transferencia tenía `btn.disabled = true` durante el `POST`. Con red lenta, dos toques rápidos podían intentar aprobar dos veces. El micro-fix de UX destapó y cerró un riesgo operativo real.

12. **Reutilizar un modal persistente exige `onclick = ...` (no `addEventListener` acumulado) y limpieza de `keydown` (`#15`).**
    - Al añadir atajos `Enter`/`Esc` a `pedirMotivoAjuste()` detectamos que el modal `#oc-motivo-modal` se reutiliza entre aperturas, pero antes usaba `modal.addEventListener("click", ...)` sin removerlo (apilando listeners con cada uso). Pasarlo a `modal.onclick = ...` y limpiar `keydown` dentro de `cerrar()` dejó el ciclo de vida hermético.

13. **Los valores `null` en ordenamientos numéricos nunca deben caer en `localeCompare` (`#19`).**
    - En Perchas, las ubicaciones sin meta (`cumplimiento: null`) se mezclaban alfabéticamente con números reales al ordenar por `% meta`. Empujar `null`/`undefined` siempre al final y guardar `_ordenPercha` en `sessionStorage` entrega orden predecible y estable durante toda la jornada.

---

## Tanda 3 — Dashboard, Contraste, UI 2.0 `320px`, Microcopy Bilingüe, Ayuda y A11y (`#21–#23`, `#26–#33`)

**Verificación real:** `build-app-entry.cjs --check` (`43` `.min.js`) + `build-dashboard-entry.cjs --check` + `tests/tanda3-dashboard-ui-a11y.test.cjs` **PASS en Chromium y WebKit (0 `pageerrors`, 0 desborde horizontal en `320px`)**.

### Qué nos enseñó esta tanda en vivo

14. **Los diccionarios bilingües esconden trampas para ediciones sin contexto (`#31`).**
    - En `docs/i18n.js`, `"brand.bilingual": "Truly bilingual"` aparecía idéntico tanto en `DICT.en` (línea 79) como sin traducir en `DICT.es` (línea 1285). Un reemplazo exacto sin línea adyacente tocó *ambos* bloques.
    - **Fix + lección:** Inspeccionar siempre el conteo de reemplazos (`Made 2 replacements`) y exigir al menos una línea vecina de contexto al editar archivos multi-idioma. Además, nuestro test de Tanda 3 ahora aserta explícitamente **EN y ES por separado** para detectar regresiones cruzadas.

15. **El comentario decía `"BOM para que Excel abra tildes bien"`, pero el código escribía `""` (`#22`).**
    - En `docs/avanzado-extra.js:3006` alguien había dejado el comentario del BOM UTF-8 mientras concatenaba una cadena vacía (`"" + filas.join("\n")`), y sin escapar comillas `"` en nombres de producto.
    - **Lección:** Un comentario no prueba un comportamiento. Leer la expresión real reveló que el CSV contable podía corromper acentos en Excel y romper columnas si un producto llevaba comillas (ej. `Taza 12"`). Con `"\uFEFF"` + `replace(/"/g, '""')` + estado `"Generating…"` / `"Downloaded ✓"`, la exportación quedó honesta e íntegra.

16. **La ayuda (`help-ui.js`) envejece silenciosamente cuando la UI evoluciona (`#32`).**
    - El 25 de octubre la app pasó a **Light-only** (`docs/index.html:158`), pero la guía integrada todavía enseñaba `"The sun/moon button switches light or dark"` en inglés y español, además de conservar `"Record credit (abono)"` donde el botón real ya decía `"Registrar pago"`.
    - **Lección:** Cada vez que se retira un control o se renombra un CTA, incluir `help-ui.js` e `i18n.js` en el checklist de cierre para no dejar promesas fantasma.

17. **Un solo píxel o atributo iOS cambia toda la percepción de calidad (`#23`, `#28`, `#29`).**
    - `.cm-bar select` en `14px` forzaba auto-zoom en Safari iOS; subirlo a `16px` + `min-height:44px` elimina ese salto.
    - En `docs/ui2.css`, `minmax(300px,1fr)` desbordaba pantallas angostas de `320px` con padding; cambiar a `minmax(min(300px,100%),1fr)` + `display:flow-root` en `#gridInventario .caja` dejó **0 px de desborde horizontal** medido en vivo en Chromium y WebKit a `320×640`.
    - **Lección dura sobre comentarios obsoletos (`docs/ui2.css:4-6` vs `docs/index.html:2,106`):** `ui2.css` aún decía `?ui=2 / ?ui=1` en su encabezado, pero `index.html` ya fija `<html lang="en" class="ui2">` permanentemente sin switcher. Usar `?ui=2` en URLs de demo o tests fue un error directo por confiar en un comentario viejo en vez de leer el `<html class="ui2">` real. Corregido en script, docs y tests.
    - `#eod-msg` todavía cargaba gris `#6b7280`; llevarlo a tinta sólida `#1E293B` devuelve coherencia total con la regla de alto contraste.
    - **Hallazgo real de WebKit/WinCairo CSSOM:** En el binario Playwright WebKit de Windows, `CSS.supports("overscroll-behavior", "contain")` es `false` y `getComputedStyle` devuelve cadena vacía para `overscroll-behavior`, mientras en Chromium y Safari iOS 16+ aplica `"contain"`. Combinar la verificación estática del CSS minificado con `if (CSS.supports(...))` en runtime evita falsos rojos sin rebajar el contrato en navegadores que sí lo soportan.

18. **Ocultar controles inaplicables y mantener estados serenos genera confianza (`#21`, `#26`, `#27`, `#30`).**
    - Mostrar `#periodo-rapido` con `"—"` en tablas donde elegir `"Today"` no hacía nada erosionaba confianza; ocultarlo fuera de `ventas`/`ganancia` y renombrar el default a `"All dates"` vuelve la interfaz honesta.
    - Añadir `"← POS"` en sesiones locales del Dashboard y `"🔒 Lock accounting"` en Avanzado cierra dos fricciones reales del dueño que presta el teléfono al mostrador.
    - Mantener `"vivo"` en el refresh local del Dashboard y clasificar `pendiente` como `"sync-mid"` en lugar de negro `"sync-off"` elimina falsas alarmas visuales.

---

## Síntesis Estratégica para Promover a Producción (Checklist Ponytail)

| Bloque | Qué promovimos en el workshop | Riesgo de port a `friendly-123` | Prueba automatizada incluida |
|---|---|---|---|
| **Tanda 1** (`#1–#8`, `#24`, `#26` canasta) | Cliente heredado, Undo 8s, steppers + total vivo en modal, escáner, PIN con teclado + feedback, estrellas 1-tap, búsqueda con recuperación, botones `44px` | **Muy bajo** (0 cambios a sync/ledger) | `tests/tanda1-counter-ux.test.cjs` (Chromium + WebKit) |
| **Tanda 2** (`#9–#20`, `#25`) | Resumen vivo de abono, pills `Pay full`, nombre en modal + filtro vacío, parcial primero, validar antes de lock en fiar, autofoco/Enter/Esc en formularios, chips `+1/+5/+10`, gastos por lote con Enter, buscador de percha, 0 `alert()`, orden null-safe, `inputmode`, controles `44px` | **Bajo** (respetando guardas IDB de `plan-pagos-ui.js`) | `tests/tanda2-credit-racks-ux.test.cjs` (Chromium + WebKit) |
| **Tanda 3** (`#21–#23`, `#26–#33`) | Filtro de fechas honesto + `← POS` + `Lock accounting`, Copy ✓ + CSV BOM `\uFEFF`, Safari 16px/44px, `<dialog>` contextual, sync sin falsas alarmas, contraste `#eod-msg`, `ui2.css` 320px/reduced-motion, 9 pies de tabla, 10 claves i18n, limpieza de ayuda, A11y + scrollspy | **Muy bajo** (requiere correr `build-app-entry.cjs` + `build-dashboard-entry.cjs`) | `tests/tanda3-dashboard-ui-a11y.test.cjs` (Chromium + WebKit) |

### Las 5 reglas de oro que nos deja este taller
1. **Siempre UX → UI, nunca al revés:** arreglar fricción de flujo (foco, Enter/Esc, Undo, recuperación de 0 resultados, validar antes de bloquear) antes de pulir estética.
2. **Los minificadores cambian los strings (ej. `✓` → `\u2713`):** los contratos estáticos deben contemplar escapes ASCII de esbuild, pero la verdad final siempre la da el navegador real (Chromium + WebKit).
3. **Probar en dos motores y en `320px` + `390px` desde el día 1:** WebKit atrapa comportamientos de Safari iOS y `320px` destapa overflows que en escritorio nunca se ven.
4. **Cero `alert()` nativos y cero botones deshabilitados con totales engañosos:** todo error cabe inline en un `role="status"` y toda CTA deshabilitada debe mantenerse silenciosa y clara.
5. **Tandas pequeñas + checkpoints pusheados + 0 cambios al motor:** 33 mejoras completas, 3 suites E2E multi-motor y 0 líneas tocadas en Yjs/sync/ledger/respaldos/marca.

