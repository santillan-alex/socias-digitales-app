import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { autorizarCatalogoFlor } from '@/lib/catalogo-flor-auth'
import { leerCatalogoRetoPublico } from '@/lib/reto-catalogo-server'
import {leerEspejoWhopPublico} from '@/lib/whop-public-catalog-server'
import RetoCatalogoPublico from '../catalogo/RetoCatalogoPublico'
export const dynamic = 'force-dynamic'
export const metadata:Metadata={title:'Vista interna · Catálogo de diciembre',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function RetoCatalogoPublicoPage(){
 if(!await autorizarCatalogoFlor())notFound()
 const [inicial,espejo]=await Promise.all([leerCatalogoRetoPublico(),leerEspejoWhopPublico()])
 return <RetoCatalogoPublico inicial={inicial} espejoInicial={espejo}/>
}
