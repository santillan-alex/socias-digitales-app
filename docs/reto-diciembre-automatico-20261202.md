# Reto Diciembre: recorrido nuevo y aceptación

El catálogo nativo de Alex Prueba está validado en producción. Esta etapa agrega identidad Whop mediante OAuth, encuesta propia versionada, bienvenida, progreso y un registro separado de ventas brutas. El secreto de la App ya fue guardado por el usuario como variable sensible de producción, sin leer su valor. El piloto está publicado únicamente para Alex Prueba. El 02/12 se completó OAuth real en Chrome, la identidad coincidió con la afiliación y el Reto pasó de pendiente a aprobado automáticamente. Se retiró y volvió a guardar un único enlace, también con verificación automática.

## Publicación y compatibilidad

- `SOCIAS_RETO_REVOLUTION_ENABLED=true` habilita el recorrido nuevo. `SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID` lo restringe a un UUID exacto; vacío o inválido cierra el acceso nuevo. El resto conserva `LegacyRetoClassroom`, copiado de la portada restaurada publicada.
- La encuesta propia, el aprendizaje y las ventas tienen sus condiciones de disponibilidad y de esquema. El piloto debe respetarse también en el formulario, los redireccionamientos y las aprobaciones administrativas.
- Bienvenida se selecciona mediante el tipo explícito de clase. No se inventa un video ni se reutiliza una clase general. Flor puede cargarlo en la administración del Reto.
- La inscripción pendiente con encuesta propia completa permite preparar el alias y su consentimiento, ver la bienvenida y conectar Whop. No habilita videos normales, ventas ni catálogo comercial. Después de comprobar titularidad OAuth y afiliación comercial vigentes, una mutación del servidor activa únicamente la membresía del Reto. No exige una segunda revisión manual en Socias ni modifica planes; nunca reactiva una membresía revocada. Un fallo parcial puede recuperarse mediante «Comprobar vinculación» y no se presenta como éxito.

## OAuth

App comercial existente: `app_QNNmSWRkPNwTr1`, negocio MujerBlack. Modo confidencial y permiso `oauth:token_exchange`. Retorno nuevo guardado y confirmado desde Chrome: `https://app.sociasdigitales.com/api/whop/callback`. Se conserva el retorno anterior.

Variables solo de servidor: `WHOP_OAUTH_CLIENT_ID`, `WHOP_OAUTH_CLIENT_SECRET`, `WHOP_OAUTH_REDIRECT_URI`, `SOCIAS_WHOP_OAUTH_ENABLED`. Durante la aceptación usar también `SOCIAS_WHOP_OAUTH_PILOT_OWNER_ID` con Alex Prueba. La clave comercial existente no debe sustituir al secreto de esta App. No enviar secretos por chat ni guardarlos en el repositorio.

Scopes `openid profile`, PKCE S256, estado de un uso ligado a la sesión, emisor fijo y doble lectura autenticada de identidad. No se confía en un ID token sin verificar ni se guardan access/refresh tokens. Identidad válida durante 30 días; retirar el enlace comercial no vuelve a habilitarlo automáticamente.

El callback estándar incluye código y estado en la URL. Vercel puede registrarlos en Runtime Logs; no hay una promesa de redacción previa. No se imprimen URL, códigos ni respuestas de tokens en logs de la aplicación. PKCE, secreto de cliente, sesión y consumo de un uso impiden canjear un código aislado de esos registros. No se amplían scopes ni se exportan registros sensibles para depurar.

## Esquemas aplicados

Las migraciones OAuth, ventas brutas, bienvenida/progreso y encuesta versionada del 02/12 están aplicadas en la misma base `yfsyotuykanbugxwxefv`. Sus tablas privadas tienen RLS y carecen de permisos de escritura anónima o autenticada; los escritores son del servidor. La encuesta permite lectura propia y administrativa.

La prueba `supabase/tests/reto_business_revenue_rollback.sql` pasó en Postgres real: carga, reintento, aprobación de administrador, rechazo de autoaprobación, separación de bruto/comisión, exclusión QA del ranking, reversión y registro inmutable. Todo se revierte al terminar; no hay ventas ficticias persistidas.

## Puntos y límites

USD 1 de facturación bruta = 1 punto. ARS 1.700 = USD 1. Se agregan centavos antes de convertir y redondear. Los puntos conservan centésimas completas, para que el redondeo monetario de pantalla nunca conceda un premio antes de alcanzar ARS 510.000, ARS 1.700.000 o ARS 2.550.000. La comisión se informa separada; si falta una comisión aprobada, el total se muestra desconocido. Los resultados históricos que guardan comisiones no se reinterpretan como ventas brutas.

