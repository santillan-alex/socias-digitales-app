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
 return <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8"><p className="text-xs font-medium uppercase tracking-wider text-[#294A38]">MujerBlack</p><h1 className="mt-2 font-serif text-4xl sm:text-5xl">Pedidos y envíos</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#746A64]">Gestioná el despacho de productos físicos. El envío se cotiza por paquete y se registra aparte del precio y la comisión del producto.</p>
 {auth.status!==200?<p role="alert" className="mt-6 text-sm text-[#655B56]">No pudimos comprobar tu acceso.</p>:<>
 <section className="mt-6 border-y border-[#E7DDD5] py-5"><h2 className="font-serif text-2xl">Cotización y despacho</h2><ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-[#655B56]"><li>Confirmá el pago y la dirección de envío en el pedido de Whop, no la dirección de facturación.</li><li>Medí el paquete embalado (gramos y centímetros). Origen Hudson, CP 1885.</li><li>Cotizá por domicilio o sucursal. Registrá el importe final, vigencia y pago de envío por separado.</li><li>Despachá únicamente tras verificar ambos pagos, disponibilidad y dirección. Guardá la guía de seguimiento.</li></ol><div className="mt-4 flex flex-wrap gap-3"><a href="https://andreani.com/?tab=cotizar-envio" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-medium text-white">Cotizador Andreani ↗</a><a href="https://whop.com/dashboard/biz_wCQ2aqZn3wJXuV/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-medium text-[#294A38] underline">Abrir MujerBlack en Whop ↗</a></div></section>
 <PedidosWhop habilitado={pedidosWhopHabilitados()}/></>}
 </main>
}
