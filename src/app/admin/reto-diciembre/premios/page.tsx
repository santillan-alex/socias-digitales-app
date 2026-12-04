import {redirect} from 'next/navigation'
import {autorizarVentasReto} from '@/lib/reto-business-sales-server'
import RetoPremiosAdmin from '@/components/reto/RetoPremiosAdmin'
export const dynamic='force-dynamic'
export const metadata={title:'Premios del Reto · Panel de Flor',robots:{index:false,follow:false}}
export default async function PremiosReto(){
 const auth=await autorizarVentasReto('admin')
 if(auth.error){if(auth.error.status===401||auth.error.status===403)redirect('/inicio');return <main className="p-6"><h1>Premios del Reto</h1><p role="alert">Premios no disponibles por el momento.</p></main>}
 return <RetoPremiosAdmin/>
}
