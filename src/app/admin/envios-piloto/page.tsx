import { redirect } from 'next/navigation'
import { autorizarAdmin } from '@/lib/admin-auth'
import EnviosFixture from './EnviosFixture'
export const metadata={title:'Circuito de envíos · Preparación',robots:{index:false,follow:false}}
export const dynamic='force-dynamic'
export default async function EnviosPilotoPage(){
 const auth=await autorizarAdmin();if(auth.error)redirect(auth.error.status===401?'/login?next=%2Fadmin%2Fenvios-piloto':'/inicio')
 // Synthetic UI can never be presented as live operations, even if someone
 // accidentally sets the flag in a production deployment.
 if(process.env.VERCEL_ENV==='production'||process.env.SOCIAS_ENVIOS_FIXTURE_HABILITADO!=='true')return <main className="mx-auto max-w-3xl px-5 py-8"><h1 className="font-serif text-4xl">Envíos · En preparación</h1><p className="mt-4 text-sm leading-6">La integración de Andreani y la correlación de pagos todavía no están verificadas. No se pueden cotizar ni despachar pedidos desde este panel.</p></main>
 return <EnviosFixture/>
}
