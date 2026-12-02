import {redirect} from 'next/navigation'
import Link from 'next/link'
import {leerAdminEncuestaReto} from '@/lib/reto-encuesta-server'
import EncuestaRetoAdmin from './EncuestaRetoAdmin'
export const dynamic='force-dynamic'
export const metadata={title:'Encuesta del Reto · Flor',robots:{index:false,follow:false}}
export default async function EncuestaRetoAdminPage(){
 const r=await leerAdminEncuestaReto()
 if(r.status===401)redirect('/login?next=%2Fadmin%2Freto-diciembre%2Fencuesta')
 if(r.status===403)redirect('/inicio')
 return <main className="mx-auto min-w-0 max-w-6xl px-5 py-8 text-[#211C19]"><Link href="/admin/reto-diciembre" className="inline-flex min-h-11 items-center text-sm text-[#294A38]">← Reto Diciembre</Link><p className="mt-5 text-xs font-semibold uppercase tracking-[.16em] text-[#701F32]">The Revolution Argentina</p><h1 className="mt-2 font-serif text-4xl">Encuesta del Reto.</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#655B56]">Respuestas de esta edición. Los cambios se preparan en una nueva versión; cada alumna termina el formulario que comenzó.</p>{r.status===200?<EncuestaRetoAdmin inicialVersiones={r.versiones} inicialFilas={r.filas}/>:<p role="alert" className="mt-6 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5 text-sm">La encuesta del Reto no está disponible. No se muestran cifras parciales.</p>}</main>
}
