# Regla confirmada de puntos — 2 de diciembre de 2026

El usuario definió **1 USD de facturación = 1 punto**, con equivalencia fija **ARS 1.700 = USD 1**.

- La base es la facturación atribuida a la alumna, no su comisión.
- Venta en USD: puntos = importe facturado en USD.
- Venta en ARS: puntos = importe facturado en ARS / 1.700.
- Deben conservarse moneda e importe originales y la versión de esta regla.
- La implementación debe fijar precisión/redondeo y tratamiento de devoluciones antes de acreditar operaciones reales; no redondear cada línea de manera que cambie el total de la operación.

La primera entrega de vinculación y catálogo Whop no cambia ni acredita el ranking. El ranking manual USD anterior usa comisiones y debe adaptarse a esta decisión en su etapa correspondiente, manteniendo historial, deduplicación y exclusión de cuentas de prueba. No convertir retroactivamente registros sin conocer su facturación original.
