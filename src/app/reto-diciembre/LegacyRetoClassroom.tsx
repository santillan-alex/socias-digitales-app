import Link from 'next/link'
import Image from 'next/image'
import RetoVideo from './RetoVideo'
import MiCatalogoPersonalLink from '@/components/MiCatalogoPersonalLink'
import { RankingGeneralAlumna } from '@/components/RankingGeneral'
export type ClaseRetoPublica={id:string;titulo:string;descripcion:string;orden:number;activo:boolean}
function IconoReto({tipo}:{tipo:'play'|'bolso'|'meta'|'flecha'}) {
 return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{tipo==='play'?<><rect x="3" y="4" width="18" height="16" rx="4"/><path d="m10 8 6 4-6 4z"/></>:tipo==='bolso'?<><path d="M4 8h16l1 13H3L4 8z"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/></>:tipo==='meta'?<><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>:<path d="M5 12h14m-6-6 6 6-6 6"/>}</svg>
}
export default function RetoClassroom({clases,error,mostrarUpgrade,exclusivo=false,calendario}:{clases:ClaseRetoPublica[]|null;error:boolean;mostrarUpgrade:boolean;exclusivo?:boolean;calendario?:React.ReactNode}){
 return <main data-platform-role="member" className="min-h-dvh bg-[#F4EFEA] bg-[radial-gradient(ellipse_at_top_right,_#F4CAD8_0%,_transparent_42%)] px-5 pb-28 pt-7 text-[#211C19] sm:px-8">
 <div className="mx-auto max-w-5xl"><div className="flex flex-wrap items-center justify-between gap-3"><Link href={exclusivo?"/perfil":"/inicio"} className="inline-flex min-h-11 items-center text-sm text-[#294A38]">← {exclusivo?"Mi perfil":"Mi inicio"}</Link><Link href="/afiliadas/catalogo-personal" className="inline-flex min-h-11 items-center text-sm font-medium text-[#294A38] underline underline-offset-4">Mi catálogo</Link></div>
 <header className="relative mt-5 isolate overflow-hidden rounded-[28px] bg-[#294A38] text-white">
 <div className="relative z-10 grid min-w-0 sm:grid-cols-[1.1fr_.9fr]">
 <div className="min-w-0 p-6 sm:p-9 lg:p-12"><p className="inline-flex rounded-full border border-white/25 px-3 py-1.5 text-xs font-medium uppercase tracking-[.12em] text-[#F4CAD8]">Edición diciembre · Reto</p>
 <h1 className="mt-6 max-w-2xl font-serif text-[clamp(2.6rem,7vw,4.2rem)] leading-[.98] tracking-tight">Tu próximo <span className="italic text-[#F4CAD8]">gran paso.</span></h1><p className="mt-4 max-w-xs text-sm leading-6 text-[#FFFDFA]/85">¡Bienvenida al Reto Diciembre!</p>
 <Link href="#clases-reto" className="mt-7 inline-flex min-h-11 items-center gap-3 rounded-full bg-[#FFFDFA] px-5 py-3 text-sm font-medium text-[#294A38]">Ver mis clases <IconoReto tipo="flecha"/></Link></div>
 <figure className="relative m-3 min-h-44 overflow-hidden rounded-[20px] sm:ml-0 sm:min-h-64"><Image src="/art/reto-diciembre-editorial.webp" alt="Ambientación ilustrativa de la colección de diciembre" width={1200} height={800} priority className="absolute inset-0 h-full w-full object-cover"/><figcaption className="absolute bottom-2 right-2 rounded-full bg-[#FFFDFA]/90 px-2 py-1 text-[10px] text-[#655B56]">Imagen ilustrativa</figcaption></figure>
 </div></header>
 <section aria-labelledby="primeros-pasos" className="mt-8">
 <h2 id="primeros-pasos" className="font-serif text-3xl">Empezá por acá</h2>
 <ol className="mt-4 grid gap-3 sm:grid-cols-2">
 <li className="min-w-0"><Link href="#clases-reto" className="group flex h-full min-h-36 flex-col justify-between gap-5 rounded-[23px] bg-[#F4CAD8] p-5 text-[#211C19]"><div className="flex items-start justify-between gap-4"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#FFFDFA] text-[#7C1D2A]"><IconoReto tipo="play"/></span><span className="text-xs font-medium text-[#655B56]">01</span></div><div className="flex items-end justify-between gap-2"><div><h3 className="font-serif text-2xl">Bienvenida y clases</h3><p className="mt-1 text-xs text-[#655B56]">Ir al aula</p></div><IconoReto tipo="flecha"/></div></Link></li>
 <li className="min-w-0"><Link href="/afiliadas/catalogo-personal" className="group flex h-full min-h-36 flex-col justify-between gap-5 rounded-[23px] bg-[#E8DBC4] p-5 text-[#211C19]"><div className="flex items-start justify-between gap-4"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#FFFDFA] text-[#294A38]"><IconoReto tipo="bolso"/></span><span className="text-xs font-medium text-[#655B56]">02</span></div><div className="flex items-end justify-between gap-2"><div><h3 className="font-serif text-2xl">Tu catálogo personal</h3><p className="mt-1 text-xs text-[#655B56]">Vinculá tu cuenta para vender</p></div><IconoReto tipo="flecha"/></div></Link></li>
 </ol>
 </section>
 <MiCatalogoPersonalLink/>
 <section aria-labelledby="metas-reto" className="mt-8 rounded-[26px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-7">
 <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#F4EFEA] text-[#294A38]"><IconoReto tipo="meta"/></span><h2 id="metas-reto" className="font-serif text-3xl">Tus metas del Reto</h2></div>
 <p className="mt-3 text-xs leading-5 text-[#655B56]">Puntos de esta edición aún no disponibles. El ranking general de abajo es independiente.</p>
 <div className="mt-5 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">{[{puntos:300,premio:'Kit de cocina'},{puntos:1000,premio:'Zapatillas GirlBlack'},{puntos:1500,premio:'$50.000 ARS'}].map((meta,i)=><div key={meta.puntos} className="min-w-0 rounded-2xl bg-[#F4EFEA] p-4"><p className="text-xs text-[#655B56]">Meta {i+1}</p><p className="mt-2 font-impact text-3xl font-bold tabular-nums text-[#294A38]">{meta.puntos.toLocaleString('es-AR')} <span className="text-base">pts</span></p><p className="mt-1 text-sm font-semibold text-[#294A38]">{meta.premio}</p><div aria-hidden="true" className="mt-4 h-2 rounded-full border border-[#D6CBC0] bg-[repeating-linear-gradient(135deg,_#E7DDD5_0px,_#E7DDD5_3px,_#FFFDFA_3px,_#FFFDFA_7px)]"/><p className="mt-2 text-[11px] text-[#655B56]">Avance no disponible</p></div>)}</div>
 </section>
 <RankingGeneralAlumna/>
 <section aria-labelledby="clases-reto" className="mt-8 scroll-mt-6"><h2 id="clases-reto" className="font-serif text-3xl">Clases del Reto</h2>
 {error?<p role="alert" className="mt-7 rounded-2xl bg-white p-5 text-sm">No pudimos cargar las clases. <Link href="/reto-diciembre" className="font-medium underline">Reintentar</Link></p>:
 !clases?.length?<p className="mt-7 rounded-2xl bg-white p-6 text-sm">Todavía no hay clases publicadas para esta edición.</p>:
 <div className="mt-7 grid gap-4 sm:grid-cols-2">{clases.map((clase,index)=><article className="min-w-0 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5" key={clase.id}>
 <div aria-hidden="true" className="mb-4 grid aspect-[16/6] min-h-20 place-items-center rounded-xl bg-[#E8DBC4] text-[#294A38]"><span className="grid h-12 w-12 place-items-center rounded-full bg-[#FFFDFA]"><IconoReto tipo="play"/></span></div><p className="text-xs font-medium text-[#294A38]">Clase {index+1} · Publicada</p><h3 className="mt-2 break-words font-serif text-2xl">{clase.titulo}</h3>{clase.descripcion&&<p className="mt-2 break-words whitespace-pre-wrap text-sm leading-6 text-[#655B56]">{clase.descripcion}</p>}<RetoVideo id={clase.id}/></article>)}</div>}
 </section>
 {calendario}
 {mostrarUpgrade&&<section aria-label="Academy" className="mt-8 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-7"><p className="text-xs font-semibold uppercase tracking-wider text-[#746A64]">Socias Digitales Academy</p><h2 className="mt-2 font-serif text-2xl">Seguí creciendo con Socias.</h2><p className="mt-2 text-sm leading-6 text-[#655B56]">Sumá la formación completa y el acompañamiento de Socias Digitales cuando quieras.</p><Link href="/socias" className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-[#294A38] underline underline-offset-4">Conocer Socias →</Link></section>}
 </div></main>
}
