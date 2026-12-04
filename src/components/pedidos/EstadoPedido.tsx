import {ESTADOS_SEGUIMIENTO_PEDIDO,type EstadoSeguimientoPedido} from '@/lib/pedidos-seguimiento-ui'

const colores: Record<EstadoSeguimientoPedido,string> = {
 recibido: 'bg-[#F4EFEA] text-[#655B56]',
 envio_pago_pendiente: 'bg-[#FBE8D2] text-[#774917]',
 envio_pago_informado: 'bg-[#FBE8D2] text-[#774917]',
 preparando: 'bg-[#F4CAD8] text-[#63263D]',
 listo_para_retirar: 'bg-[#FBE8D2] text-[#774917]',
 enviado: 'bg-[#E3EDE6] text-[#294A38]',
 en_camino: 'bg-[#E3EDE6] text-[#294A38]',
 entregado: 'bg-[#294A38] text-white',
 incidencia: 'bg-[#FADCE3] text-[#81243E]',
}
export default function EstadoPedido({estado}:{estado:EstadoSeguimientoPedido}){
 return <span className={`inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold leading-4 ${colores[estado]}`}><span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-current opacity-75"/><span className="break-words">{ESTADOS_SEGUIMIENTO_PEDIDO[estado]}</span></span>
}
