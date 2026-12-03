'use client'
import {useState} from 'react'

const origin='https://app.sociasdigitales.com'
const retoRegistration=origin+'/registro/reto-diciembre'
const actionClass='flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-xl border border-[#E7DDD5] bg-[#FFFDFA] px-3 py-2 text-sm font-semibold leading-5 text-[#294A38] transition hover:border-[#EC9BB6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]'
const links=[
 {href:'/admin/invitar',label:'Enlaces de inscripción',caption:'Gratuito, Desafío, Socias y Farmasi'},
 {href:'/admin/solicitudes',label:'Solicitudes de acceso',caption:'Revisar inscripciones y permisos'},
 {href:'/admin/alumnas',label:'Todas las alumnas',caption:'Buscar fichas, estado y accesos'},
 {href:'/admin/classroom',label:'Clases y contenidos',caption:'Cargar y organizar videos'},
 {href:'/admin/agenda',label:'Calendario y próximos hitos',caption:'Programar encuentros'},
 {href:'/admin/pedidos',label:'Ventas y envíos Whop',caption:'Consultar pedidos del negocio'}
] as const
/** The admin home prioritizes existing operations, not more inferred KPIs.
 * Every destination is a real route; its original permission gate remains. */
export default function AdminWorkflowOverview({retoHabilitado}:{retoHabilitado:boolean}){
 const [copied,setCopied]=useState<'yes'|'error'|null>(null)
 async function copiarReto(){try{await navigator.clipboard.writeText(retoRegistration);setCopied('yes')}catch{setCopied('error')}}
 return <>
 {retoHabilitado&&<section aria-labelledby="admin-reto-title" className="min-w-0 rounded-[24px] border border-[#EC9BB6]/70 bg-[#F4CAD8] p-4 sm:p-5">
  <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[#294A38]">Edición actual</p><h2 id="admin-reto-title" className="mt-1 font-serif text-3xl font-semibold text-[#211C19]">Reto Diciembre</h2></div><a href="/admin/reto-diciembre" className="inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-4 py-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">Gestionar edición ↗</a></div>
  <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
   <div className="min-w-0 rounded-2xl bg-[#FFFDFA] p-4"><h3 className="text-base font-semibold">Inscribir alumnas</h3><label className="mt-2 block text-xs text-[#655B56]" htmlFor="registro-reto-panel">Enlace oficial del Reto</label><input id="registro-reto-panel" value={retoRegistration} readOnly onFocus={e=>e.currentTarget.select()} className="mt-2 min-h-11 w-full min-w-0 rounded-xl border border-[#E7DDD5] bg-white px-3 text-sm text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]"/>
    <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={()=>void copiarReto()} className="inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-4 py-2 text-sm font-semibold text-white">Copiar enlace</button><a href={retoRegistration} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full border border-[#E7DDD5] px-4 py-2 text-sm font-medium text-[#294A38]">Abrir</a></div>
    <p className="mt-2 text-xs leading-5 text-[#655B56]">Para probar una inscripción nueva, abrilo en una ventana privada.</p>
    {copied&&<p role="status" className="mt-2 text-xs font-medium text-[#294A38]">{copied==='yes'?'Enlace copiado.':'No se pudo copiar. Seleccioná el enlace y copialo.'}</p>}
   </div>
   <div className="grid grid-cols-2 gap-2">
    <a href="/admin/whop-single-code" className={actionClass}><span>Vinculaciones Whop</span><span aria-hidden="true">↗</span></a>
    <a href="/admin/reto-diciembre#inscripciones" className={actionClass}><span>Inscripciones del Reto</span><span aria-hidden="true">↗</span></a>
    <a href="/admin/reto-diciembre#clases" className={actionClass}><span>Clases del Reto</span><span aria-hidden="true">↗</span></a>
    <a href="/admin/reto-diciembre/encuesta" className={actionClass}><span>Encuesta del Reto</span><span aria-hidden="true">↗</span></a>
    <a href="/admin/reto-diciembre/ventas" className={actionClass}><span>Ventas verificadas</span><span aria-hidden="true">↗</span></a>
    <a href="/admin/reto-catalogo" className={actionClass}><span>Catálogo del Reto</span><span aria-hidden="true">↗</span></a>
   </div>
  </div>
 </section>}
 <section aria-labelledby="admin-quick-title" className="rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-4 sm:p-5">
  <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="admin-quick-title" className="font-serif text-2xl font-semibold text-[#211C19]">Accesos rápidos</h2><span className="text-xs text-[#746A64]">Tu operación cotidiana</span></div>
  <div className="mt-4 grid grid-cols-2 gap-2 xl:grid-cols-3">{links.map(l=><a key={l.href} href={l.href} className={actionClass}><span className="min-w-0"><span className="block">{l.label}</span><span className="mt-1 block text-xs font-normal text-[#746A64]">{l.caption}</span></span><span aria-hidden="true" className="shrink-0 text-lg leading-none">↗</span></a>)}</div>
 </section>
 </>
}
