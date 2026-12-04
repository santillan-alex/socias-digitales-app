import Image from 'next/image'
import Link from 'next/link'
import {redirect,unstable_rethrow} from 'next/navigation'
import {estadoRetoDiciembre} from '@/lib/reto-diciembre-server'
import {leerOfertaSocias} from '@/lib/socias-offer-store'
import SociasUpgradePanel from '@/components/SociasUpgradePanel'

export const dynamic='force-dynamic'
export const metadata={title:'Tu próximo paso · Socias Digitales',robots:{index:false,follow:false}}

export default async function PropuestaSociasReto(){
 const entrada=await estadoRetoDiciembre()
 if(entrada.estado==='sin_sesion')redirect('/login?next=%2Fsocias%2Freto-diciembre')
 if(entrada.estado!=='aprobada')redirect('/reto-diciembre')
 let oferta:Awaited<ReturnType<typeof leerOfertaSocias>>|null=null
 try{oferta=await leerOfertaSocias()}catch(e){unstable_rethrow(e)}
 return <main data-platform-role="member" className="min-h-screen bg-[#F4EFEA] text-[#211C19]">
  <div className="mx-auto max-w-6xl px-5 py-7 sm:px-8 sm:py-10">
   <Link href="/reto-diciembre" className="mb-6 inline-flex min-h-11 items-center rounded-full border border-[#E7DDD5] bg-[#FFFDFA] px-5 text-sm font-semibold text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-4">← Volver a mi Reto</Link>
   <header className="grid overflow-hidden rounded-[28px] border border-[#E7DDD5] bg-[#FFFDFA] md:grid-cols-2">
    <div className="min-w-0 px-6 py-9 sm:p-10 lg:p-12">
     <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#294A38]">Socias Digitales Academy</p>
     <h1 className="mt-5 font-serif text-4xl leading-[1.06] tracking-[-.04em] sm:text-5xl lg:text-6xl">Tu reto puede ser <em>el comienzo.</em></h1>
     <p className="mt-5 text-base leading-7 text-[#655B56]">Seguí construyendo tu negocio con Flor, nuevas herramientas y una comunidad de mujeres que también se animaron a empezar.</p>
     <a href="#programa-socias" className="mt-7 inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-6 py-3 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-4">Conocer el programa →</a>
    </div>
    <div className="relative min-h-72 md:min-h-full"><Image src="/reto-diciembre/flor-encuentro.webp" alt="Flor compartiendo una charla con la comunidad" width={1000} height={1500} priority sizes="(max-width: 768px) 100vw, 50vw" className="h-80 w-full object-cover object-[50%_35%] md:absolute md:h-full"/></div>
   </header>
   <section aria-labelledby="acompanada-socias" className="py-10 sm:py-14">
    <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#294A38]">Aprendé. Aplicá. Compartí.</p>
    <h2 id="acompanada-socias" className="mt-3 max-w-2xl font-serif text-3xl leading-tight tracking-tight sm:text-4xl">Un lugar para tus ideas.<br/>Una comunidad para hacerlas crecer.</h2>
    <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5">
     <Image src="/reto-diciembre/comunidad-encuentro.webp" alt="Un encuentro presencial de Socias Digitales" width={1000} height={1500} sizes="(max-width: 768px) 45vw, 550px" className="h-56 w-full rounded-[22px] object-cover sm:h-80"/>
     <Image src="/reto-diciembre/comunidad-socias.webp" alt="Socias conversando durante un encuentro de la comunidad" width={1000} height={1500} sizes="(max-width: 768px) 45vw, 550px" className="h-56 w-full rounded-[22px] object-cover sm:h-80"/>
    </div>
   </section>
   <div id="programa-socias" className="scroll-mt-8">
    {!oferta&&<p role="status" className="mb-5 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-4 text-sm">No pudimos cargar las opciones de inscripción. <Link href="/socias/reto-diciembre" className="inline-flex min-h-11 items-center font-semibold text-[#294A38] underline">Volver a intentar</Link></p>}
    <SociasUpgradePanel formato="completo" ofertaSocias={oferta?.oferta}/>
   </div>
  </div>
 </main>
}
