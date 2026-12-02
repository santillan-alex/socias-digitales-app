import {notFound} from 'next/navigation'
import {leerCodigosWhopAdmin} from '@/lib/whop-single-affiliate-server'
import SingleCodeReview from './SingleCodeReview'
export const dynamic='force-dynamic'
export const metadata={title:'Conexiones Whop · Flor',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function Page(){const r=await leerCodigosWhopAdmin();if(r.status===403)notFound();return <main className="mx-auto max-w-4xl px-5 py-8"><h1 className="font-serif text-4xl">Conexiones Whop · Prueba</h1><p className="mt-3 text-sm">Revisá una conexión por cuenta. Whop confirmará la afiliación exacta. No se generan enlaces automáticos ni se acreditan comisiones.</p>{r.status===200?<SingleCodeReview initial={r.rows}/>:<p role="alert">No pudimos cargar las conexiones.</p>}</main>}
