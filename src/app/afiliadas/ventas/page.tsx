import Link from 'next/link'
import { redirect } from 'next/navigation'
import { autorizarAfiliadas } from '@/lib/affiliate-hub-server'
import MiCatalogoPersonalLink from '@/components/MiCatalogoPersonalLink'
import MisPedidos from '@/components/pedidos/MisPedidos'

export const metadata = { title: 'Mis ventas · Socias Digitales', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

const boton = 'inline-flex min-h-11 items-center justify-center rounded-full border border-[#E7DDD5] px-5 py-3 text-sm font-semibold text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]'

export default async function MisVentasPage() {
  const auth = await autorizarAfiliadas()
  if ('error' in auth) {
    if (auth.error.status === 401) redirect('/login?next=%2Fafiliadas%2Fventas')
    return <main className="mx-auto max-w-2xl px-5 py-10"><h1 className="text-3xl">Mis ventas</h1><p role={auth.error.status === 503 ? 'alert' : undefined} className="mt-4 text-sm leading-6">{auth.error.mensaje}</p><Link href="/inicio" className={`${boton} mt-5`}>Volver a Inicio</Link></main>
  }
  if (auth.admin) redirect('/admin/pedidos')
  return <main className="mx-auto max-w-3xl px-5 py-8 sm:px-8">
    <nav aria-label="Secciones de Afiliadas" className="mb-6 flex flex-wrap gap-2"><Link href="/afiliadas" className={boton}>Recursos</Link><Link href="/afiliadas/productos" className={boton}>Productos</Link><Link href="/afiliadas/ventas" aria-current="page" className={`${boton} !bg-[#294A38] !text-white`}>Mis ventas</Link></nav>
    <p className="text-[10px] font-semibold uppercase tracking-[.22em] text-[#294A38]">Afiliadas</p>
    <h1 className="mt-2 text-4xl sm:text-5xl">Mis ventas</h1>
    <section className="mt-6 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-6 sm:p-8">
      <h2 className="font-serif text-2xl">Tus comisiones en Whop</h2>
      <p className="mt-3 text-sm leading-6 text-[#655B56]">Consultá tus ventas atribuidas, importes y estados desde tu propia cuenta de Whop. El detalle todavía no se sincroniza en Socias; acá no mostramos cifras estimadas.</p>
      <div className="mt-5 flex flex-wrap gap-3"><a href="https://whop.com/affiliates/buyers/biz_wCQ2aqZn3wJXuV/" target="_blank" rel="noopener noreferrer" className={`${boton} !bg-[#294A38] !text-white`}>Ver ventas MujerBlack en Whop ↗</a><a href="https://whop.com/affiliates/dashboard/" target="_blank" rel="noopener noreferrer" className={boton}>Mi panel Whop ↗</a></div>
      <p className="mt-4 text-xs leading-5 text-[#746A64]">Se abre Whop en otra pestaña. Usá la misma cuenta con la que te afiliaste. Los importes y estados oficiales se consultan allí.</p>
    </section>
    {process.env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_ENABLED==='true'&&process.env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_SCHEMA_READY==='true'&&<MisPedidos/>}
    <MiCatalogoPersonalLink />
  </main>
}
