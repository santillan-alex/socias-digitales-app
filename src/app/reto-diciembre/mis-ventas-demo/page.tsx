import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { accesoDemoEnviosFlor, leerDemoEnviosFlor } from '@/lib/reto-envios-demo-server'
import DemoEnviosFlor from '@/components/pedidos/DemoEnviosFlor'
import {accesoDemoEnviosAlex} from '@/lib/reto-envios-demo-alex-server'
import DemoEnviosAlex from '@/components/pedidos/DemoEnviosAlex'
export const metadata = { title:'Mis ventas · Demostración | Socias Digitales', robots:{index:false,follow:false} }
export const dynamic = 'force-dynamic'
export default async function MisVentasDemoPage() {
  const alex=await accesoDemoEnviosAlex()
  if(alex==='permitida')return <main className="min-h-dvh min-w-0 bg-[#F4EFEA] text-[#211C19]"><div className="mx-auto min-w-0 max-w-3xl px-5 py-8 sm:px-8"><Link href="/reto-diciembre?paso=negocio" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#294A38]">← Volver a Mi negocio</Link><DemoEnviosAlex/></div></main>
  const acceso=await accesoDemoEnviosFlor()
  if(acceso==='sin_sesion')redirect('/login?next=%2Freto-diciembre%2Fmis-ventas-demo')
  if(acceso!=='permitida')notFound()
  const estado=await leerDemoEnviosFlor()
  return <main className="mx-auto min-w-0 max-w-3xl px-5 py-8 sm:px-8"><Link href="/reto-diciembre" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#294A38]">← Volver al Reto</Link>{estado?.role==='alumna'?<DemoEnviosFlor role="alumna" initial={estado}/>:<p role="alert" className="mt-5 rounded-xl bg-[#F4CAD8] p-4 text-sm">No pudimos comprobar la demostración. Actualizá la página.</p>}</main>
}
