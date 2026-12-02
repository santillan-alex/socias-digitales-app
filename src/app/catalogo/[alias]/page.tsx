import { notFound } from 'next/navigation'
import Image from 'next/image'
import { leerMuestraPersonalPublica } from '@/lib/catalogo-personal-server'
import { leerEspejoWhopPublico } from '@/lib/whop-public-catalog-server'
import { leerMuestraConEspejo } from '@/lib/catalogo-personal-espejo'
import {leerEnlacesNativosPublicos} from '@/lib/whop-personal-native-links-server'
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
 const enlacesPersonales=await leerEnlacesNativosPublicos(alias),hayEnlaces=espejo.productos.some(p=>Boolean(enlacesPersonales[p.id]))
 return <main className="min-h-screen min-w-0 bg-[#F4EFEA] pb-12 text-[#211C19]"><header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-b border-[#E7DDD5] px-5 py-5 sm:px-8"><Image src="/academy-horizontal-color.png" alt="Socias Digitales Academy" width={3922} height={1366} className="h-11 w-auto max-w-[160px] object-contain" priority/><p className="text-xs font-medium uppercase tracking-wider text-[#294A38]">Catálogo personal</p></header>
 <div className="mx-auto max-w-6xl px-5 sm:px-8"><section className="grid min-w-0 gap-6 border-b border-[#E7DDD5] py-8 lg:grid-cols-2 lg:items-center lg:gap-12"><div><p className="text-xs font-medium uppercase tracking-wider text-[#294A38]">Selección de {catalogo.alias}</p><h1 className="mt-3 font-serif text-[clamp(2.5rem,6vw,4.2rem)] font-semibold leading-[1.06] tracking-tight">Detalles que <span className="italic text-[#294A38]">hacen la diferencia.</span></h1><p className="mt-4 text-base leading-7 text-[#746A64]">{hayEnlaces?'Muestra los productos publicados por Flor. Los enlaces aportados por la titular abren Whop; Socias no verifica comisiones.':'Muestra los productos publicados por Flor. No permite compras ni registra comisiones.'}</p></div><figure><Image src="/art/reto-diciembre-editorial.webp" alt="Composición editorial ilustrativa" width={1200} height={800} className="aspect-[3/2] w-full rounded-[20px] object-cover" priority/><figcaption className="mt-2 text-xs text-[#746A64]">Imagen de ambientación ilustrativa.</figcaption></figure></section>
 {!catalogo.productos.length&&espejo.estado==='lista'&&!espejo.productos.length&&<p role="status" className="mt-7 text-sm text-[#655B56]">Flor todavía no publicó productos. Volvé pronto.</p>}<section aria-label="Productos" className="mt-7 grid min-w-0 grid-cols-1 gap-4 min-[360px]:grid-cols-2 lg:grid-cols-3">{catalogo.productos.map(p=><article key={p.id} className="flex min-w-0 flex-col border-b border-[#E7DDD5] pb-5"><ImagenProductoReto producto={p} admin={false} className="!rounded-[20px] !border-0 !p-0 overflow-hidden"/><p className="mt-3 text-xs text-[#294A38]">{RETO_NOMBRES_CATEGORIA[p.categoria]}</p><h2 className="mt-2 break-words text-lg font-semibold">{p.nombre}</h2>{p.marca&&<p className="mt-1 text-xs text-[#746A64]">{p.marca}</p>}<p className="mt-2 break-words whitespace-pre-wrap text-sm leading-6 text-[#746A64]">{p.descripcion}</p>{p.opciones&&<p className="mt-2 whitespace-pre-wrap break-words text-sm">{p.opciones}</p>}</article>)}</section>
 {espejo.estado==='error'&&<p role="status" className="mt-7 text-sm text-[#655B56]">No pudimos consultar el catálogo común. Volvé pronto.</p>}
 {espejo.productos.length>0&&<section aria-label="Productos de MujerBlack" className="mt-7 grid min-w-0 grid-cols-1 gap-4 min-[360px]:grid-cols-2 lg:grid-cols-3">{hayEnlaces?<ManualNativeMirrorCards productos={espejo.productos} enlaces={enlacesPersonales}/>:<WhopMirrorCards productos={espejo.productos}/>}</section>}
 <footer className="mt-10 border-t border-[#E7DDD5] pt-5 text-xs text-[#746A64]">Socias Digitales Academy · {hayEnlaces?'Compras en Whop. Enlaces de afiliación aportados por la titular; atribución no verificada.':'Catálogo informativo, sin compra en línea.'}</footer></div></main>
}
