import Link from 'next/link'
import {redirect} from 'next/navigation'
import {estadoRetoDiciembre} from '@/lib/reto-diciembre-server'
import {retoExperienciaNuevaPara} from '@/lib/reto-experience'
import {soporteRetoVisible} from '@/lib/reto-soporte-ui'
import AyudaReto from './AyudaReto'

export const dynamic='force-dynamic'
export const metadata={title:'Ayuda · Reto Diciembre',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function AyudaRetoPage({searchParams}:{searchParams?:Promise<{tema?:string|string[]}>}={}){
 const acceso=await estadoRetoDiciembre()
 const temaVenta=(await searchParams)?.tema==='venta'
 if(acceso.estado==='sin_sesion')redirect('/login?next=%2Freto-diciembre%2Fayuda')
 if(acceso.estado==='encuesta')redirect('/reto-diciembre/encuesta')
 if(!acceso.usuariaId||!['pendiente','aprobada'].includes(acceso.estado)||!retoExperienciaNuevaPara(acceso.usuariaId))redirect('/reto-diciembre')
 return <main data-platform-role="member" className="min-h-dvh bg-[#F4EFEA] px-4 py-6 text-[#211C19] sm:px-8 sm:py-10"><div className="mx-auto w-full max-w-3xl min-w-0">
  <Link href={temaVenta?'/reto-diciembre?paso=negocio':'/reto-diciembre'} prefetch={false} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">← {temaVenta?'Volver a Mi negocio':'Volver al Reto'}</Link>
  <header className="mb-6 mt-3"><p className="text-[10px] font-semibold uppercase tracking-[.22em] text-[#294A38]">Estamos para acompañarte</p><h1 className="mt-2 font-serif text-4xl leading-tight tracking-tight sm:text-5xl">{temaVenta?'Ayuda con una venta':'¿Necesitás ayuda?'}</h1><p className="mt-3 max-w-xl text-sm leading-6 text-[#655B56]">{temaVenta?'Incluí la referencia de la operación, la fecha y el importe. Adjuntá una captura del comprobante para que el equipo pueda revisarlo.':'Contanos tu consulta. Podés escribirnos desde el primer día del Reto.'}</p></header>
  {soporteRetoVisible()?<AyudaReto temaVenta={temaVenta}/>:<p role="status" className="rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5 text-sm text-[#655B56]">El espacio de ayuda todavía no está disponible.</p>}
 </div></main>
}
