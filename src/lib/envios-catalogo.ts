/** Safe pilot domain; no network, money, storage or live provider assumptions. */
export const ORIGEN_ENVIO_PILOTO='1885' // Hudson, as provided by Alex; not a validated carrier contract.
export const PAQUETE_MOCHILA_FIXTURE={largoCm:40,anchoCm:30,altoCm:15,pesoGramos:1000} as const
export type PaqueteEnvio={largoCm:number;anchoCm:number;altoCm:number;pesoGramos:number}
export type EntradaCotizacion={catalogo:string;productoId:string;destinoPostal:string;cantidad:1}
export type TipoEntrega='domicilio'|'sucursal'
export type OpcionEnvio={id:string;tipo:TipoEntrega;etiqueta:string;importeCentavos:number;moneda:'ARS';sucursalId?:string}
export type CotizacionCliente={estado:'sin_configurar'|'manual'|'error';mensaje:string}|{estado:'cotizada';id:string;venceAt:string;opciones:OpcionEnvio[]}
export const SIN_COTIZACION: CotizacionCliente={estado:'manual',mensaje:'Envío a confirmar con Flor. No se calculó ni agregó ningún costo al pago.'}
const objeto=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x)
const opaque=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,128}$/.test(x)
const monto=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0&&x<=100_000_000_000
const moneda=(x:unknown):x is 'ARS'|'USD'=>x==='ARS'||x==='USD'
export function codigoPostalEntrada(x:unknown):string|null{
 if(typeof x!=='string')return null
 const normal=x.trim().toUpperCase()
 return /^\d{4}$|^[A-Z]\d{4}[A-Z]{3}$/.test(normal)?normal:null
}
export function entradaCotizacionEnvio(x:unknown):EntradaCotizacion|null{
 if(!objeto(x)||Object.keys(x).sort().join(',')!=='cantidad,catalogo,destinoPostal,productoId'||typeof x.catalogo!=='string'||!/^[a-z]+(?:-[a-z]+)*$/.test(x.catalogo)||x.catalogo.length<3||x.catalogo.length>32||!uuid(x.productoId)||x.cantidad!==1)return null
 const destinoPostal=codigoPostalEntrada(x.destinoPostal);return destinoPostal?{catalogo:x.catalogo,productoId:x.productoId,destinoPostal,cantidad:1}:null
}
export function paqueteEnvioValido(x:unknown):x is PaqueteEnvio{
 if(!objeto(x)||Object.keys(x).sort().join(',')!=='altoCm,anchoCm,largoCm,pesoGramos')return false
 return [x.largoCm,x.anchoCm,x.altoCm].every(n=>typeof n==='number'&&Number.isInteger(n)&&n>0&&n<=300)&&typeof x.pesoGramos==='number'&&Number.isInteger(x.pesoGramos)&&x.pesoGramos>0&&x.pesoGramos<=100_000
}
export function opcionEnvioValida(x:unknown):x is OpcionEnvio{
 if(!objeto(x)||!opaque(x.id)||x.tipo!=='domicilio'&&x.tipo!=='sucursal'||typeof x.etiqueta!=='string'||x.etiqueta.trim()!==x.etiqueta||!x.etiqueta||x.etiqueta.length>100||/[\p{Cc}]/u.test(x.etiqueta)||!monto(x.importeCentavos)||x.moneda!=='ARS')return false
 const keys=Object.keys(x).sort().join(',')
 return x.tipo==='sucursal'?keys==='etiqueta,id,importeCentavos,moneda,sucursalId,tipo'&&opaque(x.sucursalId):keys==='etiqueta,id,importeCentavos,moneda,tipo'
}
export function formatearImporteEnvio(centavos:number,moneda:'ARS'|'USD'){
 if(!monto(centavos))throw Error('Importe no válido.')
 return new Intl.NumberFormat('es-AR',{style:'currency',currency:moneda,currencyDisplay:'code'}).format(centavos/100)
}
export type EstadoEnvio='pendiente_pago'|'pago_verificado'|'preparacion'|'despachado'|'entregado'|'cancelado'
// Internal immutable snapshot. The browser never supplies these authority fields.
export type OrdenSinPago={
 id:string;cotizacionId:string;snapshotDigest:string;productoId:string;productoVersion:number;ownerId:string;
 sellerId:string;whopProductId:string;whopVariantId:string;affiliateIdentityId:string;
 checkoutReferencia:string;moneda:'ARS'|'USD';importeProductoCentavos:number;importeEnvioCentavos:number;importeTotalCentavos:number;
 entrega:TipoEntrega;opcionId:string;destinoPostal:string;
}
export type OrdenEnvio=OrdenSinPago&{estado:EstadoEnvio;revision:number;paymentId:string|null;tracking:string|null;eventos:{id:string;tipo:EventoEnvio['tipo'];huella:string}[];atribucion:'pendiente'|'comprobada'|'reversa_pendiente'}
type BaseEvento={id:string;esperada:number}
export type PagoWhopVerificado={orderId:string;snapshotDigest:string;sellerId:string;productId:string;variantId:string;checkoutReferencia:string;paymentId:string;moneda:'ARS'|'USD';importeTotalCentavos:number;importeEnvioCentavos:number}
export type AtribucionWhopVerificada={orderId:string;snapshotDigest:string;paymentId:string;sellerId:string;productId:string;affiliateIdentityId:string;commissionRef:string;moneda:'ARS'|'USD';importeComisionCentavos:number}
export type ReembolsoWhopVerificado={orderId:string;snapshotDigest:string;paymentId:string;sellerId:string;moneda:'ARS'|'USD';importeReembolsadoCentavos:number}
export type EventoEnvio=BaseEvento&(
 {tipo:'pago_verificado';prueba:PagoWhopVerificado}|
 {tipo:'atribucion_verificada';prueba:AtribucionWhopVerificada}|
 {tipo:'preparar'}|{tipo:'despachar';tracking:string}|{tipo:'entregar';tracking:string}|
 {tipo:'cancelar_pendiente'}|{tipo:'reembolso_verificado';prueba:ReembolsoWhopVerificado}
)
function baseOrden(o:OrdenSinPago){
 return objeto(o)&&uuid(o.id)&&uuid(o.cotizacionId)&&uuid(o.productoId)&&uuid(o.ownerId)&&typeof o.snapshotDigest==='string'&&/^[a-f0-9]{64}$/.test(o.snapshotDigest)&&Number.isSafeInteger(o.productoVersion)&&o.productoVersion>0&&
 [o.sellerId,o.whopProductId,o.whopVariantId,o.affiliateIdentityId,o.checkoutReferencia,o.opcionId].every(opaque)&&typeof o.sellerId==='string'&&o.sellerId.startsWith('biz_')&&typeof o.whopProductId==='string'&&o.whopProductId.startsWith('prod_')&&typeof o.whopVariantId==='string'&&o.whopVariantId.startsWith('plan_')&&typeof o.affiliateIdentityId==='string'&&o.affiliateIdentityId.startsWith('user_')&&
 moneda(o.moneda)&&monto(o.importeProductoCentavos)&&monto(o.importeEnvioCentavos)&&monto(o.importeTotalCentavos)&&o.importeProductoCentavos+o.importeEnvioCentavos===o.importeTotalCentavos&&
 (o.entrega==='domicilio'||o.entrega==='sucursal')&&codigoPostalEntrada(o.destinoPostal)===o.destinoPostal
}
export function iniciarOrdenEnvio(o:OrdenSinPago):OrdenEnvio{
 if(!baseOrden(o))throw Error('Correlación de pedido no válida.')
 return {...o,estado:'pendiente_pago',revision:0,paymentId:null,tracking:null,eventos:[],atribucion:'pendiente'}
}
const claves=(x:unknown,esperadas:string)=>objeto(x)&&Object.keys(x).sort().join(',')===esperadas
const trackingValido=(s:unknown):s is string=>typeof s==='string'&&/^[A-Z0-9-]{6,40}$/.test(s)
function coherentePago(o:OrdenEnvio,p:PagoWhopVerificado){return claves(p,'checkoutReferencia,importeEnvioCentavos,importeTotalCentavos,moneda,orderId,paymentId,productId,sellerId,snapshotDigest,variantId')&&p.orderId===o.id&&p.snapshotDigest===o.snapshotDigest&&p.sellerId===o.sellerId&&p.productId===o.whopProductId&&p.variantId===o.whopVariantId&&p.checkoutReferencia===o.checkoutReferencia&&opaque(p.paymentId)&&p.moneda===o.moneda&&p.importeTotalCentavos===o.importeTotalCentavos&&p.importeEnvioCentavos===o.importeEnvioCentavos}
function coherenteAtribucion(o:OrdenEnvio,p:AtribucionWhopVerificada){return claves(p,'affiliateIdentityId,commissionRef,importeComisionCentavos,moneda,orderId,paymentId,productId,sellerId,snapshotDigest')&&p.orderId===o.id&&p.snapshotDigest===o.snapshotDigest&&p.paymentId===o.paymentId&&p.sellerId===o.sellerId&&p.productId===o.whopProductId&&p.affiliateIdentityId===o.affiliateIdentityId&&opaque(p.commissionRef)&&moneda(p.moneda)&&monto(p.importeComisionCentavos)}
// Canonical event equality, not a storage signature; validated provider evidence
// is an INTERNAL argument only. Never expose this function behind a public or
// admin route that accepts a self-asserted "pago_verificado" or attribution.
function huellaEvento(e:EventoEnvio){
 const p='prueba' in e?Object.entries(e.prueba).sort(([a],[b])=>a.localeCompare(b)):'tracking' in e?e.tracking:null
 return JSON.stringify([e.tipo,p])
}
export function aplicarEventoEnvio(orden:OrdenEnvio,e:EventoEnvio):OrdenEnvio|null{
 if(!baseOrden(orden)||!objeto(e)||!opaque(e.id)||!Number.isSafeInteger(e.esperada)||e.esperada<0)return null
 const forma=e.tipo==='pago_verificado'||e.tipo==='atribucion_verificada'||e.tipo==='reembolso_verificado'
   ?claves(e,'esperada,id,prueba,tipo')&&objeto(e.prueba)
   :e.tipo==='despachar'||e.tipo==='entregar'?claves(e,'esperada,id,tipo,tracking'):claves(e,'esperada,id,tipo')
 if(!forma)return null
 const huella=huellaEvento(e),previo=orden.eventos.find(x=>x.id===e.id)
 if(previo)return previo.tipo===e.tipo&&previo.huella===huella?orden:null
 if(orden.revision!==e.esperada||orden.eventos.length>=50)return null
 let cambios:Partial<OrdenEnvio>={}
 switch(e.tipo){
 case 'pago_verificado':
  if(orden.estado!=='pendiente_pago'||!coherentePago(orden,e.prueba))return null
  cambios={estado:'pago_verificado',paymentId:e.prueba.paymentId};break
 case 'atribucion_verificada':
  if(!orden.paymentId||orden.atribucion==='comprobada'||orden.estado==='cancelado'||!coherenteAtribucion(orden,e.prueba))return null
  cambios={atribucion:'comprobada'};break
 case 'preparar':
  if(orden.estado!=='pago_verificado')return null
  cambios={estado:'preparacion'};break
 case 'despachar':
  if(orden.estado!=='preparacion'||!trackingValido(e.tracking))return null
  cambios={estado:'despachado',tracking:e.tracking};break
 case 'entregar':
  if(orden.estado!=='despachado'||!trackingValido(e.tracking)||e.tracking!==orden.tracking)return null
  cambios={estado:'entregado'};break
 case 'cancelar_pendiente':
  if(orden.estado!=='pendiente_pago')return null
  cambios={estado:'cancelado'};break
 case 'reembolso_verificado':
  if(!claves(e.prueba,'importeReembolsadoCentavos,moneda,orderId,paymentId,sellerId,snapshotDigest')||!['pago_verificado','preparacion'].includes(orden.estado)||!orden.paymentId||e.prueba.orderId!==orden.id||e.prueba.snapshotDigest!==orden.snapshotDigest||e.prueba.sellerId!==orden.sellerId||e.prueba.paymentId!==orden.paymentId||e.prueba.moneda!==orden.moneda||e.prueba.importeReembolsadoCentavos!==orden.importeTotalCentavos)return null
  cambios={estado:'cancelado',atribucion:orden.atribucion==='comprobada'?'reversa_pendiente':'pendiente'};break
 default:return null
 }
 return {...orden,...cambios,revision:orden.revision+1,eventos:[...orden.eventos,{id:e.id,tipo:e.tipo,huella}]}
}

export function esCotizacionCliente(x:unknown):x is CotizacionCliente{
 if(!objeto(x))return false
 if(x.estado==='sin_configurar'||x.estado==='manual'||x.estado==='error')return Object.keys(x).sort().join(',')==='estado,mensaje'&&typeof x.mensaje==='string'&&x.mensaje.length<=200
 return x.estado==='cotizada'&&Object.keys(x).sort().join(',')==='estado,id,opciones,venceAt'&&uuid(x.id)&&typeof x.venceAt==='string'&&Number.isFinite(Date.parse(x.venceAt))&&Array.isArray(x.opciones)&&x.opciones.length>0&&x.opciones.length<=12&&x.opciones.every(opcionEnvioValida)&&new Set(x.opciones.map(o=>o.id)).size===x.opciones.length
}
