import 'server-only'
import {createHash} from 'node:crypto'
import {WHOP_EXPECTED_BUSINESS} from './whop-connection'
import {createClient} from './supabase/server'
import {autorizarVentasReto,ventasRetoJson,type AuthVentasReto} from './reto-business-sales-server'
import {leerPedidoWhopPorId} from './whop-orders-server'
import {leerPagoWhopSinComisionInterna} from './reto-whop-sales-provider'
import {comisionInternaDto,validarDeclaracionComisionInterna,validarLiquidacionInterna,importePedidoComisionInterna,lineasComisionInterna,candidataComisionInterna,type CandidataComisionInterna,type ComisionInterna,type ComisionInternaAdmin} from './reto-comisiones-internas'
import {idReto} from './reto-catalogo'
import {esCuentaPrueba} from './test-accounts'
import {leerImagenAcotada,ImagenDemasiadoGrande} from './class-cover-server'

type Scope='admin'|'own'
const deny=(status:number)=>ventasRetoJson({error:status===400?'Revisá los datos de la declaración.':status===401?'Iniciá sesión nuevamente.':status===403?'Acceso no disponible.':status===409?'El pago o su atribución requiere revisión. No se registró otra comisión.':'No pudimos confirmar la declaración.'},status)
export const comisionesInternasHabilitadas=()=>process.env.SOCIAS_RETO_COMISION_INTERNA_ENABLED==='true'
async function authorize(scope:Scope):Promise<{auth:AuthVentasReto;session:string}|{error:Response}>{
 if(!comisionesInternasHabilitadas())return {error:deny(404)}
 const auth=await autorizarVentasReto(scope);if(auth.error)return {error:auth.error}
 if(auth.test||esCuentaPrueba(auth.user.id))return {error:deny(403)}
 try{const c=await createClient(),q=await c.auth.getClaims(),claims=q.data?.claims;if(q.error||claims?.sub!==auth.user.id||!idReto(claims.session_id))return {error:deny(401)};return {auth,session:claims.session_id}}catch{return {error:deny(503)}}
}
async function list(a:Extract<Awaited<ReturnType<typeof authorize>>,{auth:AuthVentasReto}>):Promise<(ComisionInterna|ComisionInternaAdmin)[]|null>{
 const {auth,session}=a,r=await auth.db.rpc('leer_reto_comisiones_internas_v2',{p_actor:auth.user.id,p_session:session,p_role:auth.admin?'admin':'alumna'},{count:'exact'}).limit(500)
 if(r.error||!Array.isArray(r.data)||r.count!==r.data.length)return null
 const out:(ComisionInterna|ComisionInternaAdmin)[]=[],ids=new Set<string>();for(const raw of r.data){const row=comisionInternaDto(raw,auth.admin,auth.user.id);if(!row||ids.has(row.id))return null;ids.add(row.id);out.push(row)}return out
}
export async function leerComisionesInternas(scope:Scope){
 const a=await authorize(scope);if('error' in a)return a.error
 try{const comisiones=await list(a);if(!comisiones)return deny(503)
 if(scope==='own')return ventasRetoJson({estado:'lista',comisiones})
 const r=await a.auth.db.rpc('leer_reto_comisiones_internas_candidatas',{p_actor:a.auth.user.id,p_session:a.session},{count:'exact'}).limit(500)
 if(r.error||!Array.isArray(r.data)||r.count!==r.data.length)return deny(503)
 const candidatas:CandidataComisionInterna[]=[],ids=new Set<string>(),aliases=new Set<string>()
 for(const x of r.data){const c=candidataComisionInterna(x);if(!c||ids.has(c.id)||aliases.has(c.alias)||esCuentaPrueba(c.id))return deny(503);ids.add(c.id);aliases.add(c.alias);candidatas.push(c)}
 return ventasRetoJson({estado:'lista',comisiones,candidatas})}catch{return deny(503)}
}
export async function declararComisionInterna(request:Request){
 const url=new URL(request.url);if(url.search||request.headers.get('origin')!==url.origin)return deny(403)
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return deny(415)
 const a=await authorize('admin');if('error' in a)return a.error
 let raw:unknown;try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,4096)))}catch(e){return deny(e instanceof ImagenDemasiadoGrande?413:400)}
 const x=validarDeclaracionComisionInterna(raw);if(!x||esCuentaPrueba(x.ownerId))return deny(400)
 try{
  const p=await leerPedidoWhopPorId(x.paymentId)
  if(p.estado!=='lista')return deny(p.estado==='no_comprobado'?409:503)
  if(importePedidoComisionInterna(p.pedido,x.paymentId)!==x.expectedGrossMinor)return deny(409)
  const identity=await a.auth.db.from('whop_single_affiliate_connections').select('owner_id,whop_user_id,seller_id,state').eq('owner_id',x.ownerId).maybeSingle()
  const binding=identity.data
  if(identity.error||binding?.owner_id!==x.ownerId||binding.seller_id!==WHOP_EXPECTED_BUSINESS||binding.state!=='revisada'||typeof binding.whop_user_id!=='string'||!/^user_[A-Za-z0-9]{1,80}$/.test(binding.whop_user_id))return deny(409)
  const proof=await leerPagoWhopSinComisionInterna(x.paymentId,binding.whop_user_id,x.expectedGrossMinor),lines=lineasComisionInterna(p.pedido.lines)
  if(!proof||!lines||proof.rateBps!==3000||(proof.providerGrossUSDMinor!==null&&(!Number.isSafeInteger(proof.providerGrossUSDMinor)||proof.providerGrossUSDMinor<1))||proof.paymentId!==x.paymentId||proof.grossMinor!==x.expectedGrossMinor||proof.paidAt!==new Date(p.pedido.paidAt).toISOString()||proof.updatedAt!==new Date(p.pedido.updatedAt).toISOString()||JSON.stringify(proof.lines)!==JSON.stringify(lines))return deny(409)
  const proofDigest=createHash('sha256').update(JSON.stringify(['multi_line_no_affiliate_fee',proof,x.ownerId,binding.whop_user_id])).digest('hex')
  const fresh=await authorize('admin');if('error' in fresh)return fresh.error
  if(fresh.auth.user.id!==a.auth.user.id||fresh.session!==a.session)return deny(403)
  const r=await fresh.auth.db.rpc('registrar_reto_comision_interna',{p_actor:fresh.auth.user.id,p_session:fresh.session,p_payment:x.paymentId,p_owner:x.ownerId,p_gross:x.expectedGrossMinor,p_rate:x.rateBps,p_paid_at:proof.paidAt,p_updated_at:proof.updatedAt,p_subject:binding.whop_user_id,p_line_count:lines.length,p_proof_digest:proofDigest,p_provider_gross_usd_minor:proof.providerGrossUSDMinor})
  // Read back only the exact saved record; no duplicate attempt on ambiguous write.
  if(r.error||!r.data||typeof r.data!=='object')return deny(503)
  const status=r.data.status;if(status==='denied')return deny(403);if(status==='invalid')return deny(400);if(status==='conflict'||status==='review')return deny(409)
  if((status!=='saved'&&status!=='existing')||!idReto(r.data.id))return deny(503)
  const rows=await list(fresh),saved=rows?.find(z=>z.id===r.data.id&&'paymentId' in z&&z.paymentId===x.paymentId&&z.ownerId===x.ownerId&&z.grossARSMinor===x.expectedGrossMinor&&z.providerGrossUSDMinor===proof.providerGrossUSDMinor&&z.rateBps===x.rateBps)
  return saved?ventasRetoJson({ok:true,comision:saved}):deny(503)
 }catch{return deny(503)}
}

