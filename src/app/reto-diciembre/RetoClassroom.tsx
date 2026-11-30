import Link from 'next/link'
import RetoVideo from './RetoVideo'
export type ClaseRetoPublica={id:string;titulo:string;descripcion:string;orden:number;activo:boolean}
export default function RetoClassroom({clases,error,mostrarUpgrade}:{clases:ClaseRetoPublica[]|null;error:boolean;mostrarUpgrade:boolean}){
 return <main data-platform-role="member" className="min-h-dvh bg-[#F4EFEA] px-5 pb-28 pt-7 text-[#211C19] sm:px-8">
 <div className="mx-auto max-w-4xl"><Link href="/inicio" className="inline-flex min-h-11 items-center text-sm text-[#294A38]">← Mi Inicio</Link>
 <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-[#294A38]">Desafío Socias</p>
 <h1 className="mt-2 font-serif text-4xl tracking-tight sm:text-5xl">Reto Diciembre.</h1>
 <p className="mt-3 max-w-xl text-sm leading-6 text-[#655B56]">Tu espacio de clases exclusivas de esta edición. Flor va a publicar las clases acá.</p>
 {error?<p role="alert" className="mt-7 rounded-2xl bg-white p-5 text-sm">No pudimos cargar las clases. <Link href="/reto-diciembre" className="font-medium underline">Reintentar</Link></p>:
 !clases?.length?<p className="mt-7 rounded-2xl bg-white p-6 text-sm">Todavía no hay clases publicadas para esta edición.</p>:
 <div className="mt-7 grid gap-4 sm:grid-cols-2">{clases.map((clase,index)=><article className="min-w-0 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5" key={clase.id}>
 <p className="text-xs font-semibold text-[#294A38]">Clase {index+1}</p><h2 className="mt-2 break-words font-serif text-2xl">{clase.titulo}</h2>{clase.descripcion&&<p className="mt-2 break-words whitespace-pre-wrap text-sm leading-6 text-[#655B56]">{clase.descripcion}</p>}<RetoVideo id={clase.id}/></article>)}</div>}
 {mostrarUpgrade&&<section className="mt-8 rounded-2xl bg-[#F4CAD8] p-5 sm:p-7"><h2 className="font-serif text-2xl">Seguí creciendo con Socias.</h2><p className="mt-2 text-sm leading-6">Conocé la formación y el acompañamiento de Socias Digitales.</p><Link href="/socias" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white">Conocer Socias</Link></section>}
 </div></main>
}
