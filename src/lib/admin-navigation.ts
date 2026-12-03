import { ADMIN_SECTIONS } from './admin-sections'

export interface AdminNavigationData { nombre: string; solicitudesPendientes: number | null; solicitudesFarmasiPendientes: number | null }
export type AdminNavigationSection = typeof ADMIN_SECTIONS[number]
// Only daily workflows occupy the persistent first level. Program-specific
// entrances live together in Programas; old URLs and their permission gates stay.
export const ADMIN_NAVIGATION_MAIN = ['/admin', '/admin/programas', '/admin/alumnas', '/admin/solicitudes', '/admin/pedidos', '/admin/agenda', '/admin/notificaciones'] as const
export const ADMIN_PROGRAM_SECTIONS = ['/admin/socias', '/admin/desafio', '/admin/invitar', '/admin/reto-diciembre', '/admin/reto-diciembre/encuesta', '/admin/reto-diciembre/premios'] as const
export const ADMIN_NAVIGATION_GROUPS = [
  { id: 'comercial', nombre: 'Afiliadas y catálogo', rutas: ['/admin/whop-single-code', '/admin/afiliadas', '/admin/afiliadas/productos/whop', '/admin/reto-catalogo', '/admin/catalogos-personales', '/admin/reto-diciembre/ventas'] },
  { id: 'formacion', nombre: 'Formación y comunidad', rutas: ['/admin/classroom', '/admin/lanzamiento', '/admin/comunidad', '/admin/encuesta'] },
  { id: 'herramientas', nombre: 'Más herramientas', rutas: ['/admin/recursos', '/admin/resultados', '/admin/ranking-general', '/admin/metricas', '/admin/checklist', '/admin/productos', '/admin/afiliadas/productos', '/admin/modulos-accesos', '/admin/equipo', '/admin/configuracion'] },
] as const
export function seccionAdminActiva(pathname: string): AdminNavigationSection['href'] | null {
  const ruta = pathname.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/'
  return ADMIN_SECTIONS.filter(s => ruta === s.href || s.href !== '/admin' && ruta.startsWith(`${s.href}/`)).sort((a, b) => b.href.length - a.href.length)[0]?.href ?? null
}
export function seccionAdminVisible(pathname: string): AdminNavigationSection['href'] | null {
  const exacta = seccionAdminActiva(pathname)
  return ADMIN_PROGRAM_SECTIONS.some(ruta => ruta === exacta) ? '/admin/programas' : exacta
}
export function seccionesGrupoAdmin(rutas: readonly string[]): AdminNavigationSection[] {
  return rutas.map(ruta => ADMIN_SECTIONS.find(s => s.href === ruta)).filter((s): s is AdminNavigationSection => Boolean(s))
}