/** Record an already completed transfer. Reads Whop order/evidence only; no
 * transfer API, fee mutation, native reward, sale or ranking write. */
export async function registrarLiquidacionInterna(request:Request){
 const url=new URL(request.url);if(url.search||request.headers.get('origin')!==url.origin)return deny(403)
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return deny(415)
 const a=await authorize('admin');if('error' in a)return a.error
 let raw:unknown;try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await leerImagenAcotada(request,4096)))}catch(e){return deny(e instanceof ImagenDemasiadoGrande?413:400)}
 const x=validarLiquidacionInterna(raw);if(!x||esCuentaPrueba(x.ownerId))return deny(400)
 try{
  const rows=await list(a),row=rows?.find((z):z is ComisionInternaAdmin=>'paymentId' in z&&z.id===x.commissionId&&z.paymentId===x.paymentId&&z.ownerId===x.ownerId)
  if(!rows)return deny(503);if(!row)return deny(409)
  const same=(z:ComisionInternaAdmin)=>z.liquidacion?.moneda===x.actualCurrency&&z.liquidacion.importeMinor===x.actualPaidMinor&&z.liquidacion.pagadaAt===x.actualPaidAt&&z.liquidacion.metodo===x.method&&z.liquidacion.evidencia===x.evidenceKind
  if(row.liquidacion)return same(row)?ventasRetoJson({ok:true,comision:row}):deny(409)
  if(row.estado!=='pendiente'||row.providerGrossUSDMinor!==null&&x.actualPaidMinor>row.providerGrossUSDMinor||Date.parse(x.actualPaidAt)<Math.floor(Date.parse(row.paidAt)/60000)*60000||Date.parse(x.actualPaidAt)>Date.now()+60000)return deny(409)
  const p=await leerPedidoWhopPorId(x.paymentId)
  if(p.estado!=='lista')return deny(p.estado==='no_comprobado'?409:503)
  if(importePedidoComisionInterna(p.pedido,x.paymentId)!==row.grossARSMinor||new Date(p.pedido.paidAt).toISOString()!==new Date(row.paidAt).toISOString())return deny(409)
  const identity=await a.auth.db.from('whop_single_affiliate_connections').select('owner_id,whop_user_id,seller_id,state').eq('owner_id',x.ownerId).maybeSingle(),binding=identity.data
  if(identity.error||binding?.owner_id!==x.ownerId||binding.seller_id!==WHOP_EXPECTED_BUSINESS||binding.state!=='revisada'||typeof binding.whop_user_id!=='string'||!/^user_[A-Za-z0-9]{1,80}$/.test(binding.whop_user_id))return deny(409)
  const proof=await leerPagoWhopSinComisionInterna(x.paymentId,binding.whop_user_id,row.grossARSMinor),lines=lineasComisionInterna(p.pedido.lines)
  if(!proof||!lines||proof.rateBps!==3000||(proof.providerGrossUSDMinor!==null&&(!Number.isSafeInteger(proof.providerGrossUSDMinor)||proof.providerGrossUSDMinor<1))||proof.paymentId!==x.paymentId||proof.grossMinor!==row.grossARSMinor||row.providerGrossUSDMinor!==null&&proof.providerGrossUSDMinor!==null&&row.providerGrossUSDMinor!==proof.providerGrossUSDMinor||proof.paidAt!==new Date(p.pedido.paidAt).toISOString()||proof.updatedAt!==new Date(p.pedido.updatedAt).toISOString()||JSON.stringify(proof.lines)!==JSON.stringify(lines))return deny(409)
  const fresh=await authorize('admin');if('error' in fresh)return fresh.error
  if(fresh.auth.user.id!==a.auth.user.id||fresh.session!==a.session)return deny(403)
  const r=await fresh.auth.db.rpc('registrar_reto_liquidacion_interna',{p_actor:fresh.auth.user.id,p_session:fresh.session,p_commission:x.commissionId,p_payment:x.paymentId,p_owner:x.ownerId,p_subject:binding.whop_user_id,p_currency:x.actualCurrency,p_actual_minor:x.actualPaidMinor,p_actual_paid_at:x.actualPaidAt,p_method:x.method,p_evidence:x.evidenceKind})
  if(r.error||!r.data||typeof r.data!=='object')return deny(503)
  const status=r.data.status;if(status==='denied')return deny(403);if(status==='invalid')return deny(400);if(status==='conflict'||status==='review')return deny(409)
  if((status!=='saved'&&status!=='existing')||r.data.id!==row.id)return deny(503)
  const latest=await list(fresh),saved=latest?.find((z):z is ComisionInternaAdmin=>'paymentId' in z&&z.id===x.commissionId&&z.paymentId===x.paymentId&&z.ownerId===x.ownerId)
  return saved&&saved.grossARSMinor===row.grossARSMinor&&saved.commissionARSMinor===row.commissionARSMinor&&same(saved)?ventasRetoJson({ok:true,comision:saved}):deny(503)
 }catch{return deny(503)}
}
