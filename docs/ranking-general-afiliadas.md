# Ranking general de afiliadas

Regla definida por Alex el 1/12/2026: **1 USD de comisión individual verificada y aprobada = 1 punto**. Cada centavo USD equivale a una centésima de punto, sin redondeos ni conversiones ARS. Acreditación desde el 1/12/2026; no se importan ventas/comisiones históricas sin moneda ni prueba, ni se suma el ledger legacy de diciembre. El flujo previo de escritura del ranking diciembre debe permanecer deshabilitado. La evidencia es un comprobante privado, y Flor verifica tanto el importe de comisión USD como la referencia de operación; la afiliada declara esos datos, pero no se autoacredita. Reversión de una aprobación resta exactamente su asiento original; no se inventan puntos.

## Alcance

Participan Socias Academy, Desafío habilitado, Farmasi, Reto Diciembre aprobado y acceso explícito Afiliadas, siempre con perfil activo. Se deduplica por ID; quedan fuera cuenta de prueba, admin, gratuita pura y pendiente/revocada sin otro acceso vigente. Cada una ve sólo su propia posición, puntos e historial; Flor ve el top en dashboard y la clasificación completa con revisión de comprobantes. La tarjeta de Inicio también aparece en el aula de Reto y de forma compacta en Farmasi y Afiliadas. No otorga otros módulos o clases.

La misma base Supabase contiene las dos tablas aditivas `ranking_usd_commissions`, `ranking_usd_ledger` con RLS y permisos de servicio restringidos, RPC de envío/revisión/totales. Pruebas WebP privadas en el bucket `resultados`, bajo prefijo `ranking-usd/`, sin bucket nuevo. No se publica evidencia, emails, importe monetario de pares ni referencias crudas. Un mismo emisor/referencia normalizada y recibo idéntico se deduplican; la revisión humana valida referencias semánticas. No Whop.

El circuito USD requiere ambos gates `SOCIAS_RANKING_GENERAL_ENABLED` y `SOCIAS_RANKING_USD_ENABLED`; no activar en un despliegue sin migración, verificación de permisos, QA y aprobación del alcance. Sin ambos activos, permanece la conducta previa. Una lectura incompleta falla cerrada. No probar cuentas ni comprobantes reales sin autorización.
