# Auditoría Micro UX → UI de `friendly-123` (`v0.9.37`) — 33 Mejoras Marginales

**Base auditada:** `D:\work\friendly-123-v937` (`master` `9d1f33e3`, `v0.9.37 / f123-shell-v937`, estrictamente solo lectura).  
**Marco de investigación y skills aplicadas:** `frontend-ui-engineering`, `a11y-debugging`, Square / Toast / Shopify POS (Fitts's Law, Doherty Threshold `<400ms`, Prime Pixel Rule), Nielsen Norman Group (Undo vs. Confirmation, Recognition over Recall, Visibility of System Status), Baymard Search/Forms, Apple HIG (44×44pt, regla iOS 16px, `safe-area-inset`) y WCAG 2.2 AA.  
**Reglas duras de JFC respetadas al 100%:** Ponytail mínimo y reversible (`4–28 LOC` por mejora), **cero** cambios al motor de sync/datos, **cero** modales/popups/banners de error nuevos, **cero** cambios a marca (`Made In Cuenca`, `powered by jfcarpio.com`) ni respaldos, **cero** texto gris/opaco o menor a 12px.

---

## PARTE 1 — 22 MEJORAS MICRO DE UX (Prioridad 1: Velocidad en Mostrador, Cero Fricción y Prevención de Errores)

### Flujo de Ventas, Escáner y PIN (Mostrador Diario)

1. **Conservar el cliente preseleccionado (`#ventaCliente`) al abrir la venta rápida (`#vi-cliente`)**
   - **Dónde:** `src/app/app-inline-01.js:307-322, 5047` · `docs/index.html:514, 540-546`
   - **Fricción actual:** La pantalla Sold indica elegir cliente antes de tocar el producto, pero en modo toque rápido `abrirPanelVentaInfo()` resetea `#vi-cliente` a walk-in e ignora `#ventaCliente`.
   - **Micro-cambio (~8 LOC):** Preseleccionar `#vi-cliente` con el valor actual de `#ventaCliente` si existe en las opciones y disparar `change` para evaluar lealtad/crédito al instante.
   - **Principio:** Consistencia (NN/g #4) + Poka-Yoke.

2. **Deshacer venta (`mostrarToastAnular`): refrescar grilla/ventas al anular + ventana de 8s + botón `Undo` táctil**
   - **Dónde:** `src/app/app-inline-01.js:5808-5835`
   - **Fricción actual:** Al tocar deshacer, hace `fetch` sin `try/catch` ni bloqueo doble-toque, y nunca refresca `#gridVender`, `#cierreDia` ni `#ventasSold` (el producto puede quedar visualmente sin stock aunque se anuló la venta). Además 5s sin píldora clara es muy corto en iPhone.
   - **Micro-cambio (~15 LOC):** Subir a 8s, botón inline `Undo` de `min-height:44px`, lock anti doble-toque + `try/catch` inline, y refrescar `cargarGridVender()` / `cargarCierreLista()` / `cargarVentasSold()` / `OCReactivo.emitir("ventas")`.
   - **Principio:** NN/g Undo Pattern (estándar retail POS) + Consistencia de estado.

3. **Panel de venta (`abrirPanelVentaInfo`): steppers `−`/`+` de 44px, total en vivo en el botón `Confirm · $XX.XX` y `Enter`/`Esc`**
   - **Dónde:** `src/app/app-inline-01.js:4990-4992, 5041-5044, 5211-5220`
   - **Fricción actual:** Vender 2 o 3 unidades en iPhone exige abrir teclado numérico y borrar el `1`; el botón solo dice `"Confirm"` sin el monto calculado y no responde a `Enter`/`Esc`.
   - **Micro-cambio (~28 LOC):** Envolver `#vi-cantidad` con botones `−`/`+` de `44×44px`, actualizar el texto del botón existente con el total en vivo (`Confirm · $12.00`) al cambiar cantidad/precio/cortesía y cablear `Enter` y `Escape`.
   - **Principio:** Fitts's Law + CTA explícito de Square/Shopify POS.

4. **Escáner (`#inputEscaner`): `select()` tras lectura exitosa + no robar foco cuando hay un modal abierto**
   - **Dónde:** `src/app/app-inline-01.js:4068-4103, 4130-4140`
   - **Fricción actual:** Tras encontrar un código, queda sin seleccionar y un segundo escaneo se concatena (`750123750456`); además el temporizador `blur` (2s) roba foco detrás de modales abiertos y hace saltar Safari iOS.
   - **Micro-cambio (~10 LOC):** Llamar `select()` en `res.ok` y añadir guarda de modales abiertos (`#modalFicha.activo`, `#oc-ventainfo-overlay`, etc.) antes del refocus.
   - **Principio:** Poka-Yoke de escáner POS + Integridad de foco iOS.

5. **PIN en PC/tablet con teclado: soporte físico para `0–9`, `Backspace` (1 dígito) y `Esc`**
   - **Dónde:** `docs/auth-ui.js:616-668` (`montarTeclado`)
   - **Fricción actual:** Solo escucha `click` en pantalla y no tiene borrado de un solo dígito; en PC obliga a usar mouse en cada desbloqueo o sub-PIN contable.
   - **Micro-cambio (~18 LOC):** Exponer `pop()` en `_ocTeclado` y un único listener `keydown` activo solo cuando `#oc-gate` o `#oc-sc-modal` está visible sin `<input>` enfocado.
   - **Principio:** NN/g Aceleradores (#7) + Doherty Threshold (`<400ms`).

6. **PIN en red lenta: feedback inline `"Checking PIN…"` en `#oc-msg` y bloqueo de toques durante verificación remota**
   - **Dónde:** `docs/auth-ui.js:1356-1418` (`validar`)
   - **Fricción actual:** Al tocar el 3er dígito, la validación remota puede tardar 2.4–6s con `#oc-msg` en blanco, provocando doble-toques confusos.
   - **Micro-cambio (~10 LOC):** Deshabilitar temporalmente `#oc-pad` (`pointerEvents="none"`, `try/finally`) y escribir `"Checking PIN…"` en el `#oc-msg` ya existente.
   - **Principio:** Doherty Threshold + Visibilidad de estado (NN/g #1).

7. **Salto en 1 toque desde productos estrella de Hoy (`#estrellaHoy`) directo a vender ese producto**
   - **Dónde:** `src/app/app-inline-01.js:2793-2804`
   - **Fricción actual:** La lista de empuje del día es texto plano; para vender un producto estrella hay que cambiar de pestaña y volver a buscarlo.
   - **Micro-cambio (~14 LOC):** Hacer cada `<li>` clickeable (`min-height:44px`, etiqueta inline `Sell ›`) para abrir Sold con `#venderBuscarInput` prellenado y filtrado.
   - **Principio:** Prime Pixel Rule / Continuidad de tarea (Shopify POS).

8. **Buscador de Sold (`#venderBuscarInput`): `type="search"` (botón `×`), fallback sin acentos/SKU/barcode y reset inline de 0 resultados**
   - **Dónde:** `docs/index.html:532` · `src/app/app-inline-01.js:365-403`
   - **Fricción actual:** Es `type="text"` (sin botón nativo de limpiar), su fallback ignora acentos/SKU/barcode, y con 0 coincidencias la grilla queda en blanco pareciendo inventario vacío.
   - **Micro-cambio (~20 LOC):** Cambiar a `type="search"`, aplicar `normalizarTexto()` a nombre/categoría/SKU/barcode, limpiar con `Esc` y mostrar mensaje inline con botón `"Clear filters"` cuando `visibles === 0`.
   - **Principio:** Baymard Search Recovery.

### Fiado, Cartera y Pagos

9. **Cobro de fiado (`modalAbonar`): comparación en vivo `seleccionado vs. monto` + reset al vaciar monto**
   - **Dónde:** `docs/plan-pagos-ui.js:554-571, 681-693, 778-784`
   - **Fricción actual:** Solo se descubre una sobre-asignación *después* de presionar cobrar, y borrar `#pp-ab-monto` deja `montoEditadoPorOperador = true` congelando los chips.
   - **Micro-cambio (~16 LOC):** Función inline `actualizarResumen()` que actualiza `#pp-ab-partial-hint` en tiempo real y libera `montoEditadoPorOperador` al vaciar el campo.
   - **Principio:** Baymard Inline Validation + Prevención de errores.

10. **Cobro de fiado (`modalAbonar`): chips 1-toque `"Pay full ($XX.XX)"` y `"1 installment ($YY.YY)"`**
    - **Dónde:** `docs/plan-pagos-ui.js:553-556, 725-736`
    - **Fricción actual:** Para clientes sin plan atrasado el campo abre vacío, obligando a teclear decimales en iPhone para el pago total o una cuota normal.
    - **Micro-cambio (~14 LOC):** Inyectar 1–2 píldoras inline dentro de `#pp-ab-ctx` que llenan `#pp-ab-monto` y disparan `input`.
    - **Principio:** Fitts's Law + Denominaciones 1-toque de POS.

11. **Cobro de fiado (`modalAbonar`): nombre del cliente en el encabezado + estado vacío claro en `#pp-filtro`**
    - **Dónde:** `docs/plan-pagos-ui.js:544-552, 913-936`
    - **Fricción actual:** `modalAbonar` recibe `nombre` pero muestra solo `"Record a payment"`, arriesgando abonar al cliente equivocado; además filtros con 0 clientes dejan la pantalla vacía.
    - **Micro-cambio (~12 LOC):** Mostrar `"Record payment — <Nombre>"` en el `<h3>` e insertar estado vacío inline con botón `"Show all"` cuando `aplicarFiltro` oculta todas las tarjetas.
    - **Principio:** Recognition over Recall + Empty States (NN/g).

12. **Priorizar consumos parcialmente pagados (`parcial`) al inicio de `consumosPendientes`**
    - **Dónde:** `docs/cartera.js:790-794` (`vistaCarteraSegunRol`)
    - **Fricción actual:** Un consumo a medio pagar queda mezclado cronológicamente detrás de otros intactos, promoviendo múltiples cuentas medio abiertas.
    - **Micro-cambio (~6 LOC):** Ordenar la proyección de solo lectura poniendo `estado === "parcial"` primero (cero cambios a ledger ni hechos).
    - **Principio:** Progressive Settlement (buena práctica de cartera POS).

13. **Modal de fiar (`modalFiar`): validar antes de bloquear `#pp-ok` por 1 segundo + envío con `Enter`**
    - **Dónde:** `docs/plan-pagos-ui.js:226-256`
    - **Fricción actual:** Bloquea el botón 1,000 ms *antes* de validar monto/cuotas, castigando al cajero tras un typo, e ignora `Enter` en `#pp-monto`/`#pp-motivo`.
    - **Micro-cambio (~10 LOC):** Mover el lock después de la validación síncrona, enfocar el campo inválido y cablear `Enter`.
    - **Principio:** Doherty Responsiveness + Fluidez de teclado.

### Inventario, Perchas, Gastos y Formularios

14. **Alta y edición de producto (`#np-*` / `#ed-*`): autofoco inteligente + `Enter` para guardar y `Esc` para cerrar**
    - **Dónde:** `src/app/app-inline-01.js:4183-4282, 4364-4479, 4590-4714`
    - **Fricción actual:** Al dar de alta no enfoca el primer campo útil (`#np-nombre` si el código ya vino escaneado) y `Enter` no guarda.
    - **Micro-cambio (~16 LOC):** Autoenfocar el campo pertinente y enlazar `Enter` → guardar y `Esc` → cerrar `#modalFicha`.
    - **Principio:** Continuidad de flujo en formularios.

15. **Ajuste de stock (`pedirCantidadStock` / `pedirMotivoAjuste`): chips `+1` / `+5` / `+10` + `Enter`/`Esc`**
    - **Dónde:** `src/app/app-inline-01.js:3482-3574`
    - **Fricción actual:** Reponer 1, 5 o 10 unidades exige abrir teclado y tipear; además `Enter` y `Esc` no operan en ambos modales.
    - **Micro-cambio (~18 LOC):** Añadir 3 chips `min-height:44px` (`+1`, `+5`, `+10`) y atajos `Enter`/`Esc` con limpieza en `cerrar()`.
    - **Principio:** Fitts's & Hick's Law (Square Retail Restock).

16. **Registro y edición de gastos (`#vista-gastos`): flujo continuo con `Enter` + foco en campo inválido + auto-limpieza de mensaje**
    - **Dónde:** `docs/index.html:800-828` · `src/app/app-inline-01.js:6517-6551, 6613-6640`
    - **Fricción actual:** Registrar varios recibos al cierre obliga a mover la mano entre teclado y mouse en cada gasto; además `"Expense recorded."` queda fijo para siempre.
    - **Micro-cambio (~18 LOC):** `Enter` en concepto salta a monto; `Enter` en monto guarda y devuelve foco a concepto; auto-limpiar `#gastoMsg` a los 4s; `Enter`/`Esc` en `editarGasto()`.
    - **Principio:** Ergonomía de captura en lote.

17. **Carpeta de Percha (`abrirCarpeta`): buscador inline + chip `"Low / 0 stock"` cuando hay `>4` productos**
    - **Dónde:** `docs/vista-perchas.js:886-901`
    - **Fricción actual:** Perchas con 25–80 ítems obligan a hacer scroll largo en iPhone para encontrar un SKU o ver faltantes.
    - **Micro-cambio (~22 LOC):** Inyectar barra compacta client-side sobre la grilla (`min-height:44px`) con búsqueda instantánea y toggle de stock bajo/cero.
    - **Principio:** NN/g Flexibilidad y eficiencia (#7).

18. **Perchas y Transferencias: reemplazar `alert()` bloqueantes por feedback inline + lock anti doble-aprobación**
    - **Dónde:** `docs/vista-perchas.js:1234-1248, 1343-1363`
    - **Fricción actual:** Renombrar percha y aprobar/rechazar transferencias disparan `alert()` nativo y carecen de `btn.disabled = true` durante `POST`, permitiendo aprobar dos veces en red lenta.
    - **Micro-cambio (~20 LOC):** Enrutar errores al `#vp-g-msg` existente y a un `<p id="vp-transf-msg" role="status">` inline, deshabilitando el botón durante la petición.
    - **Principio:** Error Prevention + iOS PWA sin `alert()` bloqueantes.

19. **Ordenamiento de Perchas: comparador numérico seguro ante `null` + recordar orden en `sessionStorage`**
    - **Dónde:** `docs/vista-perchas.js:88-121, 740-752`
    - **Fricción actual:** Perchas sin meta (`null`) caen a `localeCompare` mezclándose con números reales al ordenar por `% meta` o ventas, y el orden se pierde al recargar.
    - **Micro-cambio (~12 LOC):** Empujar `null`/`undefined` siempre al final y persistir `_ordenPercha` en `sessionStorage`.
    - **Principio:** Predecibilidad de datos (NN/g).

20. **Teclados móviles inteligentes (`inputmode`, `enterkeyhint`, `autocorrect="off"`, `spellcheck="false"`)**
    - **Dónde:** `docs/index.html:389, 449-467, 576, 726, 803, 816, 887`
    - **Fricción actual:** Campos de comisión, monto de gasto y gastos mensuales carecen de `inputmode="decimal"`; buscador/escáner permiten autocorrección sobre SKUs; faltan `enterkeyhint` y `autocapitalize="sentences"` en conceptos.
    - **Micro-cambio (~12 atributos HTML):** Añadir `inputmode="decimal"`, `enterkeyhint="next"/"done"`, `autocorrect="off" autocapitalize="none" spellcheck="false"` en códigos/búsqueda.
    - **Principio:** Apple HIG & Baymard Mobile Form Ergonomics.

### Dashboard y Contabilidad (Dueño)

21. **Dashboard y Avanzado: ocultar filtro de fechas donde no aplica + enlace `"← POS"` local + botón `"Lock accounting"` de 1 toque**
    - **Dónde:** `src/dashboard/dashboard-main.js:1500-1506, 2043-2060, 2119-2122` · `docs/avanzado-extra.js:500-509`
    - **Fricción actual:** `#periodo-rapido` aparece con `"—"` en vistas donde seleccionar `"Today"` no hace nada; en sesiones locales no hay enlace directo para volver a `./index.html`; y una vez desbloqueada Contabilidad en Avanzado no existe botón para volver a bloquearla antes de pasar el teléfono a un empleado.
    - **Micro-cambio (~24 LOC):** Ocultar `#periodo-rapido` fuera de `ventas`/`ganancia` (etiqueta `"All dates"` + `aria-label` `"From"`/`"To"`), mostrar `"← POS"` en `.tools` cuando `_sesionLocal === true` (sin tocar `#nav-hub`), y añadir botón `"Lock accounting"` (`min-height:44px`) arriba de `#oc-contable`.
    - **Principio:** Honest Affordances + Higiene de mínimo privilegio.

22. **Export CSV contable (`#oc-descargar-csv`) y botón `Copy` del Dashboard: estado inline + BOM UTF-8 real (`\uFEFF`) + escape CSV**
    - **Dónde:** `docs/avanzado-extra.js:2972-3013` · `src/dashboard/dashboard-main.js:1954, 1967-1977, 2264`
    - **Fricción actual:** `Copy` no da confirmación visual; `#oc-descargar-csv` no muestra `"Generating…"` ni maneja errores, y su línea `3006` escribe `""` en vez de `"\uFEFF"` (rompiendo tildes en Excel) sin escapar `"` en nombres de producto.
    - **Micro-cambio (~24 LOC):** Confirmación temporal `"Copied ✓"` (1.8s) en el propio botón; estado `"Generating…"` / `"Downloaded"` + `try/catch` + `"\uFEFF"` + escape `"` → `""` en el CSV.
    - **Principio:** Visibilidad de estado (NN/g #1) + Integridad de exportación.

---

## PARTE 2 — 11 MEJORAS MICRO DE UI (Prioridad 2: Ergonomía Táctil, Safari iOS, Contraste, Microcopy y A11y)

23. **Eliminar auto-zoom de Safari iOS en Comisiones del Dashboard (`.cm-bar select` de `14px → 16px`) y subir controles a `44px`**
    - **Dónde:** `src/dashboard/dashboard-main.css:196, 197, 214`
    - **Fricción actual:** `.cm-bar select` tiene `font-size:14px; min-height:40px` (dispara zoom forzado de Safari en iPhone) y `.cm-key`/`.cm-actions` miden `40px`.
    - **Micro-cambio (~4 líneas CSS):** Subir `.cm-bar select` a `font-size:16px; min-height:44px;` y `.cm-key`/`.cm-actions a,button` a `min-height:44px;`.
    - **Principio:** Regla iOS Safari 16px + Apple HIG 44pt.

24. **Subir a `44×44px` los botones rápidos de Inventario (`- + ★ ✎`) y de canasta (`- +`) en móvil**
    - **Dónde:** `src/app/app-style-02.css:1306` · `src/app/app-inline-01.js:140-142`
    - **Fricción actual:** En `@media (max-width:600px)`, los 4 botones diarios de cada producto encogen a `32×32px` y los `−`/`+` de canasta están fijos en `28×28px`, provocando toques fallidos con el pulgar.
    - **Micro-cambio (~6 líneas):** Elevar ambos a `min-width:44px; min-height:44px; touch-action:manipulation;` con separación mínima de `6px`.
    - **Principio:** Fitts's Law + WCAG 2.2 / Apple HIG 44×44pt.

25. **Subir a `44×44px` controles táctiles chicos en Perchas (`✎`, foto, abrir, orden), cierres de modal (`36px`), rating (`32px`) y pill EN/ES (`32px`)**
    - **Dónde:** `docs/vista-perchas.js:101, 277-285` · `src/app/app-style-02.css:986, 1074, 1089, 1137`
    - **Fricción actual:** En tarjetas de percha, `✎` mide ~20×20px y el botón foto ~34×30px encima de una tarjeta clickeable; botones `.cerrar` miden `36×36px` y `.oc-lang-btn`/`.oc-rate-btn` `32px`.
    - **Micro-cambio (~12 líneas):** Elevar área táctil a `44×44px` (separando `[data-vp-abrir]` a `right:60px` para no chocar con el botón foto).
    - **Principio:** Apple HIG 44pt + Prevención de mis-taps.

26. **Contador vivo en `#btnModoCarrito` (`"🧺 Fill a basket (3)"`) + título contextual y botón de salida anclado a la derecha en el `<dialog>` del Dashboard**
    - **Dónde:** `src/app/app-inline-01.js:128-147` · `src/dashboard/dashboard-main.js:3456-3467`
    - **Fricción actual:** `#panelCarrito` queda debajo de la grilla sin mostrar si tiene ítems pendientes; el editor embebido del Dashboard dice siempre `"Edit in dashboard"` y desplaza el botón de cerrar mientras carga.
    - **Micro-cambio (~14 LOC):** Mostrar el conteo `(N)` en `#btnModoCarrito`; derivar el título del `<dialog>` desde el hash (`Edit sale` / `Adjust shelf deal` / `Record payment`) y poner `loading` *antes* de `close`.
    - **Principio:** Recognition over Recall + Memoria espacial.

27. **Pastilla de sync del header (`help-ui.js`) y pulso local del Dashboard: estados honestos y sin parpadeo falso**
    - **Dónde:** `docs/help-ui.js:400-427` · `docs/i18n.js:2075` · `src/dashboard/dashboard-main.js:169-174, 3717, 4323`
    - **Fricción actual:** `"pendiente"` usa la clase negra `"sync-off"` igual que `"Offline"`; en español dice `"Offline"` en vez de `"Sin conexión"`; el `title` no muestra el estado vivo; y pulsar `↻ Refresh` en modo local del Dashboard flashea ámbar `"viejo"` por 5s antes de volver a verde, además de forzar reloj `es-EC` en inglés.
    - **Micro-cambio (~14 LOC):** Usar `"sync-mid"` para `pendiente && !problema`, enriquecer `mini.title` con el estado activo, traducir `"Sin conexión"`, mantener `"vivo"` en refresh local y respetar `en-US`/`es-US` en la hora.
    - **Principio:** Jerarquía visual honesta y serena (cero falsas alarmas).

28. **Legibilidad de alto contraste (regla JFC) + estabilidad táctil iOS en `dashboard-main.css` y `app-style-03.css`**
    - **Dónde:** `src/app/app-style-03.css:36` · `src/dashboard/dashboard-main.css:120`
    - **Fricción actual:** `#eod-msg` usa gris suave `#6b7280`; `dashboard-main.css` carece de `touch-action: manipulation` en botones y `#pol .card` usa `88vh` sin `overscroll-behavior: contain`.
    - **Micro-cambio (~8 líneas CSS):** Cambiar `#eod-msg` a tinta sólida de alto contraste (`#1E293B`), agregar `touch-action: manipulation` a botones/selects del Dashboard y `max-height:88dvh; overscroll-behavior:contain;` a `#pol .card`.
    - **Principio:** Regla visual JFC + Estabilidad PWA iOS Safari.

29. **Blindar `ui2.css` en pantallas angostas (`320–360px` iPhone SE) y completar `prefers-reduced-motion`**
    - **Dónde:** `docs/ui2.css:50, 53, 66, 77`
    - **Fricción actual:** `minmax(300px,1fr)` puede provocar desborde horizontal en 320px con padding; `.fotowrap` flotante con `clear:none` puede colisionar con `.ajuste-rapido` en nombres cortos; y `prefers-reduced-motion` solo desactiva `transition` (no `animation` ni `scroll-behavior`).
    - **Micro-cambio (~5 líneas CSS):** Usar `minmax(min(300px,100%),1fr)`, añadir `display:flow-root` en `#gridInventario .caja` y añadir `animation-duration:0.01ms!important;scroll-behavior:auto!important` al media query.
    - **Principio:** Mobile-first containment + WCAG Reduced Motion.

30. **Arreglar tipografía pegada `</strong>` en 9 pies de tabla del Dashboard + traducción de recencia y estados vacíos claros**
    - **Dónde:** `src/dashboard/dashboard-main.js:515-520, 539, 567, 611-615, 712-791, 1623, 1638`
    - **Fricción actual:** 9 pies de tabla renderizan texto pegado (`"3 in red.Inventory..."`), la columna `"Compró hace"` muestra `"nunca"` / `"14 días"` sin traducir en inglés, y con 0 ventas pide `"Tap the pencil on a row"`.
    - **Micro-cambio (~18 LOC):** Añadir espacio tras `</strong> `, localizar `"never"` / `"X days"`, y mostrar `"No sales in this period."` / `"No sales yet today"` / `"No alerts"` cuando corresponda.
    - **Principio:** Tipografía escaneable + Paridad bilingüe.

31. **Pulido de microcopy EN/ES y verbos específicos en `i18n.js` + etiqueta honesta `"No target set"` en gráficos de perchas**
    - **Dónde:** `docs/i18n.js:402, 895, 1285, 1429, 1435, 1607, 1645, 1770, 2095, 2389` · `docs/avanzado-extra.js:3561`
    - **Fricción actual:** `#vi-newcli-save` solo dice `"Save"`/`"Guardar"` dentro de la venta (ambiguo frente a confirmar venta); `DICT.es` mezcla `"Truly bilingual"`, `"(igual que Sold)"`, `"peso"` (en vez de dólar) y omite 5 tildes en `cust.importIntro`; `"Go to Sell"` y `"Marcar como pagado"` no coinciden con las etiquetas reales (`Sold` / `Registrar pago`); y perchas sin meta muestran `0% of target`.
    - **Micro-cambio (~11 LOC):** Cambiar a `"Save customer"`/`"Guardar cliente"`, `"Realmente bilingüe"`, `"(igual que Vendido)"`, `"Go to Sold"`/`"Ve a Vendido"`, `"Registrar pago"`, `"Cada dólar"`, restaurar tildes, y mostrar `"No target set"` cuando `cumplimientoMeta == null`.
    - **Principio:** Claridad de verbos en CTAs + Representación honesta de datos.

32. **Limpiar ayuda obsoleta en `help-ui.js` (quitar tip del botón sol/luna retirado y localizar etiquetas fijas)**
    - **Dónde:** `docs/help-ui.js:140, 211, 226, 244, 300, 316-326, 343`
    - **Fricción actual:** La ayuda aún menciona `"The sun/moon button switches light or dark"` (retirado al fijar light-only el 25 oct), en español dice `"Record credit (abono)"` en vez de `"Registrar pago"`, y `#oc-help-x`/`brandLogo` tienen `aria-label`/`title` fijos en español.
    - **Micro-cambio (~10 LOC):** Eliminar la línea obsoleta de sol/luna, alinear `<b>Registrar pago</b>` en `T.es` y actualizar `aria-label`/`title` en `pintarTextosFijos()`.
    - **Principio:** Fidelidad Ayuda↔UI + Accesibilidad localizada.

33. **Accesibilidad semántica silenciosa y wayfinding: `aria-label` en `✕`, `aria-live`, `type="button"`, `aria-current` y scrollspy en Avanzado**
    - **Dónde:** `docs/index.html:256-291, 367, 470, 568, 735, 922, 932` · `docs/avanzado-extra.js:2662-2685`
    - **Fricción actual:** Botones `✕` de cierre carecen de `aria-label`; `#perchaMsg`/`#cliMsg` carecen de `role="status" aria-live="polite"`; varios botones omiten `type="button"`; `<nav>` carece de `aria-current="page"`; y el riel `#oc-riel-nav` de Avanzado no actualiza la sección activa al hacer scroll manual.
    - **Micro-cambio (~22 LOC):** Añadir los atributos semánticos silenciosos y un `IntersectionObserver` pasivo en `#oc-riel-nav` con `aria-current="location"`.
    - **Principio:** WCAG 2.2 AA + Wayfinding (NN/g).
