# `projects/ux-ui-33-v0937` — Taller de 33 Mejoras Micro UX → UI sobre `friendly-123` `v0.9.37`

- **Base clonada:** `jfcarpiopuntocom/friendly-123` `master` `9d1f33e3` (`v0.9.37 / f123-shell-v937`, 28 nov 2026).
- **Alcance:** Implementar y verificar con navegador real (Playwright Chromium + WebKit) las **33 mejoras micro y marginales** ordenadas **UX primero (`#1`–`#22`) → UI después (`#23`–`#33`)**, en **3 tandas incrementales**, preservando al 100% los invariantes de JFC (cero cambios a motor de sync/datos, cero modales de error nuevos, cero cambios a marca ni respaldos, cero texto opaco o `<12px`, cero secretos o datos de clientes).
- **Documentación de aprendizajes:** ver [`LECCIONES-Y-APRENDIZAJES.md`](./LECCIONES-Y-APRENDIZAJES.md) (actualizado al cierre de cada tanda con fricciones reales encontradas al construir y probar).

## Tandas
1. **Tanda 1 — Mostrador Diario (`#1`–`#8`, `#24`):** ventas rápidas, Undo con refresco real, steppers 44px + total vivo, escáner Poka-Yoke, PIN teclado físico + estado Checking, salto desde Estrellas, buscador Sold, botones 44px en Inventario/Canasta.
2. **Tanda 2 — Fiado, Perchas, Gastos y Teclados (`#9`–`#20`, `#25`):** `modalAbonar` en vivo + chips 1-toque + nombre + empty state, prioridad `parcial`, `modalFiar` validar-antes-de-bloquear + Enter, autofoco/Enter en alta producto, chips `+1/+5/+10` stock, gastos Enter continuo, filtro/bajo-stock perchas, cero `alert()` + lock transferencias, orden null-safe + `sessionStorage`, `inputmode`/`enterkeyhint`, targets 44px en Perchas/Modales/Lang.
3. **Tanda 3 — Dashboard, `ui2.css`, Sync Pill, Microcopy EN/ES y A11y (`#21`–`#23`, `#26`–`#33`):** ocultar filtro de fechas inactivo + `← POS` + `Lock accounting`, CSV BOM `\uFEFF` + escape + `Copied ✓`, `.cm-bar select` 16px/44px, contador canasta + título contextual editor, pastilla sync `sync-mid` + sin parpadeo local, contraste `#eod-msg` + `88dvh`/`overscroll-behavior`, `ui2.css` 320px + `reduced-motion`, pies de tabla `</strong>` + recencia EN/ES, microcopy `i18n.js` + `"No target set"`, limpieza `help-ui.js`, A11y semántica + scrollspy Avanzado.

## Cómo probarlo en vivo en tu navegador (Sandbox air-gapped)
```powershell
node scripts/serve-sandbox.cjs
```
Abre `http://127.0.0.1:4133/ux-ui-33.html` y `http://127.0.0.1:4133/dashboard-ux-ui-33.html` (archivos HTML propios e inequívocos de esta versión; `/` redirige a `/ux-ui-33.html`). El servidor aplica `Content-Security-Policy: connect-src 'self' data: blob:`, bloqueando a nivel navegador cualquier salida hacia relays, Firebase, Supabase o Workers de licencia. Así puedes probar en modo demo (PIN `456`) o importar un respaldo `.json` real en **Avanzado → Importar respaldo** (solo en tu navegador local, sin tocar producción ni GitHub).

## Cómo correr las suites automatizadas
```powershell
$env:NODE_PATH = "D:\work\friendly-123-v937\node_modules"
$env:PLAYWRIGHT_BROWSERS_PATH = "$env:LOCALAPPDATA\ms-playwright"
node scripts/build-app-entry.cjs --check
node scripts/build-dashboard-entry.cjs --check
node tests/tanda1-counter-ux.test.cjs
node tests/tanda2-credit-racks-ux.test.cjs
node tests/tanda3-dashboard-ui-a11y.test.cjs
```
