import Link from 'next/link'
import RetoVideo from './RetoVideo'
import MiCatalogoPersonalLink from '@/components/MiCatalogoPersonalLink'
import { RankingGeneralAlumna } from '@/components/RankingGeneral'
export type ClaseRetoPublica={id:string;titulo:string;descripcion:string;orden:number;activo:boolean}
export default function RetoClassroom({clases,error,mostrarUpgrade,exclusivo=false,calendario}:{clases:ClaseRetoPublica[]|null;error:boolean;mostrarUpgrade:boolean;exclusivo?:boolean;calendario?:React.ReactNode}){
 return <main data-platform-role="member" className="min-h-dvh bg-[#F4EFEA] px-5 pb-28 pt-7 text-[#211C19] sm:px-8">
 <div className="mx-auto max-w-5xl"><div className="flex flex-wrap items-center justify-between gap-3"><Link href={exclusivo?"/perfil":"/inicio"} className="inline-flex min-h-11 items-center text-sm text-[#294A38]">← {exclusivo?"Mi perfil":"Mi inicio"}</Link><Link href="/catalogo" className="inline-flex min-h-11 items-center text-sm font-medium text-[#294A38] underline underline-offset-4">Catálogo de diciembre</Link></div>
 <header className="mt-5 border-b border-[#E7DDD5] pb-6 sm:pb-8">
 <p className="text-xs font-medium uppercase tracking-[.16em] text-[#294A38]">Socias · Reto Diciembre</p>
 <h1 className="mt-2 max-w-2xl font-serif text-4xl tracking-tight sm:text-5xl">¡Bienvenida al Reto Diciembre!</h1>
 <p className="mt-3 max-w-lg text-sm leading-6 text-[#655B56]">Este es tu espacio para aprender, crecer y avanzar junto a la comunidad.</p>
 </header>
 <div className="mt-5 grid min-w-0 items-start gap-4 sm:mt-6 lg:grid-cols-2 lg:items-stretch">
 <MiCatalogoPersonalLink panelDiciembre/>
 <RankingGeneralAlumna panelDiciembre/>
 </div>
 <section aria-labelledby="clases-diciembre" className="mt-8 sm:mt-10"><div className="flex items-end justify-between gap-3"><div><p className="text-xs font-medium text-[#746A64]">Tu formación</p><h2 id="clases-diciembre" className="mt-1 font-serif text-3xl tracking-tight">Clases de Diciembre</h2><p className="mt-2 text-sm text-[#655B56]">Contenido exclusivo de esta edición.</p></div></div>
 {error?<p role="alert" className="mt-4 rounded-2xl bg-white p-5 text-sm">No pudimos cargar las clases. <Link href="/reto-diciembre" className="font-medium underline">Reintentar</Link></p>:
 !clases?.length?<p className="mt-4 rounded-2xl bg-white p-6 text-sm">Todavía no hay clases publicadas para esta edición.</p>:
 <div className="mt-5 grid gap-4 sm:grid-cols-2">{clases.map((clase,index)=><article className="min-w-0 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5" key={clase.id}>
 <p className="text-xs font-semibold text-[#294A38]">Clase {index+1}</p><h2 className="mt-2 break-words font-serif text-xl">{clase.titulo}</h2>{clase.descripcion&&<p className="mt-2 break-words whitespace-pre-wrap text-sm leading-6 text-[#655B56]">{clase.descripcion}</p>}<RetoVideo id={clase.id}/></article>)}</div>}
 </section>
 {calendario}
 {mostrarUpgrade&&<section aria-label="Academy" className="mt-9 flex flex-wrap items-center justify-between gap-4 border-t border-[#E7DDD5] py-5"><div><p className="text-xs font-medium text-[#746A64]">Socias Digitales Academy</p><h2 className="mt-1 font-serif text-xl">Seguí creciendo con Socias.</h2><p className="mt-1 max-w-md text-sm leading-6 text-[#655B56]">La formación completa requiere el acceso Academy.</p></div><Link href="/socias" className="inline-flex min-h-11 items-center text-sm font-medium text-[#294A38] underline underline-offset-4">Conocer Socias →</Link></section>}
 </div></main>
}
