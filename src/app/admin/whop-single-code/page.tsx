import {notFound} from 'next/navigation'
import {leerCodigosWhopAdmin} from '@/lib/whop-single-affiliate-server'
import SingleCodeReview from './SingleCodeReview'
export const dynamic='force-dynamic'
export const metadata={title:'Solicitudes de afiliación · Flor',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function Page(){const r=await leerCodigosWhopAdmin();if(r.status===403)notFound();return <main className="mx-auto min-w-0 max-w-4xl px-5 py-8 text-[#211C19]"><p className="text-xs font-semibold uppercase tracking-[.16em] text-[#294A38]">Afiliadas y catálogo</p><h1 className="mt-2 font-serif text-3xl sm:text-4xl">Solicitudes de afiliación</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#655B56]">Aceptá las solicitudes que las alumnas enviaron desde el Reto. Solo necesitan tu confirmación una vez. Después pueden completar su vinculación y compartir el catálogo.</p>{r.status===200?<SingleCodeReview initial={r.rows} limited={r.limited}/>:<p role="alert" className="mt-6 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5 text-sm">No pudimos cargar las solicitudes. Actualizá para volver a intentarlo.</p>}</main>}
