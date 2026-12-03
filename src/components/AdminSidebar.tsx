'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import NavigationIcon from './NavigationIcon'
import { CantidadConsultasAdmin, useAdminConsultasAvisos } from './soporte/AdminConsultasAvisos'
import { ADMIN_NAVIGATION_GROUPS, ADMIN_NAVIGATION_MAIN, destinoSeccionAdmin, seccionAdminActiva, seccionAdminVisible, seccionesGrupoAdmin, type AdminNavigationData, type AdminNavigationSection } from '@/lib/admin-navigation'
const iconosGrupo = { programas: 'clases', comercial: 'productos', formacion: 'clases', herramientas: 'configuracion' } as const
const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]'
function EnlaceAdmin({ item, activo, exacto, datos, consultasSinLeer, consultasDesactualizadas, onNavigate }: { item: AdminNavigationSection; activo: string | null; exacto: string | null; datos: AdminNavigationData; consultasSinLeer: number; consultasDesactualizadas: boolean; onNavigate?: () => void }) {
  // Existing counts cover Desafío and Farmasi only; do not imply a verified total of all programs.
  const cantidad = item.href === '/admin/solicitudes' ? datos.solicitudesPendientes === null || datos.solicitudesFarmasiPendientes === null ? null : datos.solicitudesPendientes + datos.solicitudesFarmasiPendientes : undefined
  const seleccionado = activo === item.href
  return <Link href={destinoSeccionAdmin(item.href)} prefetch={false} onClick={onNavigate} aria-current={seleccionado ? exacto === item.href ? 'page' : 'location' : undefined} className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition ${foco} ${seleccionado ? 'bg-[#F4CAD8] font-semibold text-[#211C19]' : 'text-[#746A64] hover:bg-[#F4EFEA] hover:text-[#211C19]'}`}><span className="flex min-w-0 items-center gap-3"><NavigationIcon name={item.icon} /><span className="min-w-0 break-words">{item.label}</span></span>{cantidad === null ? <span aria-label="Solicitudes pendientes de Desafío y Farmasi sin comprobar" className="shrink-0 text-xs">—</span> : cantidad !== undefined && cantidad > 0 ? <span title="Pendientes de Desafío y Farmasi" aria-label={`${cantidad} solicitudes pendientes de Desafío y Farmasi`} className="shrink-0 rounded-full bg-[#FFFDFA] px-2 py-0.5 text-[11px] font-semibold text-[#211C19]">{cantidad}</span> : item.href === '/admin/notificaciones' ? <CantidadConsultasAdmin cantidad={consultasSinLeer} desactualizada={consultasDesactualizadas}/> : null}</Link>
}
export default function AdminSidebar({ datos, onNavigate }: { datos: AdminNavigationData; onNavigate?: () => void }) {
  const {resumen,desactualizada}=useAdminConsultasAvisos()
  const pathname = usePathname() ?? '', exacto = seccionAdminActiva(pathname), activo = seccionAdminVisible(pathname)
  const [programas,...otrosGrupos]=ADMIN_NAVIGATION_GROUPS
  const [inicio,...otrasEntradas]=seccionesGrupoAdmin(ADMIN_NAVIGATION_MAIN)
  const enlace=(item:AdminNavigationSection)=><EnlaceAdmin key={item.href} item={item} exacto={exacto} activo={activo} datos={datos} consultasSinLeer={resumen?.mensajesSinLeer??0} consultasDesactualizadas={desactualizada} onNavigate={onNavigate} />
  function grupoMenu(grupo:typeof ADMIN_NAVIGATION_GROUPS[number]){
    const grupoActivo=grupo.rutas.some(r=>r===activo)
    // Native details remains freely collapsible on the current page; only a
    // genuine navigation into a specific program opens that program group.
    const key=grupo.id==='programas'&&grupoActivo?grupo.id+':'+exacto:grupo.id
    return <details key={key} open={grupoActivo} className="group border-t border-[#E7DDD5] pt-2">
      <summary className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-3 py-3 text-[13px] font-semibold leading-5 text-[#294A38] transition-colors hover:bg-[#F4EFEA] ${grupo.id==='programas'&&grupoActivo?'bg-[#F4CAD8] text-[#211C19]':''} ${foco}`}><span className="flex min-w-0 items-center gap-3"><NavigationIcon name={iconosGrupo[grupo.id]} /><span className="min-w-0">{grupo.nombre}</span></span><svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 24 24" className="shrink-0 transition-transform group-open:rotate-180"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg></summary>
      <div className="ml-3 mt-1 space-y-1 border-l border-[#E7DDD5] pb-2 pl-2">{seccionesGrupoAdmin(grupo.rutas).map(enlace)}</div>
    </details>
  }
  return <nav data-admin-menu aria-label="Navegación de administración" className="sd-admin-navigation space-y-2">
    <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[.22em] text-[#746A64]">Panel de Flor</p>
    {inicio&&enlace(inicio)}
    {grupoMenu(programas)}
    {otrasEntradas.map(enlace)}
    {otrosGrupos.map(grupoMenu)}
  </nav>
}
