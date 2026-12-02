# Recencia de clientes en el Dashboard · compatibilidad de históricos

## Cornell

¿Qué registros conserva el índice? El producto v0.9.49 calcula la compra válida aunque exista una venta ajena con fecha no convertible a texto. También conserva la coincidencia por ID aunque el nombre no se pueda convertir, o deja la recencia sin valor si no hay compras. La proyección de Lab lanza TypeError en estos casos sintéticos. No se verificó si una importación real puede producir esos registros.

## Decisión

El injerto queda en Lab. La comprobación de compatibilidad pasa a Workshop y conserva la salida de v0.9.49 como oráculo. El cálculo de recencia y la columna «Compró» recorren las ventas por separado, así que el coste de una sola función no representa el de abrir la tabla.

## Runbook

Ejecutar node compatibility.cjs ruta-al-dashboard-main-de-producto ruta-al-dashboard-main-de-Lab. Usar el archivo de producto como ambos argumentos para comprobar el arnés. La candidata queda en rojo hasta que conserve la salida de los históricos. Después, medir la apertura de la tabla y su columna de compras con el historial completo.

Producto
https://github.com/jfcarpiopuntocom/friendly-123/blob/0c8e94377cc2bf8e4d2c14138046d0c511805f9b/src/dashboard/dashboard-main.js

Lab
https://github.com/jfcarpiopuntocom/friendly123lab/blob/d300f0fdc57f74461c0f02fbb0a29868754001a5/src/dashboard/dashboard-main.js
