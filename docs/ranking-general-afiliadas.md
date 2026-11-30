# Ranking general de afiliadas — sólo lectura, alcance conocido

Implementación propuesta sobre el candidato integrado `b8b64ef`, con gate de servidor `SOCIAS_RANKING_GENERAL_ENABLED=true` (ausente por defecto). No hay nueva migración, cambios de permisos, datos ni mutaciones. No se usa Whop ni se modifica ranking/política existente.

## Participación

Se deduplica por ID protegido: todas las alumnas activas no admin ni cuenta de prueba explícita con cualquiera de los siguientes contextos actuales: Socia Academy, Desafío realmente habilitado (flag y estado habilitada), Farmasi habilitada, membresía Reto Diciembre aprobada, o acceso explícito a Afiliadas. Una cuenta gratuita puede participar si Flor habilitó uno de esos contextos; gratuita pura, roles legados no acompañados por acceso vigente, solicitud pendiente/revocada sin otro contexto, cuenta pausada/cancelada y cuenta de prueba se excluyen. Las afiliadas sin actividad permanecen elegibles.

Esto determina sólo visibilidad de ranking, no otorga cursos, resultados, calendario, administración, ni otros módulos. La alumna recibe su propio total y puesto privado; Flor recibe sólo nombres y totales/puestos del roster completo. No se serializan datos de compañeras a una alumna, ni compradores, comprobantes, emails o importes monetarios.

## Puntos reales y limitación

La única fuente de puntos verificable hoy es `ranking_december_totals()` que suma los asientos firmados del ledger diciembre (reversión resta el asiento original). El ranking general no se limita a quienes pertenecen al Reto Diciembre, pero **la cobertura de los puntos sí es la edición diciembre 2026, explícitamente etiquetada**. No se reutilizan montos legacy de ventas/comisiones (sin moneda/prueba suficiente), no hay backfill, nueva tasa, regalos, conversión ARS ni doble conteo. Se muestra un estado “Flor todavía no definió la regla” antes de configuración; no se inventa saldo cero ni puesto en ese estado. Con política definida, cero verificado significa sin actividad puntuada, y puesto — hasta la primera puntuación. Empates conservan el mismo puesto. Cualquier lectura incompleta (límite 1000 por fuente, conteo exacto) o inconsistencia falla cerrada, sin clasificación parcial.

El circuito existente de acreditación utiliza ventas individuales de Resultados con su comprobante y aprobación explícita. No se amplía aquí el derecho a subir pruebas a quienes no tienen dicho módulo (por ejemplo Reto-only sin otro acceso); todas las elegibles pueden ver posición/puntos propios y aparecer en el listado de Flor. Para admitir **nuevas ventas de todos los tipos sin conceder Resultados**, definir y revisar una futura captura de evidencia específica; para puntos históricos o período general permanente, aprobar reglas y un único ledger de campañas con política explícita, evitar cualquier doble acreditación y revisar migración. No llamar permanente a la cobertura actual.

## Integración

- `RankingGeneralAlumna` es componente SSR autocontenido; colocar en Inicio de las alumnas y en el aula única de Reto Diciembre (allí sólo aprobadas).
- `RankingGeneralFlor` SSR como nodo en Panel de Flor. Tiene preview top tres y link `/admin/ranking-general`, lista completa privada.
- No se agregan rutas nav de alumnado ni se modifica el ranking legacy /ranking. Cuenta de prueba conocida se excluye exactamente por ID, no por nombre.
- La regla se gestiona en el circuito ya existente /admin/resultados (gate `SOCIAS_RANKING_SALES_ENABLED`), no se crea configuración duplicada.

Pruebas unitarias/SSR sintéticas incluidas. No se conectó BD real, no se activó gate. Revisar los conteos y permisos reales sin escribir antes de habilitarlo.
