'use client'

import Link from 'next/link'
import { CantidadConsultasAdmin, useAdminConsultasAvisos } from './AdminConsultasAvisos'
const rutas=[{href:'/admin/notificaciones',texto:'Avisos'},{href:'/admin/notificaciones/consultas',texto:'Consultas privadas'}] as const
export default function BandejaComunicacionNav({actual}:{actual:'avisos'|'consultas'}){
 const {resumen,desactualizada}=useAdminConsultasAvisos()
 return <nav aria-label="Bandeja de comunicación" className="mt-5 flex flex-wrap items-center gap-2">
  {rutas.map((ruta,i)=>{const seleccionada=actual===(i===0?'avisos':'consultas');return <Link key={ruta.href} href={ruta.href} prefetch={false} aria-current={seleccionada?'page':undefined} className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-5 py-2.5 text-center text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] ${seleccionada?'border-[#294A38] bg-[#294A38] text-white':'border-[#E7DDD5] bg-[#FFFDFA] text-[#294A38] hover:bg-[#F4CAD8]/40'}`}>{ruta.texto}{i===1&&<CantidadConsultasAdmin cantidad={resumen?.mensajesSinLeer??0} desactualizada={desactualizada} clara={seleccionada}/>}</Link>})}
 </nav>
}
