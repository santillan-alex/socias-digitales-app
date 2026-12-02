import 'server-only'
import { WHOP_EXPECTED_BUSINESS } from './whop-connection'
import { autorizarChequeoWhop, comprobarConexionWhop, leerAcotado } from './whop-connection-server'
import { leerMapaFisico, pedidosWhopHabilitados } from './whop-orders-server'
import { proyectarPedidoWhop } from './whop-orders'
import { observarPedidoManual, type ObservacionPedido } from './mujerblack-manual-envios'
type Env=Record<string,string|undefined>
export type LecturaPagoExacto={estado:'deshabilitado'|'denegado'|'sin_permiso'|'sin_configurar'|'sin_comprobar'|'requiere_revision'|'error'}|{estado:'verificado';observacion:ObservacionPedido}
const result=(estado:Exclude<LecturaPagoExacto['estado'],'verificado'>):LecturaPagoExacto=>({estado})
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null
export const pedidoExactoHabilitado=(env:Env)=>pedidosWhopHabilitados(env)&&env.SOCIAS_WHOP_EXACT_PAID_ORDER_READ_ENABLED==='true'
const validoId=(s:unknown):s is string=>typeof s==='string'&&/^pay_[A-Za-z0-9]{1,80}$/.test(s)
function ceroDinero(x:unknown):boolean{
 const m=obj(x)
 return !!m&&typeof m.amount==='string'&&/^0(?:\.0{1,6})?$/.test(m.amount)&&typeof m.currency==='string'&&/^[a-z]{3}$/.test(m.currency)&&typeof m.decimals==='number'&&Number.isInteger(m.decimals)&&m.decimals>=0&&m.decimals<=6
}
/** Only a private server coordinator may call this function. Gates remain off;
 * no route is exposed here. Official contract: GET /api/v1/payments/{id},
 * payment:basic:read, API 2026-12-01; no provider writes.
 */
export async function leerObservacionExactaWhop(paymentId:unknown,env:Env=process.env,transporte:typeof fetch=fetch,ahora=()=>Date.now(),autorizar:typeof autorizarChequeoWhop=autorizarChequeoWhop):Promise<LecturaPagoExacto>{
 if(!pedidoExactoHabilitado(env))return result('deshabilitado')
 if(!validoId(paymentId))return result('sin_comprobar')
 try{
  const auth=await autorizar()
  if(auth.status!==200)return result(auth.status===401||auth.status===403?'denegado':'error')
  const mapa=leerMapaFisico(env.SOCIAS_WHOP_PRODUCTOS_FISICOS)
  if(!mapa)return result('sin_configurar')
  const identidad=await comprobarConexionWhop(env,transporte)
  const token=env.WHOP_API_KEY
  if(identidad.estado!=='verificado'||identidad.cuenta?.id!==WHOP_EXPECTED_BUSINESS||!token)return result('sin_permiso')
  const url=new URL('https://api.whop.com/api/v1/payments/'+paymentId)
  const r=await transporte(url.href,{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+token,'Api-Version-Date':'2026-12-01',Accept:'application/json'}})
  if(!r.ok){void r.body?.cancel().catch(()=>{});return result(r.status===401||r.status===403?'sin_permiso':r.status===404?'sin_comprobar':'error')}
  if(r.redirected||r.url&&r.url!==url.href){void r.body?.cancel().catch(()=>{});return result('error')}
  const raw=obj(await leerAcotado(r))
  if(!raw||raw.id!==paymentId||raw.account_id!==WHOP_EXPECTED_BUSINESS)return result('sin_comprobar')
  const dto=proyectarPedidoWhop(raw,mapa)
  if(!dto||dto.paymentId!==paymentId||dto.paymentStatus!=='pagado'||dto.blocks.length)return result('requiere_revision')
  // Require explicit zero refund on both settlement and buyer-side representations.
  // Unknown is not zero; any payment/fulfillment ambiguity is administrative review.
  if(!ceroDinero(raw.refunded_amount)||!ceroDinero(raw.presentment_refunded_amount)||raw.refunded_at!==null||raw.auto_refunded!==false||raw.dispute_alerted_at!==null||raw.dispute_created_at!==null)return result('requiere_revision')
  // Official null shipment_id can mean insufficient scope, not proof of no shipment.
  // missing_tracking true positively confirms a paid shipping address and no shipment/full refund.
  if(raw.shipment_id!==null||raw.missing_tracking!==true)return result('requiere_revision')
  const now=ahora()
  if(!Number.isFinite(now))return result('error')
  const obs=observarPedidoManual(dto,new Date(now).toISOString(),now)
  return obs?{estado:'verificado',observacion:obs}:result('requiere_revision')
 }catch{return result('error')}
}
