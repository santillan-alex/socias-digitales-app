import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { accesoDemoEnviosFlorAdmin, leerDemoEnviosFlor } from '@/lib/reto-envios-demo-server'
import DemoEnviosFlor from '@/components/pedidos/DemoEnviosFlor'
export const metadata = { title:'Envíos · Demostración privada | Panel de Flor', robots:{index:false,follow:false} }
export const dynamic = 'force-dynamic'
export default async function DemoFlorAdminPage(){
 const acceso=await accesoDemoEnviosFlorAdmin()
 if(acceso==='sin_sesion')redirect('/login?next=%2Fadmin%2Fpedidos%2Fdemo')
 if(acceso!=='permitida')notFound()
 const estado=await leerDemoEnviosFlor()
 return <main className="mx-auto min-w-0 max-w-4xl px-5 py-8 sm:px-8"><Link href="/admin/pedidos" className="inline-flex min-h-11 items-center text-sm font-semibold text-[#294A38]">← Volver a Ventas y envíos</Link>{estado?.role==='admin'?<DemoEnviosFlor role="admin" initial={estado}/>:<p role="alert" className="mt-5 rounded-xl bg-[#F4CAD8] p-4 text-sm">No pudimos comprobar la demostración. Actualizá la página.</p>}</main>
}
