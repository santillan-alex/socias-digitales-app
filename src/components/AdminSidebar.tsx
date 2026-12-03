'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import NavigationIcon from './NavigationIcon'
import { ADMIN_NAVIGATION_GROUPS, ADMIN_NAVIGATION_MAIN, seccionAdminActiva, seccionAdminVisible, seccionesGrupoAdmin, type AdminNavigationData, type AdminNavigationSection } from '@/lib/admin-navigation'
const iconosGrupo = { comercial: 'productos', formacion: 'clases', herramientas: 'configuracion' } as const
const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]'
function EnlaceAdmin({ item, activo, exacto, datos, onNavigate, compacta=false }: { item: AdminNavigationSection; activo: string | null; exacto: string | null; datos: AdminNavigationData; onNavigate?: () => void; compacta?:boolean }) {
  // Existing counts cover Desafío and Farmasi only; do not imply a verified total of all programs.
  const cantidad = item.href === '/admin/solicitudes' ? datos.solicitudesPendientes === null || datos.solicitudesFarmasiPendientes === null ? null : datos.solicitudesPendientes + datos.solicitudesFarmasiPendientes : undefined
  const seleccionado = activo === item.href
  const etiqueta=compacta?item.label+(cantidad===null?' · solicitudes pendientes sin comprobar':cantidad!==undefined&&cantidad>0?' · '+cantidad+' solicitudes pendientes de Desafío y Farmasi':''):undefined
  return <Link href={item.href} prefetch={false} onClick={onNavigate} aria-current={seleccionado ? exacto === item.href ? 'page' : 'location' : undefined} title={compacta?item.label:undefined} aria-label={etiqueta} className={`relative flex min-h-11 w-full items-center gap-2 rounded-xl py-2 text-sm transition ${compacta?'justify-center px-2':'justify-between px-3'} ${foco} ${seleccionado ? 'bg-[#F4CAD8] font-semibold text-[#211C19]' : 'text-[#746A64] hover:bg-[#F4EFEA] hover:text-[#211C19]'}`}><span className={`flex min-w-0 items-center ${compacta?'justify-center':'gap-3'}`}><NavigationIcon name={item.icon} /><span className={compacta?'sr-only':'min-w-0 break-words'}>{item.label}</span></span>{cantidad === null ? <span aria-label="Solicitudes pendientes de Desafío y Farmasi sin comprobar" className={compacta?'absolute right-0.5 top-0.5 text-[10px]':'shrink-0 text-xs'}>—</span> : cantidad !== undefined && cantidad > 0 ? <span title="Pendientes de Desafío y Farmasi" aria-label={`${cantidad} solicitudes pendientes de Desafío y Farmasi`} className={`rounded-full bg-[#FFFDFA] py-0.5 font-semibold text-[#211C19] ${compacta?'absolute right-0.5 top-0.5 px-1 text-[9px] leading-3':'shrink-0 px-2 text-[11px]'}`}>{compacta&&cantidad>99?'99+':cantidad}</span> : null}</Link>
}
export default function AdminSidebar({ datos, onNavigate, compacta=false }: { datos: AdminNavigationData; onNavigate?: () => void; compacta?:boolean }) {
  const pathname = usePathname() ?? '', exacto = seccionAdminActiva(pathname), activo = seccionAdminVisible(pathname)
  return <nav data-admin-menu aria-label="Navegación de administración" className={`sd-admin-navigation ${compacta?'space-y-1.5':'space-y-2'}`}>
    <p className={compacta?'sr-only':'px-3 pb-2 text-[10px] font-semibold uppercase tracking-[.22em] text-[#746A64]'}>Panel de Flor</p>
    {seccionesGrupoAdmin(ADMIN_NAVIGATION_MAIN).map(item => <EnlaceAdmin key={item.href} item={item} exacto={exacto} activo={activo} datos={datos} onNavigate={onNavigate} compacta={compacta} />)}
    {ADMIN_NAVIGATION_GROUPS.map(grupo => {
      const grupoActivo=grupo.rutas.some(r=>r===activo)
      return <details key={grupo.id} open={grupoActivo} className="group border-t border-[#E7DDD5] pt-2">
        <summary title={compacta?grupo.nombre:undefined} aria-label={compacta?grupo.nombre:undefined} className={`flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl py-3 text-[13px] font-semibold leading-5 text-[#294A38] transition-colors hover:bg-[#F4EFEA] ${compacta?'justify-center px-1':'justify-between px-3'} ${compacta&&grupoActivo?'bg-[#F4CAD8]':''} ${foco}`}>
          <span className={`flex min-w-0 items-center ${compacta?'justify-center':'gap-3'}`}><NavigationIcon name={iconosGrupo[grupo.id]} /><span className={compacta?'sr-only':'min-w-0'}>{grupo.nombre}</span></span>
          <svg aria-hidden="true" focusable="false" width={compacta?11:14} height={compacta?11:14} viewBox="0 0 24 24" className="shrink-0 transition-transform group-open:rotate-180"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </summary>
        <div className={compacta?'mt-1 space-y-1 border-l border-[#E7DDD5] pb-2 pl-1':'ml-3 mt-1 space-y-1 border-l border-[#E7DDD5] pb-2 pl-2'}>{seccionesGrupoAdmin(grupo.rutas).map(item => <EnlaceAdmin key={item.href} item={item} exacto={exacto} activo={activo} datos={datos} onNavigate={onNavigate} compacta={compacta} />)}</div>
      </details>
    })}
  </nav>
}
