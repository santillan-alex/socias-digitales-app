import { ADMIN_SECTIONS } from './admin-sections'

export interface AdminNavigationData { nombre: string; solicitudesPendientes: number | null; solicitudesFarmasiPendientes: number | null }
export type AdminNavigationSection = typeof ADMIN_SECTIONS[number]
// Daily workflows stay at first level. Programas is its own expandable group;
// nested Reto management routes still highlight the Reto rather than a duplicate item.
export const ADMIN_NAVIGATION_MAIN = ['/admin', '/admin/alumnas', '/admin/solicitudes', '/admin/pedidos', '/admin/agenda', '/admin/notificaciones'] as const
export const ADMIN_PROGRAM_SECTIONS = ['/admin/reto-diciembre/encuesta', '/admin/reto-diciembre/premios'] as const
export const ADMIN_NAVIGATION_GROUPS = [
  { id: 'programas', nombre: 'Programas', rutas: ['/admin/programas', '/admin/socias', '/admin/desafio', '/admin/invitar', '/admin/reto-diciembre'] },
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
  return ADMIN_PROGRAM_SECTIONS.some(ruta => ruta === exacta) ? '/admin/reto-diciembre' : exacta
}
export function seccionesGrupoAdmin(rutas: readonly string[]): AdminNavigationSection[] {
  return rutas.map(ruta => ADMIN_SECTIONS.find(s => s.href === ruta)).filter((s): s is AdminNavigationSection => Boolean(s))
}

// Farmasi already has a dedicated management section inside Invitaciones.
export function destinoSeccionAdmin(ruta:AdminNavigationSection['href']):string{
  return ruta==='/admin/invitar'?'/admin/invitar#solicitudes-farmasi':ruta
}
