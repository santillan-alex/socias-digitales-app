import { ADMIN_SECTIONS } from './admin-sections'

export interface AdminNavigationData { nombre: string; solicitudesPendientes: number | null; solicitudesFarmasiPendientes: number | null }
export type AdminNavigationSection = typeof ADMIN_SECTIONS[number]
// Separate people and admissions from programs and commercial work. Nested
// Reto survey/prize routes still highlight their program, not a duplicate link.
export const ADMIN_NAVIGATION_MAIN = ['/admin', '/admin/agenda', '/admin/notificaciones'] as const
export const ADMIN_PROGRAM_SECTIONS = ['/admin/reto-diciembre/encuesta', '/admin/reto-diciembre/premios'] as const
export const ADMIN_NAVIGATION_GROUPS = [
  { id: 'alumnas', nombre: 'Alumnas y solicitudes', rutas: ['/admin/alumnas', '/admin/solicitudes', '/admin/whop-single-code', '/admin/modulos-accesos'] },
  { id: 'programas', nombre: 'Programas', rutas: ['/admin/programas', '/admin/socias', '/admin/desafio', '/admin/invitar', '/admin/reto-diciembre'] },
  { id: 'comercial', nombre: 'Ventas y catálogo', rutas: ['/admin/pedidos', '/admin/reto-diciembre/ventas', '/admin/reto-catalogo', '/admin/afiliadas/productos/whop', '/admin/catalogos-personales', '/admin/afiliadas', '/admin/productos', '/admin/afiliadas/productos'] },
  { id: 'formacion', nombre: 'Formación y comunidad', rutas: ['/admin/classroom', '/admin/lanzamiento', '/admin/comunidad', '/admin/encuesta'] },
  { id: 'herramientas', nombre: 'Más herramientas', rutas: ['/admin/recursos', '/admin/resultados', '/admin/ranking-general', '/admin/metricas', '/admin/checklist', '/admin/equipo', '/admin/configuracion'] },
] as const
export function seccionAdminActiva(pathname: string): AdminNavigationSection['href'] | null {
  const ruta = pathname.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/'
  return ADMIN_SECTIONS.filter(s => ruta === s.href || s.href !== '/admin' && ruta.startsWith(`${s.href}/`)).sort((a, b) => b.href.length - a.href.length)[0]?.href ?? null
}
export function seccionAdminVisible(pathname: string): AdminNavigationSection['href'] | null {
  const exacta = seccionAdminActiva(pathname)
  return ADMIN_PROGRAM_SECTIONS.some(ruta => ruta === exacta) ? '/admin/reto-diciembre' : exacta
}
export function seccionesGrupoAdmin(rutas: readonly string[]): AdminNavigationSection[] {
  return rutas.map(ruta => ADMIN_SECTIONS.find(s => s.href === ruta)).filter((s): s is AdminNavigationSection => Boolean(s))
}

// Farmasi already has a dedicated management section inside Invitaciones.
export function destinoSeccionAdmin(ruta:AdminNavigationSection['href']):string{
  return ruta==='/admin/invitar'?'/admin/invitar#solicitudes-farmasi':ruta
}
