import {notFound} from 'next/navigation'
import {leerPilotoWhopPublico} from '@/lib/whop-single-affiliate-server'
export const dynamic='force-dynamic'
export const metadata={title:'Referencias Whop · Prueba interna',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function Page({params}:{params:Promise<{alias:string}>}){
 const {alias}=await params,assets=await leerPilotoWhopPublico(alias);if(!assets)notFound()
 return <main className="min-h-screen bg-[#FFFDFA]"><section className="mx-auto max-w-3xl px-5 py-10"><p className="text-xs uppercase tracking-widest text-[#294A38]">Socias Digitales · Prueba interna</p><h1 className="mt-3 font-serif text-4xl">Enlaces de prueba Whop</h1><p className="mt-4 max-w-lg text-sm leading-6">Estas dos referencias fueron observadas en la cuenta Whop y compartidas con autorización de su titular. La afiliación por API y la acreditación de comisiones no están confirmadas. Esta página no es un catálogo de venta al público. Solo una tercera persona independiente, con autorización previa de Alex, podrá realizar una compra de prueba controlada. La titular no debe comprar mediante su propio enlace.</p><div className="mt-6 grid gap-3 sm:grid-cols-2">{assets.map(a=><a key={a.id} href={a.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center justify-center rounded-full border border-[#294A38] px-5 py-3 text-sm text-[#294A38]">{a.label} · Abrir en Whop</a>)}</div></section></main>
}
