import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { accesoDemoEnviosFlor } from '@/lib/reto-envios-demo-server'
import DemoEnviosFlor from '@/components/pedidos/DemoEnviosFlor'

export const metadata = { title:'Mis ventas · Demostración | Socias Digitales', robots:{index:false,follow:false} }
export const dynamic = 'force-dynamic'

export default async function MisVentasDemoPage() {
  const acceso=await accesoDemoEnviosFlor()
  if(acceso==='sin_sesion')redirect('/login?next=%2Freto-diciembre%2Fmis-ventas-demo')
  if(acceso!=='permitida')notFound()
  return <main className="mx-auto min-w-0 max-w-3xl px-5 py-8 sm:px-8">
    <Link href="/reto-diciembre" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#294A38]">← Volver al Reto</Link>
    <DemoEnviosFlor/>
  </main>
}
