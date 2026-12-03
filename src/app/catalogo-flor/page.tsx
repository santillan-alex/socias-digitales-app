import type { Metadata } from 'next'
import { leerCatalogoGeneralPublico } from '@/lib/catalogo-general-publico-server'
import RetoCatalogoPublico from '../catalogo/RetoCatalogoPublico'
export const dynamic = 'force-dynamic'
export const metadata:Metadata={title:'Catálogo de diciembre',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function RetoCatalogoPublicoPage(){
 const {catalogo,espejo}=await leerCatalogoGeneralPublico()
 return <RetoCatalogoPublico inicial={catalogo} espejoInicial={espejo}/>
}
