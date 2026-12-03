import {notFound} from 'next/navigation'
import {leerEstadoCrearWhopPiloto} from '@/lib/whop-explicit-affiliate-pilot-server'
import CrearRegistroWhop from './CrearRegistroWhop'
export const dynamic='force-dynamic'
export const metadata={title:'Registro de afiliación · Prueba',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function Page(){
 const estado=await leerEstadoCrearWhopPiloto()
 if(estado==='denied'||estado==='disabled')notFound()
 return <main className="mx-auto w-full min-w-0 max-w-2xl px-5 py-8 text-[#211C19]">
  <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#294A38]">Prueba controlada</p>
  <h1 className="mt-2 break-words font-serif text-3xl sm:text-4xl">Registro oficial de afiliación</h1>
  <p className="mt-3 text-sm leading-6 text-[#655B56]">Únicamente para @surecombine9b en MujerBlack, cuya afiliación ya figura aprobada en Whop. Se consultará la identidad y se hará como máximo un intento de registro por autorización explícita. No se modifican comisiones ni productos, ni se aprueba el Reto desde este panel.</p>
  <CrearRegistroWhop initial={estado}/>
 </main>
}
