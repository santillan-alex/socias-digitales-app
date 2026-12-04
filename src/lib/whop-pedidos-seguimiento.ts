import {validarDatosEnvio,type DatosEnvio,type EnvioPedido} from './whop-envio-datos'
// Shared, non-sensitive UI projection. The provider payment ID is admin only.
export const ESTADOS_SEGUIMIENTO_PEDIDO=['recibido','envio_pago_pendiente','envio_pago_informado','preparando','listo_para_retirar','enviado','en_camino','entregado','incidencia'] as const
export type EstadoSeguimientoPedido=typeof ESTADOS_SEGUIMIENTO_PEDIDO[number]
export type EstadoPedido=EstadoSeguimientoPedido
export type SeguimientoPedido={id:string;estado:EstadoSeguimientoPedido;revision:number;actualizadoAt:string|null;enlacePagoEnvio:string|null;comprobanteDisponible:boolean;envio?:EnvioPedido}
export type SeguimientoPedidoAdmin=SeguimientoPedido&{comprobanteRevisado:boolean;editable:boolean;afiliada:{nombre:string;whatsapp:string|null}|null}
export type PedidoSeguimientoAdminHistorico=SeguimientoPedidoAdmin&{fecha:string;producto:{titulo:string|null}}
export type PedidoSeguimientoAfiliada=SeguimientoPedido&{fecha:string;producto:{titulo:string|null}}
export const whopPaymentId=(x:unknown):x is string=>typeof x==='string'&&/^pay_[A-Za-z0-9]{1,80}$/.test(x)
export const estadoSeguimientoPedido=(x:unknown):x is EstadoSeguimientoPedido=>typeof x==='string'&&(ESTADOS_SEGUIMIENTO_PEDIDO as readonly string[]).includes(x)
// Strict, deliberately conservative format until an official generated payment
// link format is observed. Never accept credentials, fragments or query data.
export function enlacePagoEnvioValido(x:unknown):x is string{
 return typeof x==='string'&&x.length>=25&&x.length<=500&&/^https:\/\/(www\.)?andreani\.com\/[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*\/?$/.test(x)
}
export function seguimientoPedidoInput(raw:unknown):{id:string;revision:number;estado:EstadoSeguimientoPedido;enlacePagoEnvio?:string|null;comprobanteRevisado?:true;datosEnvio?:DatosEnvio;envioCubierto?:boolean}|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null
 const x=raw as Record<string,unknown>,supplied=Object.hasOwn(x,'enlacePagoEnvio'),review=Object.hasOwn(x,'comprobanteRevisado'),suppliedData=Object.hasOwn(x,'datosEnvio'),covered=Object.hasOwn(x,'envioCubierto'),datos=suppliedData?validarDatosEnvio(x.datosEnvio):null
 const keys=Object.keys(x).sort().join(','),expected=['estado','id','revision',...(supplied?['enlacePagoEnvio']:[]),...(review?['comprobanteRevisado']:[]),...(suppliedData?['datosEnvio']:[]),...(covered?['envioCubierto']:[])].sort().join(',')
 return keys===expected&&(!suppliedData||datos!==null)&&(!covered||typeof x.envioCubierto==='boolean')&&(!review||x.comprobanteRevisado===true)&&(!supplied||x.enlacePagoEnvio===null||x.estado==='envio_pago_pendiente'&&enlacePagoEnvioValido(x.enlacePagoEnvio))&&whopPaymentId(x.id)&&typeof x.revision==='number'&&Number.isInteger(x.revision)&&x.revision>=0&&x.revision<=999999998&&estadoSeguimientoPedido(x.estado)?{id:x.id,revision:x.revision,estado:x.estado,...(supplied?{enlacePagoEnvio:x.enlacePagoEnvio as string|null}:{}),...(review?{comprobanteRevisado:true as const}:{}),...(datos?{datosEnvio:datos}:{}),...(covered?{envioCubierto:x.envioCubierto as boolean}:{})}:null
}
