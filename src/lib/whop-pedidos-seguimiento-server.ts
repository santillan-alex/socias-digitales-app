import 'server-only'
import {createClient} from './supabase/server'
import {createAdminClient,isAdminSupabaseConfigured} from './supabase/admin'
import {leerMiAfiliacionReto} from './reto-affiliate-gate-server'
import {retoExperienciaNuevaPara} from './reto-experience'
import {esCuentaPrueba} from './test-accounts'
import {idReto} from './reto-catalogo'
import {pedidosWhopHabilitados,leerMapaFisicoActual,leerPedidoWhopPorId} from './whop-orders-server'
import {estadoSeguimientoPedido,whopPaymentId,seguimientoPedidoInput,enlacePagoEnvioValido,type SeguimientoPedido,type SeguimientoPedidoAdmin,type PedidoSeguimientoAdminHistorico,type PedidoSeguimientoAfiliada} from './whop-pedidos-seguimiento'
import type {OrderDto} from './whop-orders'
type Env=Record<string,string|undefined>
export const seguimientoPedidosHabilitado=(env:Env=process.env)=>pedidosWhopHabilitados(env)&&env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_ENABLED==='true'&&env.SOCIAS_WHOP_PEDIDOS_SEGUIMIENTO_SCHEMA_READY==='true'
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const texto=(x:unknown,max:number):string|null=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=max&&!/[\u0000-\u001f\u007f-\u009f]/.test(x)?x:null
const fecha=(x:unknown):x is string=>typeof x==='string'&&x.length<=50&&/^\d{4}-\d\d-\d\d(?:T|$)/.test(x)&&Number.isFinite(Date.parse(x))
const telefono=(x:unknown):string|null=>typeof x==='string'&&/^\+?[0-9(][0-9 ().-]*$/.test(x)&&x.length>=8&&x.length<=40&&x.replace(/\D/g,'').length>=8&&x.replace(/\D/g,'').length<=15?x:null
const internal=new Set(['prod_ocZucfjy5TLeg','prod_ufavRQrOYmJtU','prod_CVDSrvtvYOYRs','prod_D3PDJodboUoiV','prod_hv5UZJkjKHjYu','prod_uzYf4BbPX5Ncg'])
type Auth={status:200;actor:string;session:string;db:ReturnType<typeof createAdminClient>}|{status:401|403|404|503}
async function authorize(role:'admin'|'alumna',testReadUnavailable=false):Promise<Auth>{
 if(!seguimientoPedidosHabilitado())return {status:404}
 try{
  const c=await createClient(),a=await c.auth.getUser(),u=a.data.user
  if(a.error||!u||u.is_anonymous||!u.email||!u.email_confirmed_at||!idReto(u.id))return {status:401}
  const p=await c.from('perfiles').select('id,rol,estado').eq('id',u.id).maybeSingle()
  if(p.error||p.data?.id!==u.id)return {status:503}
  if(p.data.rol!==role||p.data.estado!=='activa')return {status:403}
  // The test ledger never creates real fulfillment. Hide its student-only
  // read panel without granting access; writes and all other gates stay denied.
  if(role==='alumna'&&esCuentaPrueba(u.id))return {status:testReadUnavailable?404:403}
  if(role==='alumna'&&(!retoExperienciaNuevaPara(u.id)||(await leerMiAfiliacionReto()).estado!=='verificada'))return {status:403}
  const q=await c.auth.getClaims(),claims=q.data?.claims
  if(q.error||claims?.sub!==u.id||!idReto(claims.session_id))return {status:401}
  if(!isAdminSupabaseConfigured())return {status:503}
  return {status:200,actor:u.id,session:claims.session_id,db:createAdminClient()}
 }catch{return {status:503}}
}
const pairs=(p:OrderDto)=>[...new Set(p.lines.map(x=>x.productId+':'+x.variantId))].sort()
function eligible(p:OrderDto){
 return p.paymentStatus==='pagado'&&!p.blocks.some(x=>['payment_review','refund_review','items_review'].includes(x))&&p.lines.length>0&&!p.lines.some(x=>internal.has(x.productId))
}
function parsedState(x:Record<string,unknown>,id:unknown):SeguimientoPedido|null{
 if(typeof id!=='string'||!estadoSeguimientoPedido(x.estado)||typeof x.revision!=='number'||!Number.isSafeInteger(x.revision)||x.revision<0||x.revision>999999999||x.revision===0&&(x.actualizado_at!==null||x.estado!=='recibido')||x.revision>0&&!fecha(x.actualizado_at))return null
 if(x.enlace_pago_envio!==null&&(x.estado!=='envio_pago_pendiente'||!enlacePagoEnvioValido(x.enlace_pago_envio)))return null
 return {id,estado:x.estado,revision:x.revision,actualizadoAt:x.actualizado_at as string|null,enlacePagoEnvio:x.enlace_pago_envio as string|null}
}
function adminRow(x:unknown):{base:SeguimientoPedidoAdmin;fecha:string|null;producto:{titulo:string|null}}|null{
 if(!obj(x)||!whopPaymentId(x.payment_id)||typeof x.bloqueado!=='boolean'||x.fecha!==null&&!fecha(x.fecha))return null
 const base=parsedState(x,x.payment_id),nombre=x.afiliada_nombre===null?null:texto(x.afiliada_nombre,120),wa=x.afiliada_whatsapp===null?null:telefono(x.afiliada_whatsapp),titulo=x.producto_titulo===null?null:texto(x.producto_titulo,160)
 if(!base||x.afiliada_nombre!==null&&!nombre||x.afiliada_whatsapp!==null&&!wa||!nombre&&wa||x.producto_titulo!==null&&!titulo)return null
 return {base:{...base,enlacePagoEnvio:x.bloqueado?null:base.enlacePagoEnvio,editable:!x.bloqueado,afiliada:nombre?{nombre,whatsapp:wa}:null},fecha:x.fecha as string|null,producto:{titulo}}
}
const failed=(status:number)=>({status,error:status===401?'Iniciá sesión nuevamente.':status===403?'Acceso no disponible.':status===404?'Seguimiento no habilitado.':'No pudimos comprobar los pedidos.'})
const adminArgs=(a:Extract<Auth,{status:200}>,orders:unknown)=>({p_actor:a.actor,p_session:a.session,p_orders:orders})
/** Admin recent projection accepts only trusted, sanitized provider orders from
 * the current server-side listing; not browser-supplied payment objects. */
export async function agregarSeguimientoPedidosAdmin(pedidos:OrderDto[]):Promise<{estado:'lista'|'deshabilitado'|'error';pedidos:OrderDto[]}>{
 if(!seguimientoPedidosHabilitado())return {estado:'deshabilitado',pedidos}
 if(!pedidos.length)return {estado:'lista',pedidos}
 if(pedidos.length>60||new Set(pedidos.map(p=>p.paymentId)).size!==pedidos.length)return {estado:'error',pedidos}
 const a=await authorize('admin');if(a.status!==200)return {estado:'error',pedidos}
 try{
  const r=await a.db.rpc('leer_reto_pedidos_seguimiento_admin',adminArgs(a,pedidos.map(p=>({payment_id:p.paymentId,pairs:pairs(p)}))))
  if(r.error||!Array.isArray(r.data)||r.data.length!==pedidos.length)return {estado:'error',pedidos}
  const rows=new Map<string,SeguimientoPedidoAdmin>()
  for(const raw of r.data){const v=adminRow(raw);if(!v||rows.has(v.base.id)||!pedidos.some(p=>p.paymentId===v.base.id))return {estado:'error',pedidos};rows.set(v.base.id,v.base)}
  return {estado:'lista',pedidos:pedidos.map(p=>{const row=rows.get(p.paymentId)!;return {...p,seguimiento:{...row,editable:row.editable&&eligible(p),afiliada:eligible(p)?row.afiliada:null,enlacePagoEnvio:row.editable&&eligible(p)?row.enlacePagoEnvio:null}}})}
 }catch{return {estado:'error',pedidos}}
}
export async function leerHistorialSeguimientoAdmin():Promise<{status:200;estado:'lista';pedidos:PedidoSeguimientoAdminHistorico[]}|{status:number;error:string}>{
 const a=await authorize('admin');if(a.status!==200)return failed(a.status)
 try{
  const r=await a.db.rpc('leer_reto_pedidos_seguimiento_admin',adminArgs(a,null))
  if(r.error||!Array.isArray(r.data)||r.data.length>500)return failed(503)
  const out:PedidoSeguimientoAdminHistorico[]=[],seen=new Set<string>()
  for(const raw of r.data){const v=adminRow(raw);if(!v||!v.fecha||v.base.revision===0||seen.has(v.base.id))return failed(503);seen.add(v.base.id);out.push({...v.base,fecha:v.fecha,producto:v.producto})}
  return {status:200,estado:'lista',pedidos:out}
 }catch{return failed(503)}
}
export async function guardarSeguimientoPedidoAdmin(raw:unknown){
 const input=seguimientoPedidoInput(raw);if(!input)return {status:400,error:'Revisá el estado del pedido.'}
 const a=await authorize('admin');if(a.status!==200)return failed(a.status)
 try{
  const p=await leerPedidoWhopPorId(input.id)
  if(p.estado!=='lista')return p.estado==='no_comprobado'?{status:409,error:'No pudimos comprobar el pago físico. Revisalo en Whop.'}:failed(503)
  if(p.pedido.paymentId!==input.id||!eligible(p.pedido)||((input.estado==='enviado'||input.estado==='en_camino')&&p.pedido.blocks.some(x=>x==='destination_missing'||x==='destination_unsupported'||x==='contact_missing')))return {status:409,error:'El pago, los artículos o el destino requieren revisión. No se guardó el estado.'}
  const r=await a.db.rpc('guardar_reto_pedido_seguimiento',{p_actor:a.actor,p_session:a.session,p_payment:input.id,p_expected:input.revision,p_estado:input.estado,p_paid_at:p.pedido.paidAt,p_pairs:pairs(p.pedido),p_link_supplied:Object.hasOwn(input,'enlacePagoEnvio'),p_enlace:input.enlacePagoEnvio??null})
  if(r.error||!obj(r.data))return failed(503)
  if(r.data.status==='denied')return failed(403)
  if(r.data.status==='stale'||r.data.status==='review')return {status:409,error:r.data.status==='stale'?'El estado cambió. Actualizá antes de guardar.':'El pedido requiere revisión. No se guardó el estado.'}
  if(r.data.status==='invalid')return {status:400,error:'Revisá el estado del pedido.'}
  if(r.data.status!=='saved'||r.data.id!==input.id||r.data.estado!==input.estado||r.data.revision!==input.revision+1||!fecha(r.data.actualizadoAt)||r.data.enlacePagoEnvio!==null&&(input.estado!=='envio_pago_pendiente'||!enlacePagoEnvioValido(r.data.enlacePagoEnvio))||Object.hasOwn(input,'enlacePagoEnvio')&&r.data.enlacePagoEnvio!==input.enlacePagoEnvio)return failed(503)
  return {status:200,seguimiento:{id:input.id,estado:input.estado,revision:input.revision+1,actualizadoAt:r.data.actualizadoAt,enlacePagoEnvio:r.data.enlacePagoEnvio as string|null}}
 }catch{return failed(503)}
}
export async function leerMisPedidosSeguimiento():Promise<{status:200;estado:'lista';pedidos:PedidoSeguimientoAfiliada[]}|{status:number;error:string}>{
 const a=await authorize('alumna',true);if(a.status!==200)return failed(a.status)
 const mapa=await leerMapaFisicoActual(process.env,a.db);if(!mapa)return failed(503)
 try{
  const r=await a.db.rpc('leer_reto_mis_pedidos',{p_actor:a.actor,p_session:a.session,p_pairs:mapa.map(p=>p.productId+':'+p.variantId).sort()})
  if(r.error||!Array.isArray(r.data)||r.data.length>500)return failed(r.error?.code==='42501'?403:503)
  const out:PedidoSeguimientoAfiliada[]=[],seen=new Set<string>()
  for(const raw of r.data){if(!obj(raw)||!idReto(raw.id)||typeof raw.fecha!=='string'||!/^2026-12-\d{2}$/.test(raw.fecha)||!fecha(raw.fecha)||seen.has(raw.id))return failed(503)
   const base=parsedState(raw,raw.id),title=raw.producto_titulo===null?null:texto(raw.producto_titulo,160)
   if(!base||raw.producto_titulo!==null&&!title)return failed(503)
   seen.add(raw.id);out.push({...base,fecha:raw.fecha,producto:{titulo:title}})
  }
  // Recheck own confirmed and active affiliation after the private read.
  const again=await authorize('alumna')
  if(again.status!==200||again.actor!==a.actor||again.session!==a.session)return failed(403)
  return {status:200,estado:'lista',pedidos:out}
 }catch{return failed(503)}
}

/** Explicit report from the same attributed affiliate, never a payment
 * confirmation or carrier instruction. The only write is one state CAS. */
export async function informarPagoEnvioAfiliada(raw:unknown){
 if(!obj(raw)||Object.keys(raw).sort().join(',')!=='id,revision'||!idReto(raw.id)||typeof raw.revision!=='number'||!Number.isInteger(raw.revision)||raw.revision<1||raw.revision>999999998)return {status:400,error:'Solicitud no válida.'}
 const a=await authorize('alumna');if(a.status!==200)return failed(a.status)
 try{
  const r=await a.db.rpc('informar_reto_pago_envio',{p_actor:a.actor,p_session:a.session,p_sale_id:raw.id,p_expected:raw.revision})
  if(r.error||!obj(r.data))return failed(503)
  if(r.data.status==='denied')return failed(403)
  if(r.data.status==='stale'||r.data.status==='review')return {status:409,error:'No pudimos comprobar este pedido o su estado cambió. Actualizá antes de volver a informar.'}
  if(r.data.status==='invalid')return {status:400,error:'Solicitud no válida.'}
  if(r.data.status!=='saved'||r.data.id!==raw.id||r.data.estado!=='envio_pago_informado'||r.data.revision!==raw.revision+1||!fecha(r.data.actualizadoAt)||r.data.enlacePagoEnvio!==null)return failed(503)
  return {status:200,seguimiento:{id:raw.id,estado:'envio_pago_informado' as const,revision:raw.revision+1,actualizadoAt:r.data.actualizadoAt,enlacePagoEnvio:null}}
 }catch{return failed(503)}
}
