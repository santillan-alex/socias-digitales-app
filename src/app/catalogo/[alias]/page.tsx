import { notFound } from 'next/navigation'
import Image from 'next/image'
import CatalogoNavidadHero from '@/components/reto-catalogo/CatalogoNavidadHero'
import CatalogoPersonalProductos from '@/components/reto-catalogo/CatalogoPersonalProductos'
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
export const metadata={title:'Catálogo personal · Socias Digitales',robots:{index:false,follow:false},referrer:'no-referrer',openGraph:{images:[{url:'/art/catalogo-navidad-escena-editorial-v2.webp',width:1400,height:1050,alt:'Ambientación editorial navideña con una selección de regalos'}]}}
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
   <a href={'/api/catalogo/volver-panel?desde='+encodeURIComponent('/catalogo/'+catalogo.alias)} className="sd-catalog-logo" aria-label="Socias Digitales · Mi espacio"><Image src="/academy-horizontal-color.png" alt="Socias Digitales Academy" width={3922} height={1366} sizes="160px" priority/></a>
   <p className="sd-catalog-edition">La guía de regalos <span>Diciembre · 2026</span></p>
   <p className="sd-catalog-personal-name">Catálogo personal</p>
  </header>
  <div className="sd-catalog-width">
   <CatalogoNavidadHero titleId="personal-titulo" eyebrow="Navidad · Edición diciembre" description="Regalos que hacen la diferencia. Maquillaje, carteras, perfumes y lencería para sorprender o regalarte en estas fiestas." actionLabel="Encontrá tu regalo" collectionHref={totalProductos>0?'#productos-personales':undefined} />
   <aside aria-label="Información de envío" className="sd-catalog-envio-aviso"><span aria-hidden="true" className="sd-catalog-envio-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 5h12v12H3zM15 9h3l3 4v4h-6M7 19v.1M18 19v.1"/><circle cx="7" cy="17" r="2"/><circle cx="18" cy="17" r="2"/></svg></span><div><strong>ENVÍO NO INCLUIDO</strong><p>El envío no está incluido en el precio. Whop puede mostrar “Envío gratis”, pero el costo de envío debe confirmarse antes de comprar.</p></div></aside>
   <section aria-labelledby="productos-personales" className="sd-catalog-shop">
    <div className="sd-catalog-collection-heading">
     <div className="min-w-0"><p className="sd-catalog-kicker"><span aria-hidden="true">01 /</span> La selección</p><h2 id="productos-personales">La colección de diciembre.</h2></div>
     <p>Elegí por categoría o buscá ese regalo<br className="sd-catalog-desktop-break" /> que tenés en mente.</p>
    </div>
    {totalProductos===0&&espejo.estado==='lista'&&<p role="status" className="sd-catalog-message">Flor todavía no publicó productos. Volvé pronto.</p>}
    {espejo.estado==='error'&&<p role="status" className="sd-catalog-message">No pudimos consultar el catálogo común. Volvé pronto.</p>}
    {totalProductos>0&&<CatalogoPersonalProductos manual={catalogo.productos} espejo={espejo}
     manualCards={catalogo.productos.map(p=>({id:p.id,tarjeta:<article className="flex h-full min-w-0 flex-col border-b border-[#E7DDD5] pb-4">
      <ImagenProductoReto producto={p} admin={false} className="!rounded-[2px] !border-0 !bg-[#F5F1ED] !p-0 overflow-hidden"/>
      <p className="mt-3 text-xs font-medium text-[#294A38]">{RETO_NOMBRES_CATEGORIA[p.categoria]}</p>
      <h3 className="mt-2 break-words text-base font-medium uppercase leading-tight sm:text-lg">{p.nombre}</h3>
      {p.marca&&<p className="mt-1 break-words text-xs text-[#746A64]">{p.marca}</p>}
      {p.descripcion&&<p className="mt-2 whitespace-pre-wrap break-words text-sm leading-5 text-[#746A64]">{p.descripcion}</p>}
      {p.opciones&&<p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#655B56]">{p.opciones}</p>}
      <div className="sd-catalog-envio-producto"><strong>ENVÍO NO INCLUIDO</strong><p>Confirmá el costo antes de comprar, aunque Whop muestre “Envío gratis”.</p></div>
     </article>}))}
     espejoCards={espejo.productos.map(p=>({id:p.id,tarjeta:hayCheckout?<WhopMirrorCards productos={[p]} checkoutAlias={alias} checkoutProductIds={checkoutIds.includes(p.id)?[p.id]:[]}/>:hayEnlaces?<ManualNativeMirrorCards productos={[p]} enlaces={enlacesPersonales}/>:<WhopMirrorCards productos={[p]}/>}))}/>}
   </section>
   <footer className="sd-catalog-footer">
    <p className="sd-catalog-footer-edition"><span aria-hidden="true">✦</span> Edición especial · Diciembre 2026</p>
    <Image src="/academy-horizontal-color.png" alt="Socias Digitales Academy" width={3922} height={1366} sizes="140px"/>
    <p>{hayCheckout?'El precio final y la disponibilidad se confirman al finalizar la compra. Confirmá el costo de envío antes de comprar. Este catálogo utiliza enlaces de afiliación.':hayEnlaces?'El precio final y la disponibilidad se confirman al finalizar la compra. Confirmá el costo de envío antes de comprar. Este catálogo contiene enlaces de afiliación aportados por la titular; atribución no verificada.':'Catálogo informativo, sin compra en línea.'}</p>
   </footer>
  </div>
 </main>
}
