import Link from 'next/link'
import {notFound} from 'next/navigation'
import {leerMiPilotoWhop} from '@/lib/whop-single-affiliate-server'
export const dynamic='force-dynamic'
export const metadata={title:'Prueba privada Whop',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function Page(){const assets=await leerMiPilotoWhop();if(!assets)notFound();return <main className="mx-auto max-w-3xl px-5 py-8"><Link href="/afiliadas/catalogo-personal" className="inline-flex min-h-11 items-center text-sm underline">← Volver a mi catálogo</Link><h1 className="mt-4 font-serif text-3xl">Prueba privada de enlaces</h1><p className="mt-3 text-sm">Estos dos enlaces originales se observaron en la cuenta Whop de prueba. Verlos no confirma la afiliación por API ni acredita comisiones o ventas. No realices una compra propia. La revisión de tu conexión sigue siendo independiente.</p><div className="mt-6 flex flex-wrap gap-3">{assets.map((a,i)=><a key={a.productId} href={a.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full border px-5 text-sm">Abrir referencia {i+1} en Whop</a>)}</div></main>}
