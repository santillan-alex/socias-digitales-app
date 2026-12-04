# Agenda de Socias: corte de escritor y audiencia Afiliadas (propuesta)
Estado: **candidato local, sin aplicación ni datos reales.** Misma base y bucket existentes. No borrar ni reemplazar una colección anterior independiente.

## Preparación y autorización
- Base exacta de GitHub `f53e0c9f9afd8c611ab49d83db4519911a05fb0f`, árbol `dc6d42498cd19e6a6f9e0d312e405f701185e6ae`.
- Los flags `SOCIAS_AGENDA_V2_ENABLED`, `SOCIAS_AGENDA_CUTOVER_ENABLED`, `SOCIAS_AGENDA_AFILIADAS_ENABLED` permanecen apagados hasta revisión. El nuevo corte exige V2 y CUTOVER verdaderos; la página V2 puede abrirse en solo lectura previamente. No habilitar ninguna edición desde una versión previa de la app.
- Verificar, con metadatos autorizados y sin divulgar enlaces, existencia/revisión de los objetos privados originales; si el antiguo objeto V2 ya contiene una agenda, detener y revisar una reconciliación por separado. No eliminar ni pisar ese objeto. Revisar que los despliegues históricos no mantengan ediciones operativas antes de activar.
- La documentación oficial [Cloudflare R2 conditional operations](https://developers.cloudflare.com/r2/api/s3/conditional-operations/) confirma condiciones de escritura atómicas en el destino, `If-Match` para versión concreta e `If-None-Match: *` para creación única. No certifica el bucket real, conectividad o configuración.

## Corte único explícito
1. La lectura V2 presenta la agenda anterior normalizada sin escribir. Al activar, la primera acción de guardado exige confirmación explícita de Flor; el objeto privado canónico actual sigue siendo la única autoridad.
2. Reservar el antiguo path de colección separada con un marcador sin datos, únicamente si no existe. Leer y comprobar el marcador exacto. Si existe una colección, error, estado ambiguo o formato desconocido, detener; no continuar ninguna escritura.
3. Verificar revisión de la agenda anterior otra vez, guardar colección en el objeto canónico con CAS fuerte. Conservar los IDs anteriores; editar/ocultar, no borrar. El primer corte conserva en el documento canónico una copia privada exacta de bytes y revisión previa, jamás incluida en DTO o logs.
4. Lectura real de colección, igualdad de hitos y archivo legado y marcador. No afirmar éxito solo por la respuesta de escritura. Si falla/conflicto, recargar antes de reintentar. Una escritura anterior legítima que gana el CAS permanece; marcador reservado no elimina ningún dato.
5. Banderas de nuevas audiencias no sustituyen pertenencia ni etiqueta de encuentro. El flag Afiliadas requiere la migración aditiva del singleton existente. Default falso, no backfill, sin alterar la versión/valores anteriores.

## Rollback hacia adelante
- Antes de primer corte, apagar CUTOVER conserva legado intacto; no borrar el marcador si ya reservado. Volver a leer y decidir con revisión fresca.
- Después del corte, apagar CUTOVER no impide leer/editar colección (si V2 sigue habilitada). Si se apaga V2, el alumno conserva lectura del objeto canónico y audiencias previas permitidas; nuevas segmentaciones se cierran según flags. El editor anterior devuelve conflicto y no reabre escrituras. El archivo anterior permanece privado e inmutable.
- No revertir binario a un writer anterior. Ante incidente, pausar edición, mantener código compatible de lectura, verificar autoridad/estado/revisión exacta y recuperar por una edición hacia adelante con CAS conservando TODOS los IDs y audiencias aprobadas vigentes; no restaurar solo el documento original encima de encuentros nuevos. Reconciliar datos únicamente con autorización y revisión humana. El marcador no se elimina.
- Pruebas locales con objetos sintéticos: creación condicional, conservación byte a byte, conflicto de revisión y lectura sin escritura, ausencia/colección previa no sobrescrita, rollback de flags y exclusión de cohortes. No son prueba de R2 real ni de permisos de producción.

## Audiencias
Academy, Desafío, Farmasi, Reto Diciembre (aprobada+encuesta), Gratis (sin otro acceso/solicitud excluyente) y Afiliadas (grant individual confirmado) son independientes. Solo Afiliadas requiere nueva columna. La casilla habilita un módulo únicamente si coincide con una audiencia explícitamente asignada al encuentro. No habilita Academy, CRM, materiales ni otras áreas. Ranking es una excepción separada. El resto de módulos permanece fijo/pendiente hasta contar con autorización real y RLS específica, no solo menú.
