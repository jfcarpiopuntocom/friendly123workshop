# Ganancias · centavos y día comercial

Base pública [v0.9.43](https://github.com/jfcarpiopuntocom/friendly-123/commit/6e8d96e2ab0889ab11589436e23658aa49d4d6ad). Fuentes de Lab [acumulación exacta](https://github.com/jfcarpiopuntocom/friendly123lab/commit/b0351cad84bf9a6ebb882f08b74c2a395c8b95fe), [día comercial](https://github.com/jfcarpiopuntocom/friendly123lab/commit/0e607b0f66fca29e8a3c9129971771faa076deaf) y [Worker nativo](https://github.com/jfcarpiopuntocom/friendly123lab/commit/fd700d187b041f151f91d1d5b9bfba0c5bbca49c).

## Cornell

**Pregunta.** ¿La vista Ganancias conserva el neto al invertir los recibos y usa el mismo día comercial que el libro?

**Evidencia.** La base devuelve dato pendiente en un orden para dos centavos válidos y omite 35 dólares del día corregido. En la candidata, ambos órdenes devuelven dos centavos. El horario de visualización se conserva y una fecha local explícita conserva prioridad. El Worker y Tabulator de Chromium y WebKit muestran los importes corregidos. Con una comisión desconocida la ganancia sigue pendiente.

## Decisión

Port selectivo. Reutilizar las funciones de suma exacta y fecha comercial del núcleo. Conservar el filtro de hora, los conflictos de L22 y las cantidades fraccionarias. El parche no toca persistencia ni sincronización.

## Repetir

En una copia privada del producto fijada a la base, guardar respaldo y aplicar git apply --check con f27-earnings-day.patch. Aplicar el parche y ejecutar node --test test/risk75-f27-earnings-day.test.cjs. Regenerar el minificado con la versión fijada de esbuild. Ejecutar test/p0-dashboard-d3-profit-native.browser.cjs con Tabulator 6.3.1 y Playwright del proyecto.
