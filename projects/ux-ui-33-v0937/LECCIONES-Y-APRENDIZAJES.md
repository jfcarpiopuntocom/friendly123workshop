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

*(Las lecciones de Tanda 2 y Tanda 3 se añaden al finalizar y verificar cada tanda.)*
