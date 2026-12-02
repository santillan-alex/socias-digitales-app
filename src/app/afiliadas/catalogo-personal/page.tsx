import Link from 'next/link'
import { affiliateClaimsEnabled } from '@/lib/whop-affiliate-claim-server'
import { redirect } from 'next/navigation'
import MuestraPersonal from './MuestraPersonal'
import { leerMiCatalogoPersonal, leerMiMuestra } from '@/lib/catalogo-personal-server'
import MiCatalogoPersonal from './MiCatalogoPersonal'
export const metadata={title:'Mi catálogo · Socias Digitales',robots:{index:false,follow:false}}
export const dynamic='force-dynamic'
export default async function MiCatalogoPersonalPage(){
 const estado=await leerMiCatalogoPersonal()
 if(estado.estado==='sin_sesion')redirect('/login?next=%2Fafiliadas%2Fcatalogo-personal')
 const m=await leerMiMuestra()
 return <><MiCatalogoPersonal inicial={estado}/>{affiliateClaimsEnabled()&&estado.estado==='lista'&&estado.elegible&&<section className="mx-auto max-w-3xl px-5 pb-8 sm:px-8"><div className="border-t border-[#E7DDD5] pt-5"><h2 className="font-serif text-2xl">Afiliación en Whop</h2><p className="mt-2 text-sm leading-6 text-[#655B56]">Compartí de forma privada tu enlace de afiliada para que Flor revise la solicitud. Todavía no habilita compras ni comisiones.</p><Link href="/afiliadas/whop" prefetch={false} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-[#294A38] underline">Mi afiliación en Whop →</Link></div></section>}{m.muestra&&(m.habilitada||m.muestra.publica)&&<div className="mx-auto max-w-3xl px-5 pb-8 sm:px-8"><MuestraPersonal inicial={m.muestra} elegible={m.elegible} habilitada={m.habilitada}/></div>}</>
}
