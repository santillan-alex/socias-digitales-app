import Link from 'next/link'
import RetoVideo from './RetoVideo'
import MiCatalogoPersonalLink from '@/components/MiCatalogoPersonalLink'
import { RankingGeneralAlumna } from '@/components/RankingGeneral'
export type ClaseRetoPublica={id:string;titulo:string;descripcion:string;orden:number;activo:boolean}
export default function RetoClassroom({clases,error,mostrarUpgrade,exclusivo=false,calendario}:{clases:ClaseRetoPublica[]|null;error:boolean;mostrarUpgrade:boolean;exclusivo?:boolean;calendario?:React.ReactNode}){
 return <main data-platform-role="member" className="min-h-dvh bg-[#F4EFEA] px-5 pb-28 pt-7 text-[#211C19] sm:px-8">
 <div className="mx-auto max-w-4xl"><div className="flex flex-wrap items-center justify-between gap-3"><Link href={exclusivo?"/perfil":"/inicio"} className="inline-flex min-h-11 items-center text-sm text-[#294A38]">← {exclusivo?"Mi perfil":"Mi inicio"}</Link><Link href="/catalogo" className="inline-flex min-h-11 items-center text-sm font-medium text-[#294A38] underline underline-offset-4">Catálogo de diciembre</Link></div>
 <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-[#294A38]">Socias Reto Diciembre</p>
 <h1 className="mt-2 font-serif text-4xl tracking-tight sm:text-5xl">¡Bienvenida al Reto Diciembre!</h1>
 <p className="mt-3 max-w-xl text-sm leading-6 text-[#655B56]">Este es tu espacio para aprender, crecer y avanzar junto a la comunidad. Acá vas a encontrar las clases que Flor publique para esta edición.</p>
 <MiCatalogoPersonalLink/>
 <RankingGeneralAlumna/>
 <section aria-labelledby="clases-reto" className="mt-7"><h2 id="clases-reto" className="font-serif text-3xl">Clases del Reto</h2>
 {error?<p role="alert" className="mt-7 rounded-2xl bg-white p-5 text-sm">No pudimos cargar las clases. <Link href="/reto-diciembre" className="font-medium underline">Reintentar</Link></p>:
 !clases?.length?<p className="mt-7 rounded-2xl bg-white p-6 text-sm">Todavía no hay clases publicadas para esta edición.</p>:
 <div className="mt-7 grid gap-4 sm:grid-cols-2">{clases.map((clase,index)=><article className="min-w-0 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5" key={clase.id}>
 <p className="text-xs font-semibold text-[#294A38]">Clase {index+1}</p><h3 className="mt-2 break-words font-serif text-2xl">{clase.titulo}</h3>{clase.descripcion&&<p className="mt-2 break-words whitespace-pre-wrap text-sm leading-6 text-[#655B56]">{clase.descripcion}</p>}<RetoVideo id={clase.id}/></article>)}</div>}
 </section>
 {calendario}
 {mostrarUpgrade&&<section aria-label="Academy" className="mt-8 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-7"><p className="text-xs font-semibold uppercase tracking-wider text-[#746A64]">Socias Digitales Academy</p><h2 className="mt-2 font-serif text-2xl">Seguí creciendo con Socias.</h2><p className="mt-2 text-sm leading-6 text-[#655B56]">Sumá la formación completa y el acompañamiento de Socias Digitales cuando quieras.</p><Link href="/socias" className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-[#294A38] underline underline-offset-4">Conocer Socias →</Link></section>}
 </div></main>
}
