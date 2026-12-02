import Link from 'next/link'
import { leerMiCatalogoPersonal,catalogoPersonalHabilitado } from '@/lib/catalogo-personal-server'
import { RUTA_MI_CATALOGO } from '@/lib/catalogo-personal'
export default async function MiCatalogoPersonalLink(){
 if(!catalogoPersonalHabilitado())return null
 const info=await leerMiCatalogoPersonal()
 if(info.estado!=='lista')return null
 if(!info.elegible){
  // Keep a discreet route to withdraw any previous authorization; never offer a new catalogue.
  return info.alias?<Link href={RUTA_MI_CATALOGO} prefetch={false} className="mt-5 inline-flex min-h-11 items-center text-sm text-[#655B56] underline">Gestionar autorización anterior</Link>:null
 }
 return <section className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5"><div><h2 className="font-serif text-2xl">Mi catálogo personal</h2><p className="mt-2 text-sm text-[#655B56]">Solicitá afiliación en Whop. Después de la aprobación, cargá tus enlaces en tu catálogo personal.</p></div><div className="flex flex-wrap items-center gap-3"><a href="https://whop.com/mujerblack/affiliates" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white">Afiliarme a Flor en Whop</a><Link href={RUTA_MI_CATALOGO} prefetch={false} className="inline-flex min-h-11 items-center rounded-full border border-[#E7DDD5] px-5 py-3 text-sm font-medium text-[#294A38]">{info.alias?'Ver mi catálogo':'Reservar mi alias'}</Link></div></section>
}
