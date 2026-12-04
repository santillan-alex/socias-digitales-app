// Fixed UI and API vocabulary; no provider body, identifiers or credentials.
export const RESULTADOS_CREAR_WHOP_PILOTO=['created','already_active','blocked','identity_unconfirmed','read_unavailable','write_denied','write_unconfirmed'] as const
export type ResultadoCrearWhopPiloto=typeof RESULTADOS_CREAR_WHOP_PILOTO[number]
export type EstadoCrearWhopPiloto=ResultadoCrearWhopPiloto|'ready'|'retry_ready'|'third_ready'|'claimed'|'attempt_exists'|'disabled'|'denied'|'unavailable'|'invalid_request'
export function esResultadoCrearWhopPiloto(s:unknown):s is ResultadoCrearWhopPiloto{return typeof s==='string'&&(RESULTADOS_CREAR_WHOP_PILOTO as readonly string[]).includes(s)}
export function esEstadoCrearWhopPiloto(s:unknown):s is EstadoCrearWhopPiloto{return esResultadoCrearWhopPiloto(s)||s==='ready'||s==='retry_ready'||s==='third_ready'||s==='claimed'||s==='attempt_exists'||s==='disabled'||s==='denied'||s==='unavailable'||s==='invalid_request'}
