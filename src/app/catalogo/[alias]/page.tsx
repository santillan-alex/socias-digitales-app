import { notFound } from 'next/navigation'
import Image from 'next/image'
import RetoDiciembreCover from '@/components/RetoDiciembreCover'
import '../catalogo-general.css'
import { leerMuestraPersonalPublica } from '@/lib/catalogo-personal-server'
import { leerEspejoWhopPublico } from '@/lib/whop-public-catalog-server'
import { leerMuestraConEspejo } from '@/lib/catalogo-personal-espejo'
import {leerEnlacesNativosPublicos} from '@/lib/whop-personal-native-links-server'
import {checkoutPublicProducts} from '@/lib/whop-single-checkout-server'
import ManualNativeMirrorCards from '@/components/reto-catalogo/ManualNativeMirrorCards'
import WhopMirrorCards from '@/components/reto-catalogo/WhopMirrorCards'
import { ImagenProductoReto } from '@/components/reto-catalogo/RetoCatalogoCompartido'
import { RETO_NOMBRES_CATEGORIA } from '@/lib/reto-catalogo'
export const metadata={title:'Catálogo personal · Socias Digitales',robots:{index:false,follow:false},referrer:'no-referrer',openGraph:{images:[{url:'/art/reto-diciembre-portada-desktop.webp',width:1600,height:750,alt:'Team Socias × The Revolution Argentina · Reto Diciembre'}]}}
export const dynamic='force-dynamic'
export default async function CatalogoPersonalPage({params}:{params:Promise<{alias:string}>}){
 const {alias}=await params,resultado=await leerMuestraConEspejo(alias,leerMuestraPersonalPublica,leerEspejoWhopPublico)
 if(!resultado)notFound()
 const {catalogo,espejo}=resultado
 const [enlacesPersonales,checkoutIds]=await Promise.all([leerEnlacesNativosPublicos(alias),checkoutPublicProducts(alias,espejo.productos.map(p=>p.id))]),hayCheckout=checkoutIds.length>0,hayEnlaces=!hayCheckout&&espejo.productos.some(p=>Boolean(enlacesPersonales[p.id]))
 const totalProductos=catalogo.productos.length+espejo.productos.length
 return <main data-catalogo-general="true" className="sd-catalog" data-catalogo-personal="true">
  <div className="sd-holiday-ribbon"><span aria-hidden="true">✦</span><p>Edición especial de Navidad</p><span aria-hidden="true">✦</span></div>
  <header className="sd-catalog-header sd-catalog-width">
   <div className="sd-catalog-logo"><Image src="/academy-horizontal-color.png" alt="Socias Digitales Academy" width={3922} height={1366} sizes="160px" priority/></div>
   <p className="sd-catalog-edition">La guía de regalos <span>Diciembre · 2026</span></p>
   <p className="sd-catalog-personal-name">Catálogo personal</p>
  </header>
  <div className="sd-catalog-width">
   <section aria-labelledby="personal-titulo" className="sd-catalog-campaign">
    <RetoDiciembreCover priority />
    <div className="sd-catalog-cover-caption"><span>Team Socias × The Revolution Argentina</span><span>Reto diciembre · 01</span></div>
    <div className="sd-catalog-intro">
     <div>
      <p className="sd-holiday-eyebrow">Selección de {catalogo.alias}</p>
      <h1 id="personal-titulo">Detalles que hacen la <em>diferencia.</em></h1>
     </div>
     <div className="sd-catalog-intro-action">
      <p>Descubrí la selección de productos de Flor.</p>
      {totalProductos>0&&<a href="#productos-personales" className="sd-catalog-primary">Ver productos</a>}
     </div>
    </div>
   </section>
   <section aria-labelledby="productos-personales" className="sd-catalog-shop">
    <div className="sd-catalog-collection-heading">
     <div className="min-w-0"><p className="sd-catalog-kicker"><span aria-hidden="true">01 /</span> La selección</p><h2 id="productos-personales">La colección de diciembre.</h2></div>
     {espejo.estado==='lista'&&totalProductos>0&&<p className="sd-catalog-personal-count">{totalProductos} {totalProductos===1?'producto':'productos'}</p>}
    </div>
    {totalProductos===0&&espejo.estado==='lista'&&<p role="status" className="sd-catalog-message">Flor todavía no publicó productos. Volvé pronto.</p>}
    {espejo.estado==='error'&&<p role="status" className="sd-catalog-message">No pudimos consultar el catálogo común. Volvé pronto.</p>}
    {totalProductos>0&&<div className="sd-catalog-grid">
     {catalogo.productos.map(p=><article key={p.id} className="flex h-full min-w-0 flex-col border-b border-[#E7DDD5] pb-4">
      <ImagenProductoReto producto={p} admin={false} className="!rounded-[2px] !border-0 !bg-[#F5F1ED] !p-0 overflow-hidden"/>
      <p className="mt-3 text-xs font-medium text-[#294A38]">{RETO_NOMBRES_CATEGORIA[p.categoria]}</p>
      <h3 className="mt-2 break-words text-base font-medium uppercase leading-tight sm:text-lg">{p.nombre}</h3>
      {p.marca&&<p className="mt-1 break-words text-xs text-[#746A64]">{p.marca}</p>}
      {p.descripcion&&<p className="mt-2 whitespace-pre-wrap break-words text-sm leading-5 text-[#746A64]">{p.descripcion}</p>}
      {p.opciones&&<p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#655B56]">{p.opciones}</p>}
     </article>)}
     {hayCheckout?<WhopMirrorCards productos={espejo.productos} checkoutAlias={alias} checkoutProductIds={checkoutIds}/>:hayEnlaces?<ManualNativeMirrorCards productos={espejo.productos} enlaces={enlacesPersonales}/>:<WhopMirrorCards productos={espejo.productos}/>}
    </div>}
   </section>
   <footer className="sd-catalog-footer">
    <p className="sd-catalog-footer-edition"><span aria-hidden="true">✦</span> Edición especial · Diciembre 2026</p>
    <Image src="/academy-horizontal-color.png" alt="Socias Digitales Academy" width={3922} height={1366} sizes="140px"/>
    <p>{hayCheckout?'Comprá en Whop. Comprobamos disponibilidad y enlace antes de continuar; el pago y stock final se gestionan en Whop. La titular puede recibir una comisión.':hayEnlaces?'Precio final y stock en Whop. Enlaces aportados por la titular; atribución no verificada.':'Catálogo informativo, sin compra en línea.'}</p>
   </footer>
  </div>
 </main>
}
