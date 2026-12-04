import { PAQUETE_MOCHILA_FIXTURE,ORIGEN_ENVIO_PILOTO,iniciarOrdenEnvio,type OrdenEnvio,type OpcionEnvio,type PagoWhopVerificado,type AtribucionWhopVerificada,type ReembolsoWhopVerificado } from './envios-catalogo'
// Fictional identifiers and prices; never sent to any commercial service.
export const FIXTURE_ENVIO={origen:ORIGEN_ENVIO_PILOTO,destino:'2000',paquete:PAQUETE_MOCHILA_FIXTURE,opciones:[
 {id:'fixture-home',tipo:'domicilio',etiqueta:'Domicilio de prueba',importeCentavos:12500,moneda:'ARS'},
 {id:'fixture-branch',tipo:'sucursal',etiqueta:'Sucursal de prueba',importeCentavos:8000,moneda:'ARS',sucursalId:'fixture-branch'}
] satisfies OpcionEnvio[]}
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
export function ordenFixtureEnvio(opcion:OpcionEnvio):OrdenEnvio{
 if(!FIXTURE_ENVIO.opciones.some(o=>JSON.stringify(o)===JSON.stringify(opcion)))throw Error('Fixture inválido.')
 return iniciarOrdenEnvio({id:id(11),cotizacionId:id(12),snapshotDigest:'a'.repeat(64),productoId:id(13),productoVersion:1,ownerId:id(14),sellerId:'biz_fixture',whopProductId:'prod_fixture',whopVariantId:'plan_fixture',affiliateIdentityId:'user_fixture',checkoutReferencia:'checkout_fixture',moneda:'ARS',importeProductoCentavos:10000,importeEnvioCentavos:opcion.importeCentavos,importeTotalCentavos:10000+opcion.importeCentavos,entrega:opcion.tipo,opcionId:opcion.id,destinoPostal:FIXTURE_ENVIO.destino})
}
export function pagoFixture(o:OrdenEnvio):PagoWhopVerificado{return {orderId:o.id,snapshotDigest:o.snapshotDigest,sellerId:o.sellerId,productId:o.whopProductId,variantId:o.whopVariantId,checkoutReferencia:o.checkoutReferencia,paymentId:'payment_fixture',moneda:o.moneda,importeTotalCentavos:o.importeTotalCentavos,importeEnvioCentavos:o.importeEnvioCentavos}}
export function atribucionFixture(o:OrdenEnvio):AtribucionWhopVerificada{return {orderId:o.id,snapshotDigest:o.snapshotDigest,paymentId:o.paymentId??'payment_fixture',sellerId:o.sellerId,productId:o.whopProductId,affiliateIdentityId:o.affiliateIdentityId,commissionRef:'commission_fixture',moneda:'USD',importeComisionCentavos:123}}
export function reembolsoFixture(o:OrdenEnvio):ReembolsoWhopVerificado{return {orderId:o.id,snapshotDigest:o.snapshotDigest,paymentId:o.paymentId??'payment_fixture',sellerId:o.sellerId,moneda:o.moneda,importeReembolsadoCentavos:o.importeTotalCentavos}}
