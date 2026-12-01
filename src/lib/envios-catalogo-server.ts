import 'server-only'
import { createHash } from 'node:crypto'
// This separate adapter will be reviewed with the actual persistence contract.
import { andreaniCotizadorDisponible,resolverContextoEnvioVerificado,cotizarAndreaniVerificado,type ContextoEnvioVerificado,type CotizacionAndreaniVerificada } from './andreani-cotizador-server'
import { entradaCotizacionEnvio,opcionEnvioValida,paqueteEnvioValido,SIN_COTIZACION,ORIGEN_ENVIO_PILOTO,type CotizacionCliente,type EntradaCotizacion,type OpcionEnvio,type OrdenSinPago,type PaqueteEnvio } from './envios-catalogo'
const SELLER_MUJERBLACK='biz_wCQ2aqZn3wJXuV'
export const HEADERS_ENVIO={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
type ReservaCotizacion={id:string;venceAt:string;opciones:OpcionEnvio[]}
// No write exposed yet: future service-only RPC stores immutable quote + buyer
// scope and products revision. A successful quote must be persisted before use.
async function reservarCotizacionVerificada(_ctx:ContextoEnvioVerificado,_e:EntradaCotizacion,_q:CotizacionAndreaniVerificada):Promise<ReservaCotizacion|null>{void _ctx;void _e;void _q;return null}
function cotizacionValida(ctx:ContextoEnvioVerificado,e:EntradaCotizacion,x:CotizacionAndreaniVerificada|null){
 if(!x||x.origenPostal!==ctx.origenPostal||x.destinoPostal!==e.destinoPostal||typeof x.evidenciaProveedor!=='string'||!x.evidenciaProveedor||x.evidenciaProveedor.length>256||!Array.isArray(x.opciones)||!x.opciones.length||x.opciones.length>12||!x.opciones.every(opcionEnvioValida)||new Set(x.opciones.map(o=>o.id)).size!==x.opciones.length)return false
 const vence=Date.parse(x.venceAt);return Number.isFinite(vence)&&vence>Date.now()&&vence<=Date.now()+30*60_000
}
export async function cotizarEnvioCliente(input:unknown):Promise<{status:number;cotizacion:CotizacionCliente}>{
 const e=entradaCotizacionEnvio(input)
 if(!e)return {status:400,cotizacion:{estado:'error',mensaje:'Revisá el producto y código postal.'}}
 if(process.env.SOCIAS_ENVIOS_HABILITADO!=='true'||process.env.VERCEL_ENV!=='production'||!andreaniCotizadorDisponible())return {status:503,cotizacion:SIN_COTIZACION}
 try{
  const ctx=await resolverContextoEnvioVerificado(e)
  if(!ctx||ctx.productoId!==e.productoId||ctx.alias!==e.catalogo||ctx.sellerId!==SELLER_MUJERBLACK||ctx.origenPostal!==ORIGEN_ENVIO_PILOTO||ctx.moneda!=='ARS'||!paqueteEnvioValido(ctx.paquete)||!Number.isSafeInteger(ctx.valorDeclaradoCentavos)||ctx.valorDeclaradoCentavos<=0)return {status:503,cotizacion:SIN_COTIZACION}
  const q=await cotizarAndreaniVerificado(ctx,e.destinoPostal)
  if(!q||!cotizacionValida(ctx,e,q))return {status:503,cotizacion:SIN_COTIZACION}
  const reserva=await reservarCotizacionVerificada(ctx,e,q)
  if(!reserva)return {status:503,cotizacion:SIN_COTIZACION}
  return {status:200,cotizacion:{estado:'cotizada',id:reserva.id,venceAt:reserva.venceAt,opciones:reserva.opciones}}
 }catch{return {status:503,cotizacion:SIN_COTIZACION}}
}
// When an official checkout metadata contract is confirmed, hash only a
// canonical server-owned snapshot. A browser return or affiliate code never
// verifies payment. Never pass buyer address/contact or private tokens.
type SnapshotEnvio=Omit<OrdenSinPago,'snapshotDigest'|'checkoutReferencia'>&{alias:string;origenPostal:string;paquete:PaqueteEnvio;venceAt:string;buyerScopeDigest:string}
export function huellaSnapshotEnvio(s:SnapshotEnvio):string{
 const uuid=(x:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x)
 const opaque=(x:string)=>/^[A-Za-z0-9_-]{3,128}$/.test(x)
 if(![s.id,s.cotizacionId,s.productoId,s.ownerId].every(uuid)||!Number.isSafeInteger(s.productoVersion)||s.productoVersion<1||s.sellerId!==SELLER_MUJERBLACK
 ||![s.whopProductId,s.whopVariantId,s.affiliateIdentityId,s.opcionId].every(opaque)||!s.whopProductId.startsWith('prod_')||!s.affiliateIdentityId.startsWith('user_')
 ||s.origenPostal!==ORIGEN_ENVIO_PILOTO||!paqueteEnvioValido(s.paquete)||!/^\d{4}$|^[A-Z]\d{4}[A-Z]{3}$/.test(s.destinoPostal)||!/^[a-f0-9]{64}$/.test(s.buyerScopeDigest)
 ||!/^[a-z]+(?:-[a-z]+)*$/.test(s.alias)||s.alias.length<3||s.alias.length>32||!Number.isFinite(Date.parse(s.venceAt))
 ||s.moneda!=='ARS'||![s.importeProductoCentavos,s.importeEnvioCentavos,s.importeTotalCentavos].every(x=>Number.isSafeInteger(x)&&x>=0)||s.importeProductoCentavos+s.importeEnvioCentavos!==s.importeTotalCentavos||s.entrega!=='domicilio'&&s.entrega!=='sucursal')throw Error('Snapshot no válido.')
 const p=s.paquete
 return createHash('sha256').update(JSON.stringify(['socias-shipping-v1',s.id,s.cotizacionId,s.productoId,s.productoVersion,s.ownerId,s.alias,s.sellerId,s.whopProductId,s.whopVariantId,s.affiliateIdentityId,s.buyerScopeDigest,s.origenPostal,s.destinoPostal,p.largoCm,p.anchoCm,p.altoCm,p.pesoGramos,s.entrega,s.opcionId,s.moneda,s.importeProductoCentavos,s.importeEnvioCentavos,s.importeTotalCentavos,s.venceAt])).digest('hex')
}
