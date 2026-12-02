# I-016 · Abono único para una persona con dos roles

## Cornell

¿Qué observa el negocio? Un recibo por USD 10 sobre USD 20 de comisión dejaba USD 20 pagados y saldo cero en v954. La candidata conserva cada parte del reparto, aplica el abono una vez y deja USD 10 pendientes. La prueba reabre un cuaderno sintético, reintenta y revierte el abono. Se conservan la venta y el registro de auditoría.

## Decisión

JFC autorizó arreglar I-016. La distribución conserva la identidad del recibo, las filas de ambos roles y el historial contable. Devoluciones y anulaciones consumen el monto una vez por beneficiario. La propuesta previa en Workshop #139 aportó el oráculo de paridad del Dashboard. El comportamiento de grupos históricos de signo mixto o montos fuera del rango seguro se conserva.

## Runbook

En un checkout aislado del commit 34d60dd6e662cab2ff6469f386559b90ec7a99d1, comprobar la base del parche y aplicarlo con git apply --unidiff-zero. Ejecutar node --test test/p0-i016-payee-conservation.test.cjs test/p0-v767-payout-devoluciones-agrupadas.test.js. La huella histórica conserva las filas fuera del defecto. El oráculo contrasta las afectadas con el mismo caso expresado como una obligación por fuente y beneficiario.

Prueba previa de Workshop
https://github.com/jfcarpiopuntocom/friendly123workshop/pull/139
