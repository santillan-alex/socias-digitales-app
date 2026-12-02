import Link from 'next/link'
import { leerMiCatalogoPersonal,catalogoPersonalHabilitado } from '@/lib/catalogo-personal-server'
import { RUTA_MI_CATALOGO } from '@/lib/catalogo-personal'
export default async function MiCatalogoPersonalLink({panelDiciembre=false}:{panelDiciembre?:boolean}={}){
 if(!catalogoPersonalHabilitado())return null
 const info=await leerMiCatalogoPersonal()
 if(info.estado!=='lista'||!info.elegible&&!info.alias)return null
 if(panelDiciembre)return <section aria-label="Mi catálogo y ventas" className="flex min-w-0 flex-col justify-between rounded-[24px] border border-[#E7DDD5] bg-[#F4CAD8] p-5 text-[#211C19] sm:p-6"><div><p className="text-xs font-medium text-[#294A38]">Tu negocio</p><h2 className="mt-2 font-serif text-[28px] tracking-tight">Mi catálogo y ventas</h2><p className="mt-2 max-w-xs text-sm leading-6 text-[#655B56]">{info.alias?"Tu alias está reservado. Estamos preparando los enlaces de compra y la vinculación a Whop.":"Reservá tu alias para tener tu propio catálogo. La vinculación a Whop y los enlaces de venta están en preparación."}</p></div><Link href={RUTA_MI_CATALOGO} prefetch={false} className="mt-5 inline-flex min-h-11 w-fit items-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white">{info.alias?"Ver mi catálogo":"Preparar mi catálogo"} <span aria-hidden="true" className="ml-3">→</span></Link></section>
 return <section className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5"><div><h2 className="font-serif text-2xl">Mi catálogo personal</h2><p className="mt-2 text-sm text-[#655B56]">Reservá tu alias de forma privada. La publicación, las compras y las comisiones todavía no están habilitadas.</p></div><Link href={RUTA_MI_CATALOGO} prefetch={false} className="inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white">{info.alias?'Ver mi alias':'Reservar mi alias'}</Link></section>
}
