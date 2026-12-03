import Link from 'next/link'
import {nativeLinksEnabled} from '@/lib/whop-personal-native-links-server'
import {notFound,redirect} from 'next/navigation'
import {autorizarAdmin} from '@/lib/admin-auth'
import {catalogoPersonalAdminHabilitado,catalogoPersonalHabilitado,muestraPersonalHabilitada} from '@/lib/catalogo-personal-server'
export const dynamic='force-dynamic'
export const metadata={title:'Catálogos personales · Panel de Flor',robots:{index:false,follow:false}}
export default async function AdminCatalogosPersonales(){
 const auth=await autorizarAdmin();if(auth.error)redirect('/inicio')
 if(!catalogoPersonalAdminHabilitado())notFound()
 const filas=[
 ...(nativeLinksEnabled()?[['Enlaces personales','Revisá los enlaces de Whop aportados y autorizados por las alumnas.','/admin/whop-native-links','Revisar enlaces']]:[]),
 ['Catálogo común','Usa las fichas que publicás.','/admin/afiliadas/productos','Gestionar productos'],
 ['Alias personales',catalogoPersonalHabilitado()?'Configuración habilitada; cada socia debe reservar su alias.':'Configuración pendiente.','/catalogo','Ver catálogo interno'],
 ['Muestra personal',muestraPersonalHabilitada()?'Configuración habilitada; cada socia necesita autorización propia y acceso vigente.':'Configuración pendiente. No se publica nada.','/catalogo','Ver catálogo interno'],
 ['Compra y comisión','Pendiente de validar vinculación individual y enlace atribuido. No se cobra ni registra comisión.','/admin/afiliadas/productos/whop','Revisar conexión'],
 ['Envío','Pendiente de cotización y conciliación Andreani. No se calcula ni cobra transporte.','/admin/envios-piloto','Revisar circuito']]
 return <main className="mx-auto max-w-3xl px-5 py-8 sm:px-8"><h1 className="font-serif text-4xl">Catálogos personales</h1><p className="mt-3 text-sm leading-6">Estado de preparación. No se muestran estados de pedidos ni ventas simuladas como reales.</p><div className="mt-6 divide-y divide-[#E7DDD5] rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA]">{filas.map(([titulo,detalle,href,cta])=><section key={titulo} className="flex flex-wrap items-center justify-between gap-3 p-5"><div className="min-w-0"><h2 className="font-semibold">{titulo}</h2><p className="mt-2 max-w-md text-sm leading-6 text-[#655B56]">{detalle}</p></div><Link href={href} prefetch={false} className="inline-flex min-h-11 items-center text-sm text-[#294A38] underline">{cta}</Link></section>)}</div></main>
}
