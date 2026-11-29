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

*(Las lecciones de Tanda 3 y la síntesis final se añaden al cerrar Tanda 3.)*
