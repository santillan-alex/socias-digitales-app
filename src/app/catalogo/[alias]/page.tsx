import { notFound } from 'next/navigation'
import Image from 'next/image'
import { leerMuestraPersonalPublica } from '@/lib/catalogo-personal-server'
import { leerEspejoWhopPublico } from '@/lib/whop-public-catalog-server'
import { leerMuestraConEspejo } from '@/lib/catalogo-personal-espejo'
import {leerEnlacesNativosPublicos} from '@/lib/whop-personal-native-links-server'
import {checkoutPublicProducts} from '@/lib/whop-single-checkout-server'
import ManualNativeMirrorCards from '@/components/reto-catalogo/ManualNativeMirrorCards'
import WhopMirrorCards from '@/components/reto-catalogo/WhopMirrorCards'
import { ImagenProductoReto } from '@/components/reto-catalogo/RetoCatalogoCompartido'
import { RETO_NOMBRES_CATEGORIA } from '@/lib/reto-catalogo'
export const metadata={title:'Catálogo personal · Socias Digitales',robots:{index:false,follow:false},referrer:'no-referrer'}
export const dynamic='force-dynamic'
export default async function CatalogoPersonalPage({params}:{params:Promise<{alias:string}>}){
 const {alias}=await params,resultado=await leerMuestraConEspejo(alias,leerMuestraPersonalPublica,leerEspejoWhopPublico)
 if(!resultado)notFound()
 const {catalogo,espejo}=resultado
 const [enlacesPersonales,checkoutIds]=await Promise.all([leerEnlacesNativosPublicos(alias),checkoutPublicProducts(alias,espejo.productos.map(p=>p.id))]),hayCheckout=checkoutIds.length>0,hayEnlaces=!hayCheckout&&espejo.productos.some(p=>Boolean(enlacesPersonales[p.id]))
 const totalProductos=catalogo.productos.length+espejo.productos.length
 return <main className="min-h-screen min-w-0 bg-[#FFFDFA] pb-12 text-[#211C19]">
  <header className="mx-auto flex min-w-0 max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-8 sm:py-5">
   <Image src="/academy-horizontal-color.png" alt="Socias Digitales Academy" width={3922} height={1366} className="h-10 w-auto max-w-[49%] object-contain sm:h-12" priority/>
   <p className="min-w-0 text-right text-xs font-medium uppercase tracking-[.12em] text-[#294A38]">Catálogo personal</p>
  </header>
  <div className="mx-auto w-full min-w-0 max-w-6xl px-4 sm:px-8">
   <section aria-labelledby="personal-titulo" className="grid min-w-0 overflow-hidden rounded-[24px] border border-[#E7DDD5] bg-[#F4CAD8] sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
    <div className="min-w-0 px-5 py-6 sm:px-8 sm:py-9 lg:px-12 lg:py-12">
     <p className="break-words text-xs font-semibold uppercase tracking-[.14em] text-[#294A38]">Selección de {catalogo.alias}</p>
     <h1 id="personal-titulo" className="mt-3 max-w-lg font-serif text-[clamp(2rem,5vw,3.85rem)] font-medium leading-[1.08] tracking-[-.035em]">Detalles que <span className="italic text-[#294A38]">hacen la diferencia.</span></h1>
     <p className="mt-3 max-w-sm text-base leading-6 text-[#294A38]">Descubrí la selección de productos de Flor.</p>
     {totalProductos>0&&<a href="#productos-personales" className="mt-5 inline-flex min-h-11 items-center justify-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#294A38]">Ver productos</a>}
    </div>
    <figure className="relative min-h-32 min-w-0 border-t border-[#EC9BB6] sm:border-l sm:border-t-0">
     <Image src="/art/reto-diciembre-editorial.webp" alt="" width={1200} height={800} className="absolute inset-0 h-full w-full object-cover object-[50%_55%]" priority/>
     <figcaption className="absolute bottom-2 right-2 rounded-md bg-[#FFFDFA] px-2 py-1 text-xs text-[#655B56]">Imagen de ambientación ilustrativa.</figcaption>
    </figure>
   </section>
   <section aria-labelledby="productos-personales" className="mt-8 border-t border-[#E7DDD5] pt-6 sm:mt-10">
    <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-2">
     <div className="min-w-0"><p className="text-xs font-medium uppercase tracking-[.14em] text-[#294A38]">La colección</p><h2 id="productos-personales" className="mt-1 scroll-mt-4 font-serif text-3xl font-medium tracking-tight sm:text-4xl">Productos.</h2></div>
     {espejo.estado==='lista'&&totalProductos>0&&<p className="text-sm text-[#655B56]">{totalProductos} {totalProductos===1?'producto':'productos'}</p>}
    </div>
    {totalProductos===0&&espejo.estado==='lista'&&<p role="status" className="mt-4 rounded-[20px] border border-[#E7DDD5] bg-[#FAF7F3] p-5 text-sm text-[#655B56]">Flor todavía no publicó productos. Volvé pronto.</p>}
    {espejo.estado==='error'&&<p role="status" className="mt-4 rounded-[20px] border border-[#E7DDD5] bg-[#FAF7F3] p-5 text-sm text-[#655B56]">No pudimos consultar el catálogo común. Volvé pronto.</p>}
    {totalProductos>0&&<div className="mt-6 grid min-w-0 grid-cols-1 gap-x-4 gap-y-7 min-[360px]:grid-cols-2 sm:gap-x-6 sm:gap-y-9 lg:grid-cols-3">
     {catalogo.productos.map(p=><article key={p.id} className="flex h-full min-w-0 flex-col border-b border-[#E7DDD5] pb-4">
      <ImagenProductoReto producto={p} admin={false} className="!rounded-[20px] !border-0 !bg-[#F5F1ED] !p-0 overflow-hidden"/>
      <p className="mt-3 text-xs font-medium text-[#294A38]">{RETO_NOMBRES_CATEGORIA[p.categoria]}</p>
      <h3 className="mt-2 break-words text-base font-medium uppercase leading-tight sm:text-lg">{p.nombre}</h3>
      {p.marca&&<p className="mt-1 break-words text-xs text-[#746A64]">{p.marca}</p>}
      {p.descripcion&&<p className="mt-2 whitespace-pre-wrap break-words text-sm leading-5 text-[#746A64]">{p.descripcion}</p>}
      {p.opciones&&<p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#655B56]">{p.opciones}</p>}
     </article>)}
     {hayCheckout?<WhopMirrorCards productos={espejo.productos} checkoutAlias={alias} checkoutProductIds={checkoutIds}/>:hayEnlaces?<ManualNativeMirrorCards productos={espejo.productos} enlaces={enlacesPersonales}/>:<WhopMirrorCards productos={espejo.productos}/>}
    </div>}
   </section>
   <footer className="mt-10 flex flex-col gap-2 border-t border-[#E7DDD5] pt-5 text-xs leading-5 text-[#655B56]">
    <p>{hayCheckout?'Comprá en Whop. Comprobamos disponibilidad y enlace antes de continuar; el pago y stock final se gestionan en Whop. La titular puede recibir una comisión.':hayEnlaces?'Precio final y stock en Whop. Enlaces aportados por la titular; atribución no verificada.':'Catálogo informativo, sin compra en línea.'}</p>
   </footer>
  </div>
 </main>
}
