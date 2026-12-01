# Relevo de Sol · 1 dic 2026 · NO PROMOVER TODAVÍA

Orden JFC: «lab para audacia, luego creas injertos en workshop y testeados bien bien, pasan a produccion».

Base de producto f24c61076f4618142b2cf208b490521c44c40599, v0.9.46. Workshop anterior 51c5f163a51b922bee154fa8e54564e5217afd38. Los ZIP aportados contienen una candidata posterior; sus fuentes y hashes son distintos del antiguo checksums.json.

En checkout aislado de la base exacta: aplicar el candidate.patch del proyecto anterior; regenerar y cotejar sus hashes como indica README.md. Ejecutar node relevo-commissions-injerto.cjs RUTA_CANDIDATA, que exige las dos preimágenes y las dos postimágenes SHA256 exactas. Regenerar assets/manifest con el entorno de compilación fijado; comparar hashes de los archivos actualizados:

| Ruta | SHA256 final observado en ZIP |
|---|---|
| docs/core/commission-history.js | 9b9d2d4890cc19517a6b51a81e253d878a377cf9956ff1afa5b7296d9e51f1c2 |
| src/app/app-inline-01.js | d5dd736baded1577356ffff0521ad586cc51b2b24010ebc46429c1cd20f966cd |
| docs/app-inline-01.min.js | 0771ba17bcc1a38e71caee6679a4dd63e7450d9c65f0db490a1da0ae0eb987d6 |
| docs/version-manifest.json | 3196ec3740159de5157f46b55f0c80b480aa182ff00be2e3ca568cf5dc073e8d |

El ZIP de relevo chat contiene un parche binario/textual completo contra la base exacta. Se comprobó git apply --check y git apply en copia aislada; 12 archivos iguales byte por byte y 141/141 hashes de manifiesto. No se ha reejecutado build en nuevo entorno.

Prueba Node real: BASE_DIR=/ruta/base CANDIDATE_DIR=/ruta/candidata node --test commissions-projection.relevo.test.cjs. 2 tests PASS: fixture Sol (104 bruto, 7 comisión, 97 casa, 3 ventas), 500 historiales × 6 vistas × 2 idiomas, comparación integral de proyección/tiles, visibilidad de cero/pendientes/desconocidos/mixtos, input intacto. 79 tests focales comparados: 71 PASS, 8 FAIL en ambas bases; fallos C176 SRI (4), dependencias de browser/IDB (4). No suite verde.

Prueba native de Sol: los logs de los tres motores llegaron al error 0 !== 104. La aserción usaba Number(row.total||0); debe usar cantidad × precioUnit para ese fixture. No tocar libro por esa aserción. El arnés corregido conserva todas las aserciones posteriores; falta reejecutarlo completo. Chromium en entorno ChatGPT fue bloqueado por política de administrador; no es fallo demostrado de app. Opera y Safari/PWA físico no disponibles aquí. Evidencia previa de Customers/Sold PASS Chromium/WebKit/Opera sobre la candidata anterior al último cambio de Commissions, no certifica el árbol final.

Siguiente gate: recuperar browser autorizado, ejecutar los arneses de Customers, Sold y Commissions contra los mismos bytes; verificar teclado/touch, sesión, ledger, montos, historial, stock, reinicio y Safari/PWA físico; explicar los 8 rojos antes de promoción. No publicar ni cambiar shell en producción. No incorporar experimentos del Lab en esta candidata. No datos reales ni servicios remotos de negocio.
