# Seguimiento operativo de pedidos MujerBlack

Base revisada: Socias Digitales, commit 0fb702addce553e2451949aff4dd333c8b974fd8. No es procesamiento de envío, cobro ni comisión.

## Circuito

- Panel de Flor → Ventas y envíos conserva la consulta de pagos físicos de Whop de los últimos siete días. Los importes, dirección de envío y datos del comprador proceden de esa consulta, sin persistirlos nuevamente.
- El estado inicial mostrado es Recibido, revisión 0 (todavía no hay actualización de Flor). Al guardar otro estado, la aplicación consulta el pago exacto por GET, comprueba la cuenta MujerBlack, producto físico mapeado, pago vigente y ausencia de bloqueos; después guarda únicamente el estado local mediante revisión esperada (CAS). La entrega por transportista no se infiere ni automatiza; para Enviado/En camino se exige destino corroborado.
- Estados manuales: recibido, pago de envío pendiente, pago de envío informado, preparando, listo para retirar, enviado, en camino, entregado e incidencia. Se pueden corregir explícitamente sin mutar el pago.
- El historial local muestra estados previamente guardados, incluidos los que salieron de la ventana de siete días. No presenta direcciones ni contacto del comprador. Un pago directo sin estado guardado sigue dependiendo del listado reciente de Whop; no se inventa un historial.
- Un pedido directo puede tener estado interno sin asignación. «Sin afiliada comprobada» indica que no hay prueba canónica suficiente en el sistema, no que nunca haya habido afiliación. Usa import exacto por payment ID, venta y crédito inmutable, no códigos del navegador, correo comprador ni coincidencias por nombre. Pruebas y ventas en cuarentena no se asignan.
- Sólo Flor/admin ve nombre de la afiliada del import canónico y contacto validado: perfil WhatsApp, teléfono, o respuesta whatsapp de encuesta completada de Reto Diciembre. Si falta, se deja vacío.
- Mis pedidos de afiliada usa exclusivamente su sesión confirmada y afiliación verificada, import propio real de Whop y par producto/variante físico. Nunca recibe payment ID, datos del comprador, teléfonos, direcciones, comisiones ni otra usuaria. Los pedidos en revisión no se presentan como verificados. La afiliada puede informar que la compradora dijo «Pagado»: esto sólo marca Pago de envío informado, no comprobado, para que Flor lo verifique.

## Link de pago de envío (manual)

Andreani documenta que su plataforma permite generar un enlace para que otra persona pague el envío (https://www.andreani.com/?tab=cotizar-envio). No se ha observado aún un link generado real; por eso sólo se acepta la estructura conservadora HTTPS con host exacto andreani.com o www.andreani.com, ruta no vacía alfanumérica (guiones permitidos), sin credenciales/puerto/query/fragmento/encoding. No se consulta, genera ni cobra ese enlace, y esta validación de formato no prueba importe, validez, pago ni que corresponda a la clienta. Flor debe verificar el enlace y que el cargo de envío fue acordado antes de compartirlo. El enlace se guarda únicamente con estado Pago de envío pendiente, se puede modificar o retirar con CAS y se elimina al pasar a otro estado. Sólo la afiliada del pedido canónicamente verificado puede verlo, nunca otro usuario ni una cuenta sin atribución. No se envía WhatsApp automáticamente. La afiliada puede informar un pago declarado por la compradora; la operación sólo actualiza a Pago de envío informado y retira el enlace, sin acreditar, cobrar ni enviar. Flor tiene que verificarlo externamente.

## Contrato

- POST /api/admin/pedidos/whop: respuesta reciente existente, agrega seguimiento a las fichas cuando el nuevo módulo puede comprobarlas y seguimientoEstado (lista|error|deshabilitado). Seguimiento contiene id (payment ID, sólo admin), estado, revision, actualizadoAt, enlacePagoEnvio, editable y afiliada (nombre/WhatsApp o null).
- GET /api/admin/pedidos/seguimiento: historial de estados guardados, hasta 500 (no afirma listado completo si supera el límite). Incluye fecha y título público corroborado si existe. No recupera dirección del comprador.
- POST /api/admin/pedidos/seguimiento: body exacto {id, revision, estado} con enlacePagoEnvio opcional (string/null), sesión admin confirmada + origen permitido; sin campos de venta, tracking transportista ni otro propietario. Reconsulta GET Whop; devuelve {seguimiento:{id, estado, revision, actualizadoAt, enlacePagoEnvio}} sólo con confirmación exacta. 409 ante revisión de pago o conflicto, 403 no autorizado, 400 inválido, 503 ambiguo/error.
- GET /api/afiliadas/pedidos: sesión propia, sin parámetros de usuario. Cada pedido contiene sólo {id,fecha,estado,revision,actualizadoAt,enlacePagoEnvio,producto:{titulo}}; id es UUID local de venta verificada, nunca payment ID. Revalida sesión y afiliación después de leer.
- POST /api/afiliadas/pedidos: body exacto {id,revision} con sale UUID propia, sesión y origen comprobados. CAS exclusivo desde envío pago pendiente con enlace válido y canonical import clear a envío pago informado; elimina el link y devuelve sólo estado/revisión/fecha propia, sin payment ID. Requiere comprobación posterior de Flor.
- Todas las respuestas privadas son no-store.

## Schema y despliegue

Migration propuesta: supabase/migrations/20261203104723_reto_whop_order_fulfillment.sql. CLI Supabase no disponible; filename usa timestamp UTC local exacto. Agrega tabla privada con RLS, revoca acceso directo incluso a service_role, concede únicamente cuatro RPC explícitos a service_role. RPC validan sesión real y rol: un ID no basta. Contiene fecha, identidad de pago, pares producto, estado, enlace manual opcional, revisión y actor de última actualización (admin o afiliada que informó); no almacena datos comprador, monto ni comisión. Funciones idempotentes al reaplicar (testeado con esquema aislado).

Antes de habilitar producción: revisión independiente de SQL y permisos, confirmar schema existente, aplicar migration una vez con autorización y verificar RLS/ACL/rutas sin crear pedidos/ventas de prueba en producción. Mantener variables privadas existentes del lector de pedidos (SOCIAS_WHOP_PEDIDOS_ENABLED, SOCIAS_WHOP_PRODUCTOS_FISICOS), y activar SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_ENABLED=true y SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_SCHEMA_READY=true sólo después de comprobar esquema. Flags nuevas no se habilitan por defecto. No ampliar permisos Whop si la lectura actual GET funciona.

## Pruebas aisladas

    node --test tests/whop-orders.test.cjs tests/whop-pedidos-seguimiento-api.test.cjs
    SOCIAS_PGLITE_MODULE=/ruta/verificada/pglite/dist/index.js node --test tests/reto-whop-order-fulfillment-sql.test.mjs
    node node_modules/typescript/bin/tsc --noEmit --incremental false

Pruebas SQL reales usan fixture de ledger/cola, helper exacto de sesión, import canónico y confirmación de alias existentes. Verifican ACL, sesiones expiradas/ajenas, transiciones y conflictos, teléfono de perfil/encuesta, ausencia de PII, atribución exacta, histórico fuera de rango, protección ante refund/hold y que guardar fulfillment no crea crédito ni modifica totales financieros. No afirmar acreditaciones reales Whop ni transportista a partir de estas pruebas.
