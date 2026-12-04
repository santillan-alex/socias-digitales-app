# Whop: un enlace por alumna · 2 de diciembre de 2026

## Comportamiento

La alumna reserva su alias, autoriza la vista pública de su catálogo y presenta un enlace original de afiliación de MujerBlack. Flor comprueba la titularidad desde **Afiliadas → Productos → Whop → Vinculaciones Whop**. El servidor verifica la afiliación real en Whop antes de aprobarla. Una conexión pendiente o rechazada no habilita compras automáticas.

La conexión distingue la afiliación por producto (`apaf_`) de la afiliación antigua por negocio (`aff_`). Conserva el identificador real de Whop, la usuaria, el negocio y el producto usado como prueba; no fabrica identificadores.

El catálogo reutiliza las fichas y el código de esa alumna. Cada clic en Comprar valida de nuevo el acceso, la autorización pública, la conexión, el producto, la variante, precio y stock actuales. Comprueba la inscripción exacta en el producto, la afiliación activa ya aprobada del negocio con oferta global vigente, o un programa global abierto con comisión positiva y sin solicitud obligatoria. La obligación de solicitar entrada al negocio no invalida una afiliación que Whop ya aprobó. Una inscripción archivada deniega el producto. La URL final es la ruta oficial del producto con `?a=codigo`. No crea pagos, afiliaciones, porcentajes ni configuraciones de checkout.

El catálogo general no recibe automáticamente un código personal. Los enlaces manuales históricos se conservan y pueden retirarse; cuando está disponible el flujo nuevo, desaparece el formulario de nuevas cargas manuales.

## Operación y límites

- `SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY`, `SOCIAS_WHOP_SINGLE_CODE_PILOT_ENABLED`, `SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED` y `SOCIAS_WHOP_SINGLE_CODE_GENERAL_ROLLOUT` habilitan el circuito normal, además de las condiciones existentes del catálogo y su muestra.
- `SOCIAS_WHOP_SINGLE_CODE_NATIVE_CATALOG_ENABLED` y `SOCIAS_WHOP_CHECKOUT_CONFIG_RATE_LIMIT_READY` habilitan la resolución nativa con límite de solicitudes persistente.
- Sin despliegue general, `SOCIAS_WHOP_SINGLE_CODE_NATIVE_CATALOG_PILOT_ALIAS` permite limitar las compras nativas a un alias ya autorizado.
- El piloto comercial de la cuenta de prueba requiere simultáneamente `SOCIAS_WHOP_TEST_ACCOUNT_ENABLED=true` y `SOCIAS_WHOP_TEST_ACCOUNT_ID` igual al UUID ya identificado como cuenta de prueba. No modifica el rol ni la exclusión de estadísticas/ranking. Apagar el piloto impide nuevas publicaciones y proyecciones públicas de esa cuenta, pero conserva su lectura y retirada.
- Los antiguos indicadores `SOCIAS_WHOP_CHECKOUT_CONFIG_PROVIDER_ENABLED`, `...CACHE_SCHEMA_READY` y `...VERIFIED_ROLLOUT` no son necesarios para este recorrido y no se habilitaron para él.
- La disponibilidad de un enlace no demuestra una venta o el pago de una comisión. El registro automático de ventas y el ranking son una etapa posterior.
- Regla comercial solicitada para esa etapa: USD 1 de facturación = 1 punto; ARS 1.700 = USD 1. Ver la decisión de ranking del mismo día.

## Validación previa a publicación

- Base incorporada: versión publicada `8860616de3735d28e9487041d1b2d01c7fdf8280`.
- Compilación de producción y TypeScript correctos. Pruebas focalizadas del circuito: 86/86; las pruebas UI adicionales ampliaron la cobertura de la composición y los enlaces históricos.
- Suite completa: 1.332 pruebas, 1.307 correctas y 25 fallos reproducidos en la base anterior (fixtures de Inicio, navegación, categorías e inventario). Sin regresiones nuevas detectadas en el circuito Whop.
- CSS real de nueve escenarios locales: 320, 360, 390, 430 y 1.280 px medidos en Chrome, sin desborde horizontal. Inputs del flujo nuevo de al menos 16 px. Estas muestras locales no sustituyen la prueba autenticada real.
- Migración `20261202204136_whop_native_binding_and_commercial_test_pilot.sql` aplicada con precondiciones de las funciones existentes, transacción, control de bloqueos y privilegios solo de servidor. No elimina datos, modifica comisiones ni abre tablas al cliente.
- Prueba autenticada real completada: Alex Prueba reservó `alex-prueba`, autorizó la muestra y presentó su enlace. Se aprobó su fila exacta desde el panel administrador. El catálogo tenía 57 productos seleccionados, todos con Comprar. Se abrieron Tote Tommy Hilfiger Darby Black y Crossbody Tommy Hilgifer Cream B/P en Whop, conservando `a=alexsantillanalzua` en ambas URL. No se realizó ninguna compra ni se verificó un pago de comisión. La tabla de configuraciones de checkout siguió vacía.
- Producción verificada para este cierre: `23eabb2de9900dbd0e3d5810df9fc94a7582e43e`. Los cambios visuales posteriores de otros chats se incorporan antes de cualquier nuevo despliegue; la portada WHO'S NEXT fue rechazada y no debe reintroducirse.

## Fuentes oficiales

- https://docs.whop.com/developer/guides/affiliates.md
- https://docs.whop.com/affiliates/setup-global.md
- OpenAPI pública de Whop consultada el 02/12/2026, versión de API fijada en `2026-12-01` para las lecturas nuevas.
