# Decisiones

**Tiempo que tardé:** unos 20 minutos, sin contar las pausas entre una etapa y otra: 4 para analizar el proyecto, 2 para decidir la causa compartida y la causa sin información, 4 para implementar `diagnose` y los tests, 5 para revisar el código y corregir el error de la IA, y 5 para completar este archivo.

## Causa compartida entre dos códigos

Decidí mostrar una sola vez las causas que aparecen relacionadas con varios códigos. Para calcular la probabilidad utilicé la fórmula `1 − (1 − p₁) · (1 − p₂) · …` que combina las probabilidades de cada código.

## Otros supuestos

- Los códigos se normalizan para evitar problemas con mayúsculas y espacios.
- Los códigos repetidos se cuentan una sola vez.
- Causas se ordenan por probabilidad, si tienen la misma probabilidad las ordeno por id.
- Los códigos que no están en el manual los agrego a notFound.
- Si una causa no tiene información, la muestro con sus datos disponibles.

## Dónde se equivocó la IA (o casi)

- En la computadora, 1 − (1 − 0,45) da 0,4499..., y sin el redondeo fallaba hasta el test de ejemplo 2.
- Durante una revisión la IA escribió caracteres invisibles en una parte del código que se usa para limpiar los códigos de error.

## Qué haría con más tiempo

Revisar mejor los datos del manual y agregar validaciones.
