import Link from 'next/link'
import {singleCodeEnabled,singleCodePilotOwner,singleCodeGeneralEnabled} from '@/lib/whop-single-affiliate-server'
import {catalogoPersonalAdminHabilitado} from '@/lib/catalogo-personal-server'
import { redirect } from 'next/navigation'
import { autorizarChequeoWhop } from '@/lib/whop-connection-server'
import WhopConexion from './WhopConexion'
import WhopInventario from './WhopInventario'
import {espejoWhopHabilitado} from '@/lib/whop-public-catalog-server'
import {inventarioWhopHabilitado} from '@/lib/whop-inventory-server'
export const dynamic='force-dynamic'
export const metadata={title:'Conexión Whop · Panel de Flor',robots:{index:false,follow:false}}
export default async function WhopConexionPage(){
 const auth=await autorizarChequeoWhop()
 if(auth.status===401)redirect('/login?next=%2Fadmin%2Fafiliadas%2Fproductos%2Fwhop')
 if(auth.status===403)redirect('/inicio')
 return <main className="mx-auto max-w-3xl px-5 py-8 sm:px-8"><p className="text-xs uppercase tracking-[.14em] text-[#746A64]">Afiliadas · Productos</p><h1 className="mt-2 font-serif text-4xl">Conexión con Whop</h1>
  {auth.status===200?<WhopConexion/>:<p role="alert" className="mt-5 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5 text-sm">No pudimos comprobar tu acceso. Actualizá la página.</p>}
  {auth.status===200&&singleCodeEnabled()&&(singleCodeGeneralEnabled()||singleCodePilotOwner())&&<Link href="/admin/whop-single-code" prefetch={false} className="mt-5 flex min-h-11 items-center rounded-full bg-[#294A38] px-5 text-sm font-medium text-white">Vinculaciones Whop · Revisar solicitudes</Link>}
  {auth.status===200&&inventarioWhopHabilitado()&&<WhopInventario espejo={espejoWhopHabilitado()}/>}
  {catalogoPersonalAdminHabilitado()&&<Link href="/admin/catalogos-personales" className="mt-5 block text-sm font-medium text-[#294A38] underline">Estado de catálogos personales y envíos</Link>}
  <Link href="/admin/afiliadas/productos" className="mt-5 inline-flex min-h-11 items-center text-sm font-medium text-[#294A38] underline">Volver a productos</Link>
 </main>
}
