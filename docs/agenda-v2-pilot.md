# Agenda de clases v2 — implementación local de piloto

Base: commit productivo auditado `f68a3c003048a10ab47bca6457920e1b3afcf9ac`. Esta implementación no está publicada ni ha escrito objetos en R2; toda la verificación usa datos ficticios y servicios simulados.

## Gestión
Flor administra hasta 50 encuentros, con un ID estable, fecha y hora Argentina, enlace HTTPS opcional y audiencia explícita (Socias, Desafío, Farmasi). Publicar no envía emails ni push. Un encuentro oculto conserva su ID y no se muestra a alumnas; este piloto no elimina ni archiva automáticamente el historial. Crear uno nuevo comienza sin audiencias por defecto. El formulario conserva cambios al fallar y distingue los datos publicados de un borrador local.

## Lectura y transición
- Nuevo objeto privado `plataforma/agenda-v2.json`, con versión 2, colección de hitos, autor/fecha de actualización y ETag opaco fuerte.
- La ausencia de v2 (404) permite leer v1, con el identificador histórico `proximo-encuentro`. No se modifica v1 ni se crea v2 al leer. Un error de lectura de v2 no se interpreta como ausencia ni activa otro fallback.
- GET de gestión devuelve revisión que distingue origen v1/v2. Primer guardado explícito lee v1 y comprueba su revisión, luego crea v2 con If-None-Match. Posteriores guardados comparan revisión y usan If-Match; el éxito requiere confirmar nuevamente el documento guardado. Las revisiones antiguas o conflictos mantienen formulario y no afirman éxito.
- La gestión y lectura requieren los mismos perfiles y sesión protegidos que antes. La transición no cambia tablas, RLS, autenticación ni roles. Una sesión de alumna obtiene solamente campos visibles de encuentros publicados para su audiencia; Farmasi requiere flag protegido y estado activo. Un perfil mixto recibe la unión sin duplicación. Una alumna exclusiva Farmasi no recibe las tareas Mi día por este módulo.
- Inicio SSR, lector lateral y API comparten la proyección de colección. El banner conserva el encuentro con horario previsto de hoy aun si hay otro futuro (sin asumir transmisión en vivo ni duración), distingue la próxima clase y ofrece acceso a la agenda completa; el encuentro anterior deja de mostrarse al cambiar el día ART. El calendario mensual consume el contexto actualizado del provider; en un error se retiran horarios/enlaces antiguos hasta una lectura correcta.

## Antes de producción
El cambio de dos objetos no puede hacer atómica la comprobación del ETag de v1 y el primer PUT v2. La transición se debe coordinar para que el editor v1 quede congelado antes del primer guardado v2; no deben convivir escritores v1 y v2. Revisar v1 y su revisión en un entorno aislado, confirmar plan de recuperación y conservar v2 si se revierte código (no usar una vuelta a v1 para sobreescribir v2). Antes de habilitar confirmar el esquema real, comportamiento de ETag en R2 mediante fixture privado aislado, revisión visual en Chrome 320/390/430/1024 px, pruebas de sesión/grants y validación de navegación. No se han realizado estas comprobaciones físicas ni en producción con este piloto.

## Gate de corte integrado
`SOCIAS_AGENDA_V2_ENABLED=true` debe permanecer ausente hasta ejecutar las pruebas de R2 y coordinar el corte. Ausente: panel y API v1 originales; Inicio/lectores consultan v1 y Farmasi no adquiere agenda. Presente: panel y API privada v2, API v1 rechaza guardados y consultas para obligar a actualizar el panel. Desactivar después del primer guardado v2 NO es un rollback correcto: conservar v2 y planificar una recuperación explícita sin sobreescribir v1. Deshabilitar/fijar sin acceso las versiones anteriores al corte para que no exista escritor v1 alternativo.
