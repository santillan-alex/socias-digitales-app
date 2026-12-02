import type { Metadata } from 'next'
import { leerCatalogoRetoPublico, obtenerUrlCompartirCatalogoReto } from '@/lib/reto-catalogo-server'
import {leerEspejoWhopPublico} from '@/lib/whop-public-catalog-server'
import RetoCatalogoPublico from './RetoCatalogoPublico'
export const dynamic = 'force-dynamic'
export function generateMetadata(): Metadata { const url = obtenerUrlCompartirCatalogoReto(); const title = 'Reto de ventas · Catálogo de diciembre'; const description = 'Maquillaje, carteras, perfumes y lencería. Una selección para regalar o regalarte.'; return { title, description, robots: { index: false, follow: false }, alternates: { canonical: url }, openGraph: { title, description, url, type: 'website', images: [{ url: new URL('/art/catalogo-navidad-escena-editorial-v2.webp', url).href, width: 1400, height: 1050, alt: 'Ambientación editorial navideña con una selección de regalos' }] } } }
export default async function RetoCatalogoPublicoPage(){const [inicial,espejo]=await Promise.all([leerCatalogoRetoPublico(),leerEspejoWhopPublico()]);return <RetoCatalogoPublico inicial={inicial} espejoInicial={espejo} urlCompartir={obtenerUrlCompartirCatalogoReto()}/>}
