import { redirect } from 'next/navigation'
import { autorizarChequeoWhop } from '@/lib/whop-connection-server'
import { pedidosWhopHabilitados } from '@/lib/whop-orders-server'
import PedidosWhop from './PedidosWhop'
export const dynamic='force-dynamic'
export const metadata={title:'Ventas y envíos · Panel de Flor',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function PedidosPage(){
 const auth=await autorizarChequeoWhop()
 if(auth.status===401)redirect('/login?next=%2Fadmin%2Fpedidos')
 if(auth.status===403)redirect('/inicio')
 return <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8"><p className="text-xs font-medium uppercase tracking-wider text-[#294A38]">MujerBlack</p><h1 className="mt-2 font-serif text-4xl sm:text-5xl">Ventas y envíos</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#746A64]">Gestioná los despachos de productos físicos que vendiste en Whop. Cotizá cada paquete físico una sola vez, sin incluir el flete en la comisión del producto.</p>
 {auth.status!==200?<p role="alert" className="mt-6 text-sm text-[#655B56]">No pudimos comprobar tu acceso.</p>:<>
 <PedidosWhop habilitado={pedidosWhopHabilitados()} seguimientoHabilitado={process.env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_ENABLED==='true'&&process.env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_SCHEMA_READY==='true'}/>
 <details className="mt-6 border-y border-[#E7DDD5] py-5"><summary className="min-h-11 cursor-pointer font-serif text-2xl">Guía de cotización y despacho</summary><ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-[#655B56]"><li>Confirmá el pago y la dirección de envío en el pedido de Whop, no la dirección de facturación.</li><li>Medí el paquete embalado (gramos y centímetros). Origen Hudson, CP 1885. Agrupá los artículos que viajan juntos: una sola cotización por paquete.</li><li>Cotizá por domicilio o sucursal. Anotá el importe final y la vigencia en el pedido de Whop cuando esté disponible.</li><li>Si el envío fue incluido o bonificado, no pidas otro pago. Si se acordó expresamente cobrarlo aparte, verificá ese pago antes de despachar. Nunca sumes un cargo inesperado después de la compra.</li><li>Verificá el pago de la venta, la disponibilidad y la dirección antes de despachar. Guardá la guía de seguimiento en el pedido.</li></ol><div className="mt-4 flex flex-wrap gap-3"><a href="https://andreani.com/?tab=cotizar-envio" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-medium text-white">Cotizador Andreani ↗</a><a href="https://whop.com/dashboard/biz_wCQ2aqZn3wJXuV/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-medium text-[#294A38] underline">Abrir MujerBlack en Whop ↗</a></div></details></>}
 </main>
}
