# Consultas privadas · Reto Diciembre

One conversation per confirmed active Reto participant, including an enrolled
student whose commercial affiliation is pending. The feature is independent of
Whop; it never touches affiliation, plans, purchases, commissions, ranking,
community posts, legacy queries, broadcast notices, email/push, or uploads.

## Release / permissions

1. Apply additive migration `20261203112849_reto_private_support.sql` only after
   reviewing the exact production schema and permissions. Its existing-column
   gates match the already-used Reto survey/membership and session structures.
2. Check SQL migration twice in isolation and verify no browser/service-role
   direct table privileges. Three RPCs execute only as `service_role` and enforce
   confirmed active real session, exact role, and complete published enrollment
   survey for the owner. All internal helpers are denied to every API role.
3. Deploy reviewed routes/UI. `RETO_DICIEMBRE_ENABLED`,
   `SOCIAS_RETO_SOPORTE_ENABLED`, and `SOCIAS_RETO_SOPORTE_SCHEMA_READY` must
   all equal `true`. The two new flags are disabled unless expressly configured.
4. Smoke-test authorization as a real eligible account and a separate admin.
   Do not create or send any production messages merely for deployment QA
   without approval. Disabling the feature flags stops access without deleting
   history. No production changes were made by this implementation.

## API contract

Student: `GET /api/reto-diciembre/soporte` returns `{estado:'lista',
conversacion:null|Conversacion}`. `?antes=<seq>` returns the page before that
message. Student `POST` accepts exactly `{accion:'mensaje',requestId:uuid,texto}`
or `{accion:'leer',hasta:seq}`. No other owner, thread ID or role may be sent.

Staff: `GET /api/admin/notificaciones/consultas[?pagina=N]` returns
`{estado:'lista',conversaciones:[ResumenAdmin],total,pendientes,sinLeer,pagina,tamano:50}`.
`sinLeer` at list level counts conversations with unread student messages.
`GET ?id=<uuid>[&antes=<seq>]` returns `{estado:'lista',conversacion:ConversacionAdmin}`.
Staff POST exact `{accion:'mensaje',id,revision,requestId,texto}`,
`{accion:'resolver',id,revision}`, `{accion:'leer',id,hasta}` only. Staff can
read prior conversation history and resolve it, but cannot send to a currently
ineligible, revoked or inactive owner. No arbitrary new recipients or threads.

`Resumen` = `{id,estado,revision,actualizadoAt,ultimoSeq,sinLeer}` with
`estado:'pendiente'|'respondida'|'resuelta'`. `ResumenAdmin` adds only `nombre`
from that profile. `Conversacion` adds `{mensajes:[{seq,autor,texto,creadoAt}],
hayMasAntiguos:boolean}`. `ConversacionAdmin` adds `nombre`. Messages sorted
chronologically within the latest page (50); use first seq as `antes` for older.
All identity/session/survey/author/request identifiers remain server-only.

Every successful POST returns `{ok:true}`; GET refresh to obtain confirmed
state. `400/401/403/404/409/413/415/429/503` return a generic `{error}` with no
private payload. Reuse the same request UUID only to retry the identical
unchanged message; server verifies same actor/thread/body before confirming it.
Staff replies/resolve require current conversation revision. Student sends
reopen resolved conversations. Read markers advance monotonically only up to a
sequence actually present in the current conversation, independently of state;
GET never marks messages read. Both API routes private `no-store`, mutations
same-origin JSON and bounded size. Plain text 1–2000 chars only, no automatic
links, files, external notifications. Student sends maximum five/minute and
30/day per conversation; staff 15/minute and 100/day per conversation.

## Verification

`node --test tests/reto-support-api.test.cjs`

Run real local PGlite with vetted module path (not production), e.g.
`SOCIAS_PGLITE_MODULE=/path/to/pglite/dist/index.js node --test tests/reto-support-sql.test.mjs`.
The SQL fixture covers direct privileges, confirmed active sessions, own vs
other owner, admin-only routes, no public data, idempotency, CAS conflict,
read watermarks, reopened threads, revocation, rate limits, and pagination.

### Notificación in-app al equipo

`GET /api/admin/notificaciones/consultas/resumen` exposes only
`{estado:'lista',mensajesSinLeer,conversacionesSinLeer,pendientes,totalMensajesAlumna}`.
An active confirmed administrator must have the same private support/session
permission on every request. It is `no-store`, rejects query parameters, and
never marks a conversation read. `mensajesSinLeer` counts each retained
student message newer than its thread's shared staff read cursor; two consecutive
messages in one conversation count as two, while an identical request retry
remains one. Staff replies are not student events. `totalMensajesAlumna` is the
exact count of all retained student messages, used for live detection even if the
team acknowledges messages concurrently. Counts can decrease after an authorized
profile/history deletion; the client should resync its baseline without raising
a new-message alert for that decrease. The existing explicit `leer` action is the
only normal way to advance a thread's staff read cursor.

Migration `20261203115643_reto_support_notification_summary.sql` adds an indexed
count-only service RPC, without changing existing support tables, messages,
permissions, emails, push, broadcast notices, or other programs. Alerts are
visible inside the administration app only while the authenticated staff UI is
open. No external delivery, recipient data or text is generated.