Las ventas manuales requieren comprobante privado y aprobación de Flor. Las pruebas usan `is_test` derivado del UUID, deduplicación separada y nunca participan de clasificación o totales reales. La estructura contempla eventos de proveedor, pero no activa importación automática de pagos Whop sin un webhook verificado y una correlación exacta.

## Pendientes de aceptación real

1. Retorno OAuth guardado y secreto configurado en Vercel por canal seguro: completado.
2. Completado: encuesta propia 9/9, inscripción pendiente → identidad Whop real → aprobación automática del Reto. La otra cuenta QA comprobada conservó el recorrido anterior.
3. Completado: retiro elimina las opciones de compra; nuevo enlace habilita 57 productos con revisión automática, CTA inmediato y copia confirmada. Dos productos distintos llegaron a Whop con el mismo código. No se realizó una compra nueva.
4. Registrar una venta de prueba desde la app, revisarla en el panel y comprobar los totales privados y la exclusión del ranking.
5. Cargar el video real de bienvenida y comprobar reproducción y progreso. Hasta entonces se muestra su disponibilidad pendiente.

Las vistas locales de diseño usan datos ficticios identificados y no equivalen a estos recorridos autenticados. Se comprobaron 60 combinaciones de aula/ventas, alumnas/administración y estados en 320/360/390/430/1280 px sin desborde; se ajustó la cifra protagonista en celular y se volvió a comprobar. La encuesta también pasó aislamiento RLS, inicialización, CAS e inmutabilidad de versión en Postgres real, con ROLLBACK. El avance de clases pasó idempotencia, clase inexistente y retiro de publicación con ROLLBACK.

Suite completa de la etapa: 1.449 pruebas, 1.424 correctas y los mismos 25 fallos heredados de fixtures/navegación/categorías/inventario. La regresión posterior de premios y ventas pasó 29/29. Compilación webpack, TypeScript y lint focalizado correctos. No se presenta esta evidencia como aceptación OAuth ni como una compra/comisión real.

## Corrección del alta pendiente

Migraciones aditivas `20261202225130` y `20261202225541` aplicadas: activación del Reto tras prueba Whop, preparación propia de alias/consentimiento y bienvenida previa a afiliación. Las cuatro RPC tienen escritura solo de servidor; las anteriores no se sustituyen. La prueba estructural de activación pasó en Postgres real con ROLLBACK, incluidas revocación, revisión obsoleta e idempotencia. No equivale a OAuth real.

En la regresión ampliada: 349 pruebas, 345 correctas y cuatro fixtures heredados de categorías/inventario ya identificados. Las suites específicas del puente pasaron 94/94, negocio y aprobación 24/24, OAuth/afiliación 41/41; los grupos se superponen. Se corrigió también la retirada de una clase durante la comprobación final de Whop.

## Aceptación real del piloto

Whop validado en `3f8d000661771d88375b835c5eeb241011c883bc`, preservado en las publicaciones visuales posteriores. El retorno real añadió `_swuid`: se admite únicamente ese campo opcional, único y acotado como valor opaco ignorado. No participa en autenticación ni se guarda o reenvía. OAuth real pasó después de esta corrección.

Muestra: https://app.sociasdigitales.com/catalogo/alex-prueba . Conexión revisada, revisión 5, sin actor administrativo; identidad OAuth vigente y coincidente. Membresía aprobada automáticamente, sin cambios de planes o roles. Aula y negocio activos, totales separados en cero y cuenta excluida del ranking. Chrome medido a 390 px CSS sin desborde.

Pendiente: video y clases reales de esta edición, aceptación del circuito de venta manual desde alumna y administración, e ingestión automática de ventas del proveedor. No se amplió el piloto.

## Segunda cuenta de prueba

El alta desde el formulario real creó una cuenta gratuita confirmada y pendiente, sin encuesta Reto, alias ni identidad OAuth. El piloto admite exclusivamente los dos UUID explícitos en `SOCIAS_RETO_REVOLUTION_PILOT_OWNER_IDS`, `SOCIAS_WHOP_OAUTH_PILOT_OWNER_IDS` y `SOCIAS_WHOP_TEST_ACCOUNT_IDS`; las claves legacy del primer UUID siguen presentes. La nueva cuenta se excluye de las estadísticas, la encuesta agregada y el ranking. La migración `20261202234321` aplicó la separación explícita de ambas QA y el ensayo SQL de aislamiento, con ROLLBACK, pasó antes de la afiliación.

Diagnóstico adicional: una respuesta perdida de la encuesta anterior podía dejar la última pantalla mostrando un error aunque la base ya hubiera confirmado la encuesta. El servidor ahora devuelve el estado completo sin modificar respuestas y el cliente reanuda la navegación autorizada. La segunda aceptación real debe usar la encuesta propia, una identidad Whop distinta y un enlace autorizado de MujerBlack. Las demás alumnas mantienen su recorrido anterior hasta la aceptación y el despliegue general.
