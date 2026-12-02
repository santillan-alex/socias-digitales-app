# Reto Diciembre: recorrido nuevo y aceptación

El catálogo nativo de Alex Prueba está validado en producción. Esta etapa agrega identidad Whop mediante OAuth, encuesta propia versionada, bienvenida, progreso y un registro separado de ventas brutas. El intercambio OAuth real todavía requiere su credencial de servidor y la aceptación con la cuenta de prueba. No presentarlo como comprobado hasta cerrar ese recorrido.

## Publicación y compatibilidad

- `SOCIAS_RETO_REVOLUTION_ENABLED=true` habilita el recorrido nuevo. `SOCIAS_RETO_REVOLUTION_PILOT_OWNER_ID` lo restringe a un UUID exacto; vacío o inválido cierra el acceso nuevo. El resto conserva `LegacyRetoClassroom`, copiado de la portada restaurada publicada.
- La encuesta propia, el aprendizaje y las ventas tienen sus condiciones de disponibilidad y de esquema. El piloto debe respetarse también en el formulario, los redireccionamientos y las aprobaciones administrativas.
- Bienvenida se selecciona mediante el tipo explícito de clase. No se inventa un video ni se reutiliza una clase general. Flor puede cargarlo en la administración del Reto.
- Una identidad Whop no habilita planes. Cohorte, encuesta, titularidad y afiliación comercial se verifican por separado. Después de la prueba de titularidad y afiliación, la vinculación no exige una segunda revisión manual en Socias.

## OAuth

App comercial existente: `app_QNNmSWRkPNwTr1`, negocio MujerBlack. Modo confidencial y permiso `oauth:token_exchange`. Retorno nuevo guardado y confirmado desde Chrome: `https://app.sociasdigitales.com/api/whop/callback`. Se conserva el retorno anterior.

Variables solo de servidor: `WHOP_OAUTH_CLIENT_ID`, `WHOP_OAUTH_CLIENT_SECRET`, `WHOP_OAUTH_REDIRECT_URI`, `SOCIAS_WHOP_OAUTH_ENABLED`. Durante la aceptación usar también `SOCIAS_WHOP_OAUTH_PILOT_OWNER_ID` con Alex Prueba. La clave comercial existente no debe sustituir al secreto de esta App. No enviar secretos por chat ni guardarlos en el repositorio.

Scopes `openid profile`, PKCE S256, estado de un uso ligado a la sesión, emisor fijo y doble lectura autenticada de identidad. No se confía en un ID token sin verificar ni se guardan access/refresh tokens. Identidad válida durante 30 días; retirar el enlace comercial no vuelve a habilitarlo automáticamente.

El callback estándar incluye código y estado en la URL. Vercel puede registrarlos en Runtime Logs; no hay una promesa de redacción previa. No se imprimen URL, códigos ni respuestas de tokens en logs de la aplicación. PKCE, secreto de cliente, sesión y consumo de un uso impiden canjear un código aislado de esos registros. No se amplían scopes ni se exportan registros sensibles para depurar.

## Esquemas aplicados

Las migraciones OAuth, ventas brutas, bienvenida/progreso y encuesta versionada del 02/12 están aplicadas en la misma base `yfsyotuykanbugxwxefv`. Sus tablas privadas tienen RLS y carecen de permisos de escritura anónima o autenticada; los escritores son del servidor. La encuesta permite lectura propia y administrativa.

La prueba `supabase/tests/reto_business_revenue_rollback.sql` pasó en Postgres real: carga, reintento, aprobación de administrador, rechazo de autoaprobación, separación de bruto/comisión, exclusión QA del ranking, reversión y registro inmutable. Todo se revierte al terminar; no hay ventas ficticias persistidas.

## Puntos y límites

USD 1 de facturación bruta = 1 punto. ARS 1.700 = USD 1. Se agregan centavos antes de convertir y redondear. Los puntos conservan centésimas completas, para que el redondeo monetario de pantalla nunca conceda un premio antes de alcanzar ARS 510.000 o ARS 1.700.000. La comisión se informa separada; si falta una comisión aprobada, el total se muestra desconocido. Los resultados históricos que guardan comisiones no se reinterpretan como ventas brutas.

Las ventas manuales requieren comprobante privado y aprobación de Flor. Las pruebas usan `is_test` derivado del UUID, deduplicación separada y nunca participan de clasificación o totales reales. La estructura contempla eventos de proveedor, pero no activa importación automática de pagos Whop sin un webhook verificado y una correlación exacta.

## Pendientes de aceptación real

1. Retorno OAuth guardado y secreto configurado en Vercel por canal seguro.
2. Alex completa su encuesta propia y entra a la cohorte aprobada.
3. Autoriza su Whop, presenta un enlace y obtiene catálogo sin una segunda aprobación en Socias; comprobar retiro y reintento.
4. Registrar una venta de prueba desde la app, revisarla en el panel y comprobar los totales privados y la exclusión del ranking.
5. Cargar el video real de bienvenida y comprobar reproducción y progreso. Hasta entonces se muestra su disponibilidad pendiente.

Las vistas locales de diseño usan datos ficticios identificados y no equivalen a estos recorridos autenticados. Se comprobaron 60 combinaciones de aula/ventas, alumnas/administración y estados en 320/360/390/430/1280 px sin desborde; se ajustó la cifra protagonista en celular y se volvió a comprobar. La encuesta también pasó aislamiento RLS, inicialización, CAS e inmutabilidad de versión en Postgres real, con ROLLBACK. El avance de clases pasó idempotencia, clase inexistente y retiro de publicación con ROLLBACK.

Suite completa de la etapa: 1.449 pruebas, 1.424 correctas y los mismos 25 fallos heredados de fixtures/navegación/categorías/inventario. La regresión posterior de premios y ventas pasó 29/29. Compilación webpack, TypeScript y lint focalizado correctos. No se presenta esta evidencia como aceptación OAuth ni como una compra/comisión real.
