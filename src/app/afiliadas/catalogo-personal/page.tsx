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
 return <><MiCatalogoPersonal inicial={estado}/>{m.muestra&&(m.habilitada||m.muestra.publica)&&<div className="mx-auto max-w-3xl px-5 pb-8 sm:px-8"><MuestraPersonal inicial={m.muestra} elegible={m.elegible} habilitada={m.habilitada}/></div>}</>
}
