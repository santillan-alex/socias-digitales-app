import {redirect} from 'next/navigation'
import {autorizarVentasReto} from '@/lib/reto-business-sales-server'
import RetoVentasAdmin from '@/components/reto/RetoVentasAdmin'
export const metadata={title:'Ventas del Reto · Panel de Flor',robots:{index:false,follow:false}}
export const dynamic='force-dynamic'
export default async function VentasRetoAdmin(){const auth=await autorizarVentasReto('admin');if(auth.error){if(auth.error.status===401||auth.error.status===403)redirect('/inicio');return <main className="p-6"><h1>Ventas del Reto</h1><p role="alert">No pudimos comprobar las ventas. Volvé a intentar.</p></main>}return <RetoVentasAdmin/>}
