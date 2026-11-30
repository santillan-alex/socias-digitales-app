import type { Metadata } from 'next'
import { leerCatalogoRetoPublico, obtenerUrlCompartirCatalogoReto } from '@/lib/reto-catalogo-server'
import RetoCatalogoPublico from './RetoCatalogoPublico'
export const dynamic = 'force-dynamic'
export function generateMetadata(): Metadata { return { title: 'Reto de ventas diciembre · Catálogo', description: 'Selección de productos de Socias Digitales Academy.', robots: { index: false, follow: false }, alternates: { canonical: obtenerUrlCompartirCatalogoReto() } } }
export default async function RetoCatalogoPublicoPage(){return <RetoCatalogoPublico inicial={await leerCatalogoRetoPublico()} urlCompartir={obtenerUrlCompartirCatalogoReto()}/>}
