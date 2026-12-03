export const TIPOS_SOLICITUD = ['farmasi', 'reto-diciembre', 'desafio'] as const
export type TipoSolicitud = typeof TIPOS_SOLICITUD[number]
export type FiltroSolicitud = 'todas' | TipoSolicitud
export const TAMANO_SOLICITUDES = 20
export const SOLICITUDES_META = {
  farmasi: { nombre: 'Farmasi', href: '/admin/invitar#solicitudes-farmasi', requisito: 'Cuenta activa y correo confirmado.' },
  'reto-diciembre': { nombre: 'Reto Diciembre', href: '/admin/reto-diciembre', requisito: 'Cuenta activa, correo confirmado y encuesta completa. El recorrido nuevo continúa con Whop.' },
  desafio: { nombre: 'Desafío Socias', href: '/admin/desafio', requisito: 'Revisión de la inscripción desde Desafío Socias.' },
} as const
export type PreparacionSolicitud = { cuentaActiva: boolean | null; correoConfirmado: boolean | null; encuestaCompleta: boolean | null; flujoWhop?: boolean | null }
export type FilaSolicitud = { id: string; nombre: string; fecha: string; preparacion?: PreparacionSolicitud }
export function listaParaAprobar(tipo: TipoSolicitud, datos?: PreparacionSolicitud): boolean {
  return tipo === 'reto-diciembre' && datos?.flujoWhop !== true && datos?.flujoWhop !== null && datos?.cuentaActiva === true && datos.correoConfirmado === true && datos.encuestaCompleta === true
}
export type GrupoSolicitud =
  | { estado: 'lista'; total: number; filas: FilaSolicitud[] }
  | { estado: 'error'; total: null; filas: [] }
  | { estado: 'deshabilitado'; total: null; filas: [] }
  | { estado: 'inscripcion_libre'; total: 0; filas: [] }
export type BandejaSolicitudes = Record<TipoSolicitud, GrupoSolicitud>
export function filtroSolicitud(valor: unknown): FiltroSolicitud {
  return TIPOS_SOLICITUD.find(tipo => tipo === valor) ?? 'todas'
}
export function paginaSolicitud(valor: unknown): number {
  return typeof valor === 'string' && /^[1-9][0-9]{0,3}$/.test(valor) ? Number(valor) : 1
}
export function totalSolicitudes(grupos: BandejaSolicitudes): number | null {
  const activos = TIPOS_SOLICITUD.map(tipo => grupos[tipo]).filter(grupo => grupo.estado !== 'deshabilitado'&&grupo.estado!=='inscripcion_libre')
  return activos.every(grupo => grupo.estado === 'lista') ? activos.reduce((suma, grupo) => suma + (grupo.total ?? 0), 0) : null
}
export function urlSolicitudes(tipo: FiltroSolicitud, pagina = 1) {
  const params = new URLSearchParams()
  if (tipo !== 'todas') params.set('tipo', tipo)
  if (pagina > 1) params.set('pagina', String(pagina))
  const query = params.toString()
  return '/admin/solicitudes' + (query ? '?' + query : '')
}
