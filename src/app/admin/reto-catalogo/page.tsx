import Link from 'next/link'
import { redirect } from 'next/navigation'
import { autorizarRetoCatalogo, leerCatalogoReto, obtenerUrlCompartirCatalogoReto } from '@/lib/reto-catalogo-server'
import RetoCatalogoAdmin from './RetoCatalogoAdmin'
export const dynamic = 'force-dynamic'
export default async function RetoCatalogoAdminPage(){
  const auth=await autorizarRetoCatalogo()
  if('error'in auth){if(auth.error.status===401)redirect('/login?next=%2Fadmin%2Freto-catalogo');if(auth.error.status===403)redirect('/inicio');return <main className="mx-auto max-w-2xl p-5 py-10"><h1 className="text-4xl">Catálogo del Reto</h1><p role="alert" className="mt-5 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5">{auth.error.mensaje}</p><Link href="/admin" className="mt-4 inline-flex min-h-11 items-center text-[#294A38] underline">Volver al panel</Link></main>}
  return <RetoCatalogoAdmin inicial={await leerCatalogoReto(auth)} urlCompartir={obtenerUrlCompartirCatalogoReto()}/>
}
