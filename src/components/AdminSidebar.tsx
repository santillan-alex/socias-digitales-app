'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import NavigationIcon from './NavigationIcon'
import { CantidadConsultasAdmin, useAdminConsultasAvisos } from './soporte/AdminConsultasAvisos'
import { ADMIN_NAVIGATION_GROUPS, ADMIN_NAVIGATION_MAIN, destinoSeccionAdmin, seccionAdminActiva, seccionAdminVisible, seccionesGrupoAdmin, type AdminNavigationData, type AdminNavigationSection } from '@/lib/admin-navigation'
const iconosGrupo = { alumnas: 'solicitudes', programas: 'clases', comercial: 'productos', formacion: 'clases', herramientas: 'configuracion' } as const
const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]'
// A root is the same visual unit whether it is a direct route or a foldable group.
const raiz = 'border-t border-[#E7DDD5] pt-2'
const fila = 'flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 transition-colors'
const filaRaiz = 'py-3 text-[13px] font-semibold leading-5'
const seleccion = 'bg-[#F4CAD8] font-semibold text-[#211C19]'
const reposoRaiz = 'text-[#294A38] hover:bg-[#F4EFEA] hover:text-[#211C19]'
const consultaPrivada = {href:'/admin/notificaciones/consultas',label:'Consultas privadas',icon:'comunidad'} as const
type EntradaMenu = AdminNavigationSection | typeof consultaPrivada
function solicitudesPendientes(datos:AdminNavigationData):number|null{
  return datos.solicitudesPendientes===null||datos.solicitudesFarmasiPendientes===null?null:datos.solicitudesPendientes+datos.solicitudesFarmasiPendientes
}
function AvisoSolicitudes({cantidad,plegado=false}:{cantidad:number|null;plegado?:boolean}){
  if(cantidad===0)return null
  const clase=plegado?' group-open:hidden':''
  return cantidad===null?<span aria-label="Solicitudes pendientes de Desafío y Farmasi sin comprobar" className={'shrink-0 text-xs'+clase}>—</span>:<span title="Pendientes de Desafío y Farmasi" aria-label={`${cantidad} solicitudes pendientes de Desafío y Farmasi`} className={'shrink-0 rounded-full bg-[#FFFDFA] px-2 py-0.5 text-[11px] font-semibold text-[#211C19]'+clase}>{cantidad}</span>
}
function EnlaceAdmin({ item, activo, exacto, datos, consultasSinLeer, consultasDesactualizadas, onNavigate, principal=false, etiqueta, mostrarConsultas=false }: { item: EntradaMenu; activo: string | null; exacto: string | null; datos: AdminNavigationData; consultasSinLeer: number; consultasDesactualizadas: boolean; onNavigate?: () => void; principal?: boolean; etiqueta?: string; mostrarConsultas?: boolean }) {
  // Existing counts cover Desafío and Farmasi only; do not imply a verified total of all programs.
  const cantidad = item.href === '/admin/solicitudes' ? solicitudesPendientes(datos) : undefined
  const seleccionado = activo === item.href
  const href = item.href === consultaPrivada.href ? consultaPrivada.href : destinoSeccionAdmin(item.href)
  return <Link href={href} prefetch={false} onClick={onNavigate} aria-current={seleccionado ? exacto === item.href ? 'page' : 'location' : undefined} data-admin-nav-level={principal?'root':'child'} className={`${fila} ${principal?filaRaiz:'py-2 text-sm'} ${foco} ${seleccionado?seleccion:principal?reposoRaiz:'text-[#746A64] hover:bg-[#F4EFEA] hover:text-[#211C19]'}`}><span className="flex min-w-0 items-center gap-3"><NavigationIcon name={item.icon} /><span className="min-w-0 break-words">{etiqueta??item.label}</span></span>{cantidad !== undefined ? <AvisoSolicitudes cantidad={cantidad}/> : mostrarConsultas ? <CantidadConsultasAdmin cantidad={consultasSinLeer} desactualizada={consultasDesactualizadas}/> : null}</Link>
}
function FlechaGrupo(){return <svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 24 24" className="shrink-0 transition-transform group-open:rotate-180"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>}
const filaGrupo=(activa:boolean)=>`${fila} ${filaRaiz} cursor-pointer list-none [&::-webkit-details-marker]:hidden ${activa?seleccion:reposoRaiz} ${foco}`
const hijosGrupo='ml-3 mt-1 space-y-1 border-l border-[#E7DDD5] pb-2 pl-2'
export default function AdminSidebar({ datos, onNavigate }: { datos: AdminNavigationData; onNavigate?: () => void }) {
  const {habilitada:consultasHabilitadas,resumen,desactualizada}=useAdminConsultasAvisos()
  const pathname = usePathname() ?? ''
  const normalizada=pathname.split(/[?#]/,1)[0].replace(/\/+$/,'')
  const enConsultas=consultasHabilitadas&&(normalizada===consultaPrivada.href||normalizada.startsWith(`${consultaPrivada.href}/`))
  const exacto=enConsultas?normalizada:seccionAdminActiva(pathname), activo=enConsultas?consultaPrivada.href:seccionAdminVisible(pathname)
  const [alumnas,programas,comercial,...otrosGrupos]=ADMIN_NAVIGATION_GROUPS
  const [inicio,calendario,notificaciones]=seccionesGrupoAdmin(ADMIN_NAVIGATION_MAIN)
  const consultasSinLeer=resumen?.mensajesSinLeer??0
  const enlace=(item:EntradaMenu,principal=false,etiqueta?:string,mostrarConsultas=false)=><EnlaceAdmin key={item.href} item={item} exacto={exacto} activo={activo} datos={datos} principal={principal} etiqueta={etiqueta} mostrarConsultas={mostrarConsultas} consultasSinLeer={consultasSinLeer} consultasDesactualizadas={desactualizada} onNavigate={onNavigate} />
  const enlaceRaiz=(item:AdminNavigationSection,mostrarConsultas=false)=><div key={item.href} data-admin-nav-root={item.href} className={raiz}>{enlace(item,true,undefined,mostrarConsultas)}</div>
  function grupoMenu(grupo:typeof ADMIN_NAVIGATION_GROUPS[number]){
    const grupoActivo=grupo.rutas.some(r=>r===activo)
    // Native details remains freely collapsible on the current page; navigating
    // to a different destination opens the corresponding active group.
    const key=grupoActivo?grupo.id+':'+pathname:grupo.id
    return <details key={key} open={grupoActivo} data-admin-nav-root={grupo.id} className={`group ${raiz}`}>
      <summary data-admin-nav-level="root" className={filaGrupo(grupoActivo)}><span className="flex min-w-0 items-center gap-3"><NavigationIcon name={iconosGrupo[grupo.id]} /><span className="min-w-0 break-words">{grupo.nombre}</span></span><span className="flex shrink-0 items-center gap-1">{grupo.id==='alumnas'&&<AvisoSolicitudes cantidad={solicitudesPendientes(datos)} plegado/>}<FlechaGrupo/></span></summary>
      <div className={hijosGrupo}>{seccionesGrupoAdmin(grupo.rutas).map(item=>enlace(item))}</div>
    </details>
  }
  function notificacionesMenu(item:AdminNavigationSection){
    // Use the same existing feature/access gate as the panel's support bell.
    // When disabled, Notificaciones is a direct link; no inaccessible submenu.
    if(!consultasHabilitadas)return enlaceRaiz(item,true)
    const grupoActivo=activo===item.href||enConsultas
    return <details key={grupoActivo?'notificaciones:'+pathname:'notificaciones'} open={grupoActivo} data-admin-nav-root="notificaciones" className={`group ${raiz}`}>
      <summary data-admin-nav-level="root" className={filaGrupo(grupoActivo)}><span className="flex min-w-0 items-center gap-3"><NavigationIcon name={item.icon}/><span className="min-w-0 break-words">Notificaciones</span></span><span className="flex shrink-0 items-center gap-1">{consultasSinLeer>0&&<span className="group-open:hidden"><CantidadConsultasAdmin cantidad={consultasSinLeer} desactualizada={desactualizada}/></span>}<FlechaGrupo/></span></summary>
      <div className={hijosGrupo}>{enlace(item,false,'Avisos')}{enlace(consultaPrivada,false,undefined,true)}</div>
    </details>
  }
  return <nav data-admin-menu aria-label="Navegación de administración" className="sd-admin-navigation space-y-2">
    <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[.22em] text-[#746A64]">Panel de Flor</p>
    {inicio&&enlaceRaiz(inicio)}
    {[alumnas,programas,comercial].map(grupoMenu)}
    {calendario&&enlaceRaiz(calendario)}
    {notificaciones&&notificacionesMenu(notificaciones)}
    {otrosGrupos.map(grupoMenu)}
  </nav>
}
