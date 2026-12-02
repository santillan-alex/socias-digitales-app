import { redirect } from 'next/navigation'
import { autorizarChequeoWhop } from '@/lib/whop-connection-server'
import { pedidosWhopHabilitados } from '@/lib/whop-orders-server'
import PedidosWhop from './PedidosWhop'
export const dynamic='force-dynamic'
export const metadata={title:'Pedidos y envíos · Panel de Flor',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function PedidosPage(){
 const auth=await autorizarChequeoWhop()
 if(auth.status===401)redirect('/login?next=%2Fadmin%2Fpedidos')
 if(auth.status===403)redirect('/inicio')
 return <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8"><p className="text-xs font-medium uppercase tracking-wider text-[#294A38]">MujerBlack</p><h1 className="mt-2 font-serif text-4xl sm:text-5xl">Pedidos y envíos</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#746A64]">Consultá las ventas físicas y coordiná el envío. El registro de cotización, flete y seguimiento dentro de Socias todavía no está habilitado.</p>
 {auth.status!==200?<p role="alert" className="mt-6 text-sm text-[#655B56]">No pudimos comprobar tu acceso.</p>:<>
 <section className="mt-6 border-y border-[#E7DDD5] py-5"><h2 className="font-serif text-2xl">Cómo despachar un pedido</h2><ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-[#655B56]"><li>Verificá el pago exacto, la dirección de envío (no la de facturación) y si ya existe una guía. Una venta corresponde a un pedido.</li><li>Medí y pesá el paquete embalado. Cotizá desde Hudson, CP 1885, según destino y opción de entrega. Confirmá el costo y su vigencia.</li><li>Si el envío estaba incluido o era gratis, no cobres otro importe. Si se informó por separado antes de la compra, verificá ese pago aparte. El flete no genera comisión de afiliada.</li><li>Despachá solo con pago, stock, destino y envío confirmados. Si ya existe una guía, usá la misma. No se crean cargos ni envíos desde este panel.</li></ol><div className="mt-4 flex flex-wrap gap-3"><a href="https://andreani.com/?tab=cotizar-envio" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-medium text-white">Cotizador Andreani ↗</a><a href="https://whop.com/dashboard/biz_wCQ2aqZn3wJXuV/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-medium text-[#294A38] underline">Comprobar venta en MujerBlack ↗</a></div></section>
 <PedidosWhop habilitado={pedidosWhopHabilitados()}/></>}
 </main>
}
