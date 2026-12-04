import {notFound} from 'next/navigation'
import {envioClienteLinkHabilitado} from '@/lib/reto-envio-cliente-link-server'
import FormularioClienteEntrega from './FormularioClienteEntrega'
export const metadata={title:'Datos de entrega · Socias Digitales',robots:{index:false,follow:false},referrer:'no-referrer'}
export const dynamic='force-dynamic'
export default function EntregaPage(){if(!envioClienteLinkHabilitado())notFound();return <main className="mx-auto min-w-0 max-w-2xl px-4 py-8 sm:px-6"><FormularioClienteEntrega/></main>}
