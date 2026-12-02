# Friendly · Recibos por verificar

Estado del 2 de diciembre de 2026. Candidata del historial de Comisiones sobre `69edd8f6651f84522573790326c34a6f9ae777a1`.

## Pregunta y evidencia

Un total podía quedar «Por verificar» sin identificar la venta. La prueba adjunta reproduce ese caso con un precio ausente y distingue repartos inconsistentes, ventas liquidadas y copias incompatibles.

## Decisión y alcance

El pedido del propietario autoriza facilitar la corrección a propietarios y administradores. La implementación enlaza el editor existente para cantidades y precios de ventas elegibles. La revisión muestra las referencias cuando hay diferencias entre comprobantes o falta evidencia para corregir la comisión.

## Comprobación y promoción

Aplicar el parche sobre el commit base, copiar la prueba a `test/` y ejecutar `node --test test/commissions-review-links.test.cjs`. El editor debe abrir la venta exacta, conservar el cero explícito y rechazar un importe vacío. La publicación requiere la verificación del editor, el release oficial y la lectura de los bytes servidos por Pages.
