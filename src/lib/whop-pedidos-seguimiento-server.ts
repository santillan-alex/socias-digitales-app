import 'server-only'
import {createHash} from 'node:crypto'
import {normalizarPruebaUsd} from './ranking-usd-server'
import {datosEnvioVacios,validarDatosEnvio,envioResumen,textoEnvio,cpEnvio,emailEnvio,telefonoEnvio,modalidadEnvio,type DatosEnvio,type EnvioPedido} from './whop-envio-datos'
import {normalizarComprobanteEnvio,keyEnvioV3,digestEnvio,MAX_COMPROBANTE_ENVIO,type ArchivoEnvio,type ComprobanteNormalizado} from './whop-envio-proof-server'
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
export const datosEnvioHabilitados=(env:Env=process.env)=>seguimientoPedidosHabilitado(env)&&env.SOCIAS_WHOP_PEDIDOS_DATOS_ENVIO_ENABLED!=='false'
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
function mostrarAfiliada(p:OrderDto){return p.paymentStatus==='pagado'&&!p.blocks.some(x=>x==='payment_review'||x==='refund_review')&&p.lines.length>0&&!p.lines.some(x=>internal.has(x.productId))}
function eligible(p:OrderDto){
 return p.paymentStatus==='pagado'&&!p.blocks.some(x=>['payment_review','refund_review','items_review'].includes(x))&&p.lines.length>0&&!p.lines.some(x=>internal.has(x.productId))
}
function resumenEnvio(x:Record<string,unknown>,revision:number):EnvioPedido|null{
 if(typeof x.envio_revision!=='number'||!Number.isSafeInteger(x.envio_revision)||x.envio_revision<0||x.envio_revision>revision||typeof x.envio_cubierto!=='boolean'||(x.envio_revision===0?x.envio_origen!==null:x.envio_origen!=='manual'&&x.envio_origen!=='mixto'))return null
 const modalidad=x.envio_modalidad
 if(modalidad!==null&&!modalidadEnvio(modalidad))return null
 if(modalidad==='vendedora'&&(x.envio_revision!==0||x.envio_cubierto!==false))return null
 return envioResumen(x.envio_revision,x.envio_origen as 'manual'|'mixto'|null,x.envio_cubierto,modalidad)
}
function parsedState(x:Record<string,unknown>,id:unknown):SeguimientoPedido|null{
 if(typeof x.comprobante_disponible!=='boolean'||typeof id!=='string'||!estadoSeguimientoPedido(x.estado)||typeof x.revision!=='number'||!Number.isSafeInteger(x.revision)||x.revision<0||x.revision>999999999||x.revision===0&&(x.actualizado_at!==null||x.estado!=='recibido')||x.revision>0&&!fecha(x.actualizado_at))return null
 if(x.enlace_pago_envio!==null&&(x.estado!=='envio_pago_pendiente'||!enlacePagoEnvioValido(x.enlace_pago_envio)))return null
 const envio=Object.hasOwn(x,'envio_revision')?resumenEnvio(x,x.revision):undefined
 if(envio===null||envio?.modalidad==='vendedora'&&(x.comprobante_disponible||x.enlace_pago_envio!==null||x.estado==='envio_pago_informado'||x.estado==='envio_pago_pendiente'))return null
 return {id,estado:x.estado,revision:x.revision,actualizadoAt:x.actualizado_at as string|null,enlacePagoEnvio:x.enlace_pago_envio as string|null,comprobanteDisponible:x.comprobante_disponible,...(envio?{envio}:{})}
}
function adminRow(x:unknown):{base:SeguimientoPedidoAdmin;fecha:string|null;producto:{titulo:string|null}}|null{
 if(!obj(x)||!whopPaymentId(x.payment_id)||typeof x.bloqueado!=='boolean'||typeof x.comprobante_revisado!=='boolean'||x.comprobante_revisado&&!x.comprobante_disponible||x.fecha!==null&&!fecha(x.fecha))return null
 const base=parsedState(x,x.payment_id),nombre=x.afiliada_nombre===null?null:texto(x.afiliada_nombre,120),wa=x.afiliada_whatsapp===null?null:telefono(x.afiliada_whatsapp),titulo=x.producto_titulo===null?null:texto(x.producto_titulo,160)
 if(!base||x.afiliada_nombre!==null&&!nombre||x.afiliada_whatsapp!==null&&!wa||!nombre&&wa||x.producto_titulo!==null&&!titulo)return null
 return {base:{...base,enlacePagoEnvio:x.bloqueado?null:base.enlacePagoEnvio,editable:!x.bloqueado,comprobanteRevisado:x.comprobante_revisado,afiliada:nombre?{nombre,whatsapp:wa}:null},fecha:x.fecha as string|null,producto:{titulo}}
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
  const r=await a.db.rpc(datosEnvioHabilitados()?'leer_reto_pedidos_seguimiento_admin_v4':'leer_reto_pedidos_seguimiento_admin_v2',adminArgs(a,pedidos.map(p=>({payment_id:p.paymentId,pairs:pairs(p)}))))
  if(r.error||!Array.isArray(r.data)||r.data.length!==pedidos.length)return {estado:'error',pedidos}
  const rows=new Map<string,SeguimientoPedidoAdmin>()
  for(const raw of r.data){const v=adminRow(raw);if(!v||rows.has(v.base.id)||!pedidos.some(p=>p.paymentId===v.base.id))return {estado:'error',pedidos};rows.set(v.base.id,v.base)}
  return {estado:'lista',pedidos:pedidos.map(p=>{const row=rows.get(p.paymentId)!;return {...p,seguimiento:{...row,editable:row.editable&&eligible(p),afiliada:mostrarAfiliada(p)?row.afiliada:null,enlacePagoEnvio:row.editable&&eligible(p)?row.enlacePagoEnvio:null}}})}
 }catch{return {estado:'error',pedidos}}
}
export async function leerHistorialSeguimientoAdmin():Promise<{status:200;estado:'lista';pedidos:PedidoSeguimientoAdminHistorico[]}|{status:number;error:string}>{
 const a=await authorize('admin');if(a.status!==200)return failed(a.status)
 try{
  const r=await a.db.rpc(datosEnvioHabilitados()?'leer_reto_pedidos_seguimiento_admin_v4':'leer_reto_pedidos_seguimiento_admin_v2',adminArgs(a,null))
  if(r.error||!Array.isArray(r.data)||r.data.length>500)return failed(503)
  const out:PedidoSeguimientoAdminHistorico[]=[],seen=new Set<string>()
  for(const raw of r.data){const v=adminRow(raw);if(!v||!v.fecha||v.base.revision===0||seen.has(v.base.id))return failed(503);seen.add(v.base.id);out.push({...v.base,fecha:v.fecha,producto:v.producto})}
  return {status:200,estado:'lista',pedidos:out}
 }catch{return failed(503)}
}
export async function guardarSeguimientoPedidoAdmin(raw:unknown,prueba?:ArchivoEnvio){
 if(datosEnvioHabilitados())return guardarEnvioV3Admin(raw,prueba)
 if(prueba||obj(raw)&&(Object.hasOwn(raw,'datosEnvio')||Object.hasOwn(raw,'envioCubierto')))return failed(404)
 const input=seguimientoPedidoInput(raw);if(!input)return {status:400,error:'Revisá el estado del pedido.'}
 const a=await authorize('admin');if(a.status!==200)return failed(a.status)
 try{
  const p=await leerPedidoWhopPorId(input.id)
  if(p.estado!=='lista')return p.estado==='no_comprobado'?{status:409,error:'No pudimos comprobar el pago físico. Revisalo en Whop.'}:failed(503)
  if(p.pedido.paymentId!==input.id||!eligible(p.pedido)||((input.estado==='enviado'||input.estado==='en_camino')&&p.pedido.blocks.some(x=>x==='destination_missing'||x==='destination_unsupported'||x==='contact_missing')))return {status:409,error:'El pago, los artículos o el destino requieren revisión. No se guardó el estado.'}
  const r=await a.db.rpc('guardar_reto_pedido_seguimiento_v2',{p_actor:a.actor,p_session:a.session,p_payment:input.id,p_expected:input.revision,p_estado:input.estado,p_paid_at:p.pedido.paidAt,p_pairs:pairs(p.pedido),p_link_supplied:Object.hasOwn(input,'enlacePagoEnvio'),p_enlace:input.enlacePagoEnvio??null,p_reviewed:input.comprobanteRevisado===true})
  if(r.error||!obj(r.data))return failed(503)
  if(r.data.status==='denied')return failed(403)
  if(r.data.status==='stale'||r.data.status==='review')return {status:409,error:r.data.status==='stale'?'El estado cambió. Actualizá antes de guardar.':'El pedido requiere revisión. No se guardó el estado.'}
  if(r.data.status==='invalid')return {status:400,error:'Revisá el estado del pedido.'}
  if(r.data.status!=='saved'||r.data.id!==input.id||r.data.estado!==input.estado||r.data.revision!==input.revision+1||typeof r.data.comprobanteDisponible!=='boolean'||typeof r.data.comprobanteRevisado!=='boolean'||r.data.comprobanteRevisado&&!r.data.comprobanteDisponible||input.comprobanteRevisado===true&&r.data.comprobanteRevisado!==true||!fecha(r.data.actualizadoAt)||r.data.enlacePagoEnvio!==null&&(input.estado!=='envio_pago_pendiente'||!enlacePagoEnvioValido(r.data.enlacePagoEnvio))||Object.hasOwn(input,'enlacePagoEnvio')&&r.data.enlacePagoEnvio!==input.enlacePagoEnvio)return failed(503)
  return {status:200,seguimiento:{id:input.id,estado:input.estado,revision:input.revision+1,actualizadoAt:r.data.actualizadoAt,enlacePagoEnvio:r.data.enlacePagoEnvio as string|null,comprobanteDisponible:r.data.comprobanteDisponible,comprobanteRevisado:r.data.comprobanteRevisado}}
 }catch{return failed(503)}
}
export async function leerMisPedidosSeguimiento():Promise<{status:200;estado:'lista';pedidos:PedidoSeguimientoAfiliada[]}|{status:number;error:string}>{
 const a=await authorize('alumna',true);if(a.status!==200)return failed(a.status)
 const mapa=await leerMapaFisicoActual(process.env,a.db);if(!mapa)return failed(503)
 try{
  const r=await a.db.rpc(datosEnvioHabilitados()?'leer_reto_mis_pedidos_v4':'leer_reto_mis_pedidos_v2',{p_actor:a.actor,p_session:a.session,p_pairs:mapa.map(p=>p.productId+':'+p.variantId).sort()})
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

const bucketComprobanteEnvio='reto-envio-comprobantes'
const keyEnvio=(owner:string,sale:string,revision:number,digest:string)=>owner+'/'+sale+'/'+revision+'/'+digest+'.webp'
const sameAuth=(a:Extract<Auth,{status:200}>,b:Auth)=>b.status===200&&a.actor===b.actor&&a.session===b.session
const estadoEnvioError=(status:string)=>status==='denied'?failed(403):status==='invalid'?{status:400,error:'Solicitud no válida.'}:status==='stale'||status==='review'?{status:409,error:'No pudimos comprobar este pedido o su estado cambió. Actualizá antes de volver a informar.'}:failed(503)
type PruebaEnvio=ArchivoEnvio
/** Explicit report for the actor's exact approved physical sale, never a
 * payment confirmation, ledger operation or carrier instruction. */
export async function informarPagoEnvioAfiliada(raw:unknown,prueba?:PruebaEnvio){
 if(datosEnvioHabilitados()){
  if(obj(raw)&&Object.hasOwn(raw,'modalidad'))return prueba?{status:400,error:'Revisá la modalidad del envío.'}:elegirModalidadAfiliada(raw)
  return guardarEnvioV3Alumna(raw,prueba)
 }
 if(obj(raw)&&Object.hasOwn(raw,'datosEnvio'))return failed(404)
 if(!obj(raw)||Object.keys(raw).sort().join(',')!=='id,revision'||!idReto(raw.id)||typeof raw.revision!=='number'||!Number.isInteger(raw.revision)||raw.revision<0||raw.revision>999999998||!prueba||!prueba.bytes.length||prueba.bytes.length>MAX_COMPROBANTE_ENVIO||!['image/jpeg','image/png','image/webp'].includes(prueba.mime))return {status:400,error:'Adjuntá un comprobante JPG, PNG o WebP de hasta 3 MB.'}
 const a=await authorize('alumna');if(a.status!==200)return failed(a.status)
 try{
  const target=await a.db.rpc('leer_reto_envio_pago_target',{p_actor:a.actor,p_session:a.session,p_sale_id:raw.id,p_expected:raw.revision})
  if(target.error||!obj(target.data))return failed(503)
  const d=target.data
  if(d.status!=='ready')return estadoEnvioError(String(d.status))
  if(Object.keys(d).sort().join(',')!=='existing_digest,pair,payment_id,status'||!whopPaymentId(d.payment_id)||typeof d.pair!=='string'||!/^prod_[A-Za-z0-9]{1,80}:plan_[A-Za-z0-9]{1,80}$/.test(d.pair)||d.existing_digest!==null&&!digestEnvio(d.existing_digest))return failed(503)
  const order=await leerPedidoWhopPorId(d.payment_id)
  if(order.estado!=='lista')return order.estado==='no_comprobado'?estadoEnvioError('review'):failed(503)
  const exactPairs=pairs(order.pedido)
  if(order.pedido.paymentId!==d.payment_id||!eligible(order.pedido)||!exactPairs.includes(d.pair))return estadoEnvioError('review')
  let normalized:Buffer
  try{normalized=await normalizarPruebaUsd(prueba.bytes,prueba.mime)}catch{return {status:422,error:'Usá un comprobante JPG, PNG o WebP legible de hasta 3 MB.'}}
  if(!normalized.length||normalized.length>MAX_COMPROBANTE_ENVIO)return {status:422,error:'Revisá el tamaño del comprobante.'}
  const digest=createHash('sha256').update(normalized).digest('hex'),key=keyEnvio(a.actor,raw.id,raw.revision+1,digest)
  if(d.existing_digest!==null&&d.existing_digest!==digest)return estadoEnvioError('stale')
  const fresh=await authorize('alumna');if(!sameAuth(a,fresh))return failed(403)
  const upload=await a.db.storage.from(bucketComprobanteEnvio).upload(key,normalized,{contentType:'image/webp',cacheControl:'0',upsert:false})
  if(upload.error){
   if(String((upload.error as {statusCode?:string}).statusCode)!=='409')return failed(503)
   const existing=await a.db.storage.from(bucketComprobanteEnvio).download(key)
   if(existing.error||!existing.data||existing.data.size!==normalized.length||!Buffer.from(await existing.data.arrayBuffer()).equals(normalized))return estadoEnvioError('stale')
  }
  const again=await authorize('alumna');if(!sameAuth(a,again))return failed(403)
  const r=await a.db.rpc('informar_reto_pago_envio_comprobante',{p_actor:a.actor,p_session:a.session,p_sale_id:raw.id,p_expected:raw.revision,p_paid_at:order.pedido.paidAt,p_pairs:exactPairs,p_digest:digest,p_key:key})
  // The object is retained after any uncertain outcome for byte-identical retry.
  if(r.error||!obj(r.data))return failed(503)
  if(r.data.status!=='saved')return estadoEnvioError(String(r.data.status))
  if(r.data.id!==raw.id||r.data.estado!=='envio_pago_informado'||r.data.revision!==raw.revision+1||!fecha(r.data.actualizadoAt)||r.data.enlacePagoEnvio!==null||r.data.comprobanteDisponible!==true)return failed(503)
  return {status:200,seguimiento:{id:raw.id,estado:'envio_pago_informado' as const,revision:raw.revision+1,actualizadoAt:r.data.actualizadoAt,enlacePagoEnvio:null,comprobanteDisponible:true}}
 }catch{return failed(503)}
}
const proofHeaders={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
const proofError=(status:number)=>Response.json({error:status===401?'Iniciá sesión nuevamente.':status===403?'Acceso no disponible.':'Comprobante no disponible.'},{status,headers:proofHeaders})
function comprobanteMetadata(raw:unknown){
 if(!obj(raw)||Object.keys(raw).sort().join(',')!=='digest,key,owner_id,revision,sale_id,status'||raw.status!=='ready'||!idReto(raw.owner_id)||!idReto(raw.sale_id)||typeof raw.revision!=='number'||!Number.isInteger(raw.revision)||raw.revision<1||raw.revision>999999999||!digestEnvio(raw.digest)||raw.key!==keyEnvio(raw.owner_id,raw.sale_id,raw.revision,raw.digest))return null
 return {key:raw.key as string,digest:raw.digest}
}
/** Admin-only image relay, using current live session + exact stored payment
 * identity. Storage keys, receipt hashes and buyer data never reach the UI. */
export async function abrirComprobanteEnvioAdmin(paymentId:string):Promise<Response>{
 if(datosEnvioHabilitados())return abrirComprobanteV3Admin(paymentId)
 if(!whopPaymentId(paymentId))return proofError(404)
 const auth=await authorize('admin');if(auth.status!==200)return proofError(auth.status)
 try{
  const args={p_actor:auth.actor,p_session:auth.session,p_payment:paymentId},r=await auth.db.rpc('leer_reto_envio_comprobante_admin',args)
  if(r.error||!obj(r.data))return proofError(503)
  if(r.data.status==='denied')return proofError(403)
  if(r.data.status==='not_found')return proofError(404)
  const m=comprobanteMetadata(r.data);if(!m)return proofError(503)
  const download=await auth.db.storage.from(bucketComprobanteEnvio).download(m.key),file=download.data
  if(download.error||!file||file.type!=='image/webp'||file.size<=0||file.size>MAX_COMPROBANTE_ENVIO)return proofError(503)
  const bytes=Buffer.from(await file.arrayBuffer());if(bytes.length!==file.size||createHash('sha256').update(bytes).digest('hex')!==m.digest)return proofError(503)
  const again=await authorize('admin');if(!sameAuth(auth,again))return proofError(403)
  const check=await auth.db.rpc('leer_reto_envio_comprobante_admin',args),current=check.error?null:comprobanteMetadata(check.data)
  if(!current||current.key!==m.key||current.digest!==m.digest)return proofError(409)
  return new Response(Uint8Array.from(bytes),{headers:{...proofHeaders,'Content-Type':'image/webp','Content-Disposition':'inline; filename="comprobante-envio.webp"','Content-Security-Policy':"default-src 'none'; sandbox"}})
 }catch{return proofError(503)}
}

// Native provider values are only suggestions for the exact selected order.
// Full name and address lines remain an unsplit reference; no fabricated
// surname, street number, DNI or address copied from billing/affiliate profile.
function datosNativos(p:OrderDto):{datos:DatosEnvio;referencia:EnvioPedido['referenciaWhop']}{
 const d=datosEnvioVacios(),a=p.destination
 if(a?.country==='AR'){
  d.provincia=textoEnvio(a.state,100);d.localidad=textoEnvio(a.city,100);d.cp=cpEnvio(a.postalCode)
 }
 d.telefono=telefonoEnvio(p.phone);d.email=emailEnvio(p.buyerEmail)
 return {datos:d,referencia:a&&(a.name||a.line1||a.line2)?{nombre:a.name,direccion:a.line1,linea2:a.line2}:null}
}
function origenDatos(datos:DatosEnvio,p:OrderDto):'manual'|'mixto'{
 const native=datosNativos(p).datos
 return (['provincia','localidad','cp','telefono','email'] as const).some(k=>native[k]!==null&&native[k]===datos[k])?'mixto':'manual'
}
function detalleEnvio(raw:unknown,p:OrderDto,statusRevision:number):EnvioPedido|null{
 if(!obj(raw)||raw.status!=='ready'||raw.payment_id!==p.paymentId||typeof raw.cubierto!=='boolean'||typeof raw.revision!=='number'||!Number.isSafeInteger(raw.revision)||raw.revision<0||raw.revision>statusRevision)return null
 if(raw.modalidad!==null&&!modalidadEnvio(raw.modalidad))return null
 if(raw.modalidad==='vendedora')return raw.datos===null&&raw.origen===null&&raw.revision===0&&!raw.cubierto?envioResumen(0,null,false,'vendedora'):null
 const native=datosNativos(p)
 if(raw.datos===null&&raw.origen===null&&raw.revision===0)return {...envioResumen(0,null,raw.cubierto,raw.modalidad),datos:native.datos,origen:native.referencia||Object.entries(native.datos).some(([k,v])=>k!=='sinNumero'&&v!==null)?'whop':'manual',referenciaWhop:native.referencia}
 const datos=validarDatosEnvio(raw.datos)
 if(!datos||raw.revision===0||raw.origen!=='manual'&&raw.origen!=='mixto')return null
 return {...envioResumen(raw.revision,raw.origen,raw.cubierto,raw.modalidad),datos,referenciaWhop:native.referencia}
}
function resumenGuardado(raw:Record<string,unknown>,id:string,estado:SeguimientoPedido['estado'],revision:number):SeguimientoPedido&{comprobanteRevisado:boolean}|null{
 if(raw.status!=='saved'||raw.id!==id||raw.estado!==estado||raw.revision!==revision||!fecha(raw.actualizadoAt)||typeof raw.comprobanteDisponible!=='boolean'||typeof raw.comprobanteRevisado!=='boolean'||raw.comprobanteRevisado&&!raw.comprobanteDisponible||raw.enlacePagoEnvio!==null&&(estado!=='envio_pago_pendiente'||!enlacePagoEnvioValido(raw.enlacePagoEnvio)))return null
 const envio=resumenEnvio({envio_revision:raw.envioRevision,envio_origen:raw.envioOrigen,envio_cubierto:raw.envioCubierto,envio_modalidad:raw.modalidad},revision)
 return envio?{id,estado,revision,actualizadoAt:raw.actualizadoAt,enlacePagoEnvio:raw.enlacePagoEnvio as string|null,comprobanteDisponible:raw.comprobanteDisponible,comprobanteRevisado:raw.comprobanteRevisado,envio}:null
}
const detalleArgs=(a:Extract<Auth,{status:200}>,rol:'admin'|'alumna',id:string,physicalPairs:string[])=>({p_actor:a.actor,p_session:a.session,p_rol:rol,p_id:id,p_pairs:physicalPairs})
/** Contact/destination exists only for a current verified paid own physical
 * order that still needs shipping coordination. It is never part of list DTOs,
 * never sourced from billing, profile, manual recipient data, or client input. */
export async function leerContactoPedidoAfiliada(id:string){
 const fail=(status:number)=>({status,error:status===401?'Iniciá sesión nuevamente.':'No pudimos comprobar los datos de contacto de este pedido. Actualizá tus ventas.'})
 if(!datosEnvioHabilitados()||!idReto(id))return fail(404)
 const a=await authorize('alumna');if(a.status!==200)return fail(a.status)
 try{
  const mapa=await leerMapaFisicoActual(process.env,a.db);if(!mapa)return fail(503)
  const target=await a.db.rpc('leer_reto_envio_datos_detalle_v4',detalleArgs(a,'alumna',id,mapa.map(x=>x.productId+':'+x.variantId).sort()))
  if(target.error||!obj(target.data)||target.data.status!=='ready'||!whopPaymentId(target.data.payment_id))return fail(403)
  const payment=target.data.payment_id,order=await leerPedidoWhopPorId(payment)
  if(order.estado!=='lista'||order.pedido.paymentId!==payment||!eligible(order.pedido))return fail(409)
  // Re-resolve current confirmed subject/session before exposing a contact;
  // then check exact physical attribution and current own delivery state again.
  const now=await authorize('alumna');if(!sameAuth(a,now)||now.status!==200)return fail(403)
  const exactPairs=pairs(order.pedido),[exact,list]=await Promise.all([
   now.db.rpc('leer_reto_envio_datos_detalle_v4',detalleArgs(now,'alumna',id,exactPairs)),
   now.db.rpc('leer_reto_mis_pedidos_v4',{p_actor:now.actor,p_session:now.session,p_pairs:exactPairs})
  ])
  if(exact.error||!obj(exact.data)||exact.data.status!=='ready'||exact.data.payment_id!==payment)return fail(403)
  if(list.error||!Array.isArray(list.data)||list.data.length>500)return fail(503)
  const rows=list.data.filter(x=>obj(x)&&x.id===id);if(rows.length!==1||!estadoSeguimientoPedido(rows[0].estado)||rows[0].estado==='entregado')return fail(404)
  const p=order.pedido,d=p.destination
  const direccion=d?{linea1:textoEnvio(d.line1,240),linea2:textoEnvio(d.line2,240),localidad:textoEnvio(d.city,120),provincia:textoEnvio(d.state,120),cp:textoEnvio(d.postalCode,24),pais:typeof d.country==='string'&&/^[A-Z]{2}$/.test(d.country)?d.country:null}:null
  const contacto={nombre:textoEnvio(d?.name,160),telefono:telefonoEnvio(p.phone),email:emailEnvio(p.buyerEmail),direccion:direccion&&Object.values(direccion).some(x=>x!==null)?direccion:null}
  return {status:200,estado:'lista' as const,id,contacto}
 }catch{return fail(503)}
}

/** Own detail returns only that approved sale; payment ID stays server-side. */
export async function leerDetalleEnvioAfiliada(id:string){
 if(!datosEnvioHabilitados()||!idReto(id))return failed(404)
 const a=await authorize('alumna');if(a.status!==200)return failed(a.status)
 try{
  const mapa=await leerMapaFisicoActual(process.env,a.db);if(!mapa)return failed(503)
  const ids=mapa.map(x=>x.productId+':'+x.variantId).sort()
  const details=await a.db.rpc('leer_reto_envio_datos_detalle_v4',detalleArgs(a,'alumna',id,ids))
  if(details.error||!obj(details.data)||details.data.status!=='ready'||!whopPaymentId(details.data.payment_id))return failed(403)
  const order=await leerPedidoWhopPorId(details.data.payment_id)
  if(order.estado!=='lista'||order.pedido.paymentId!==details.data.payment_id||!eligible(order.pedido))return estadoEnvioError('review')
  const exact=await a.db.rpc('leer_reto_envio_datos_detalle_v4',detalleArgs(a,'alumna',id,pairs(order.pedido)))
  if(exact.error||!obj(exact.data)||exact.data.status!=='ready'||exact.data.payment_id!==order.pedido.paymentId)return failed(403)
  const list=await leerMisPedidosSeguimiento()
  if(list.status!==200||!('pedidos' in list))return failed(403)
  const row=list.pedidos.find(x=>x.id===id);if(!row?.envio)return failed(404)
  const envio=detalleEnvio(exact.data,order.pedido,row.revision)
  if(!envio||envio.revision!==row.envio.revision||envio.cubiertoPorFlor!==row.envio.cubiertoPorFlor||envio.modalidad!==row.envio.modalidad)return estadoEnvioError('review')
  const now=await authorize('alumna');if(!sameAuth(a,now))return failed(403)
  return {status:200,estado:'lista' as const,pedido:{...row,envio}}
 }catch{return failed(503)}
}
export async function leerDetalleEnvioAdmin(id:string){
 if(!datosEnvioHabilitados()||!whopPaymentId(id))return failed(404)
 const a=await authorize('admin');if(a.status!==200)return failed(a.status)
 try{
  const order=await leerPedidoWhopPorId(id)
  if(order.estado!=='lista'||order.pedido.paymentId!==id||!eligible(order.pedido))return estadoEnvioError('review')
  const exact=await a.db.rpc('leer_reto_envio_datos_detalle_v4',detalleArgs(a,'admin',id,pairs(order.pedido)))
  if(exact.error||!obj(exact.data)||exact.data.status!=='ready'||exact.data.payment_id!==id)return failed(403)
  const result=await a.db.rpc('leer_reto_pedidos_seguimiento_admin_v4',adminArgs(a,[{payment_id:id,pairs:pairs(order.pedido)}]))
  if(result.error||!Array.isArray(result.data)||result.data.length!==1)return failed(503)
  const row=adminRow(result.data[0]);if(!row?.base.envio||row.base.id!==id||!row.base.editable)return estadoEnvioError('review')
  const envio=detalleEnvio(exact.data,order.pedido,row.base.revision)
  if(!envio||envio.revision!==row.base.envio.revision||envio.cubiertoPorFlor!==row.base.envio.cubiertoPorFlor||envio.modalidad!==row.base.envio.modalidad)return estadoEnvioError('review')
  const now=await authorize('admin');if(!sameAuth(a,now))return failed(403)
  return {status:200,estado:'lista' as const,pedido:{...row.base,fecha:row.fecha??order.pedido.paidAt,producto:row.producto,envio}}
 }catch{return failed(503)}
}
async function uploadProofV3(a:Extract<Auth,{status:200}>,role:'admin'|'alumna',payment:string,revision:number,proof:ComprobanteNormalizado):Promise<{key:string}|null>{
 const key=keyEnvioV3(payment,revision+1,proof.digest,proof.mime)
 if(!sameAuth(a,await authorize(role)))return null
 const result=await a.db.storage.from(bucketComprobanteEnvio).upload(key,proof.bytes,{contentType:proof.mime,cacheControl:'0',upsert:false})
 if(result.error){
  if(String((result.error as {statusCode?:string}).statusCode)!=='409')return null
  const existing=await a.db.storage.from(bucketComprobanteEnvio).download(key)
  if(existing.error||!existing.data||existing.data.type!==proof.mime||existing.data.size!==proof.bytes.length||!Buffer.from(await existing.data.arrayBuffer()).equals(proof.bytes))return null
 }
 return {key}
}
type GuardarInputV3={id:string;revision:number;estado:SeguimientoPedido['estado'];enlacePagoEnvio?:string|null;comprobanteRevisado?:true;datosEnvio?:DatosEnvio;envioCubierto?:boolean}
async function persistirEnvioV3(a:Extract<Auth,{status:200}>,role:'admin'|'alumna',input:GuardarInputV3,order:OrderDto,proof?:ArchivoEnvio,esVendedora=false){
 if(!eligible(order)||!esVendedora&&order.destination?.country&&order.destination.country!=='AR'&&['preparando','enviado','en_camino'].includes(input.estado))return estadoEnvioError('review')
 if(proof&&!input.datosEnvio)return {status:400,error:'Completá los datos de envío.'}
 let normalized:ComprobanteNormalizado|null=null,key:string|null=null
 if(proof){
  normalized=await normalizarComprobanteEnvio(proof)
  if(!normalized)return {status:422,error:'Revisá el archivo PDF, JPG, PNG o WebP (hasta 3 MB).'}
  const uploaded=await uploadProofV3(a,role,order.paymentId,input.revision,normalized)
  if(!uploaded)return failed(503)
  key=uploaded.key
 }
 if(!sameAuth(a,await authorize(role)))return failed(403)
 const result=await a.db.rpc('guardar_reto_envio_datos_v3',{p_actor:a.actor,p_session:a.session,p_rol:role,p_id:input.id,p_expected:input.revision,p_estado:input.estado,p_paid_at:order.paidAt,p_pairs:pairs(order),p_link_supplied:Object.hasOwn(input,'enlacePagoEnvio'),p_enlace:input.enlacePagoEnvio??null,p_reviewed:input.comprobanteRevisado===true,p_datos:input.datosEnvio??null,p_origen:input.datosEnvio?origenDatos(input.datosEnvio,order):null,p_digest:normalized?.digest??null,p_key:key,p_mime:normalized?.mime??null,p_cubierto:input.envioCubierto??null})
 // Keep the immutable object after an uncertain DB outcome; an equal retry
 // can resolve the same key. Never leak payment ID, file key, PII or digest.
 if(result.error||!obj(result.data))return failed(503)
 if(result.data.status!=='saved')return estadoEnvioError(String(result.data.status))
 const saved=resumenGuardado(result.data,input.id,input.estado,input.revision+1)
 if(!saved||!sameAuth(a,await authorize(role)))return failed(503)
 if(role==='alumna'){const {comprobanteRevisado:_,...own}=saved;return {status:200,seguimiento:own}}
 return {status:200,seguimiento:saved}
}
async function guardarEnvioV3Admin(raw:unknown,proof?:ArchivoEnvio){
 const input=seguimientoPedidoInput(raw)
 if(!input||proof&&(!input.datosEnvio||input.estado!=='envio_pago_informado'||input.comprobanteRevisado===true))return {status:400,error:'Revisá los datos del pedido.'}
 const a=await authorize('admin');if(a.status!==200)return failed(a.status)
 try{
  const order=await leerPedidoWhopPorId(input.id)
  if(order.estado!=='lista'||order.pedido.paymentId!==input.id||!eligible(order.pedido))return estadoEnvioError('review')
  // Check exact stored revision before any storage operation; SQL rechecks
  // independently under lock after fresh payment and active session.
  const current=await a.db.rpc('leer_reto_pedidos_seguimiento_admin_v4',adminArgs(a,[{payment_id:input.id,pairs:pairs(order.pedido)}]))
  if(current.error||!Array.isArray(current.data)||current.data.length!==1)return failed(503)
  const row=adminRow(current.data[0]);if(!row||!row.base.editable||row.base.revision!==input.revision)return estadoEnvioError('stale')
  const esVendedora=row.base.envio?.modalidad==='vendedora'
  if(esVendedora&&(proof||input.datosEnvio||Object.hasOwn(input,'envioCubierto')||input.comprobanteRevisado||input.enlacePagoEnvio||['envio_pago_pendiente','envio_pago_informado'].includes(input.estado)))return estadoEnvioError('review')
  if((proof&&!['recibido','envio_pago_pendiente','envio_pago_informado'].includes(row.base.estado))||((input.datosEnvio||Object.hasOwn(input,'envioCubierto'))&&['enviado','en_camino','entregado'].includes(row.base.estado)))return estadoEnvioError('review')
  return await persistirEnvioV3(a,'admin',input,order.pedido,proof,esVendedora)
 }catch{return failed(503)}
}
/** Explicit choice on a privately owned paid physical sale. Never records a shipping payment. */
async function elegirModalidadAfiliada(raw:Record<string,unknown>){
 if(Object.keys(raw).sort().join(',')!=='id,modalidad,revision'||!idReto(raw.id)||typeof raw.revision!=='number'||!Number.isSafeInteger(raw.revision)||raw.revision<0||raw.revision>999999998||!modalidadEnvio(raw.modalidad))return {status:400,error:'Revisá la modalidad del envío.'}
 const a=await authorize('alumna');if(a.status!==200)return failed(a.status)
 try{
  const mapa=await leerMapaFisicoActual(process.env,a.db);if(!mapa)return failed(503)
  const current=await a.db.rpc('leer_reto_envio_datos_detalle_v4',detalleArgs(a,'alumna',raw.id,mapa.map(x=>x.productId+':'+x.variantId).sort()))
  if(current.error||!obj(current.data)||current.data.status!=='ready'||!whopPaymentId(current.data.payment_id))return failed(403)
  const order=await leerPedidoWhopPorId(current.data.payment_id)
  if(order.estado!=='lista'||order.pedido.paymentId!==current.data.payment_id||!eligible(order.pedido))return estadoEnvioError('review')
  if(!sameAuth(a,await authorize('alumna')))return failed(403)
  const result=await a.db.rpc('elegir_reto_envio_modalidad',{p_actor:a.actor,p_session:a.session,p_id:raw.id,p_expected:raw.revision,p_modalidad:raw.modalidad,p_paid_at:order.pedido.paidAt,p_pairs:pairs(order.pedido)})
  if(result.error||!obj(result.data))return failed(503)
  if(result.data.status!=='saved')return estadoEnvioError(String(result.data.status))
  if(!estadoSeguimientoPedido(result.data.estado)||!['recibido','envio_pago_pendiente','envio_pago_informado'].includes(result.data.estado)||result.data.modalidad!==raw.modalidad)return failed(503)
  const saved=resumenGuardado(result.data,raw.id,result.data.estado,raw.revision+1)
  if(!saved||saved.envio?.modalidad!==raw.modalidad||raw.modalidad==='vendedora'&&(saved.estado!=='recibido'||saved.enlacePagoEnvio!==null||saved.comprobanteDisponible||saved.comprobanteRevisado||saved.envio.revision!==0||saved.envio.cubiertoPorFlor)||!sameAuth(a,await authorize('alumna')))return failed(503)
  const {comprobanteRevisado:_,...own}=saved;return {status:200,seguimiento:own}
 }catch{return failed(503)}
}
async function guardarEnvioV3Alumna(raw:unknown,proof?:ArchivoEnvio){
 if(!obj(raw)||Object.keys(raw).sort().join(',')!=='datosEnvio,id,revision'||!idReto(raw.id)||typeof raw.revision!=='number'||!Number.isSafeInteger(raw.revision)||raw.revision<0||raw.revision>999999998)return {status:400,error:'Revisá los datos del envío.'}
 const datos=validarDatosEnvio(raw.datosEnvio);if(!datos)return {status:400,error:'Completá los datos obligatorios del envío.'}
 const a=await authorize('alumna');if(a.status!==200)return failed(a.status)
 try{
  const mapa=await leerMapaFisicoActual(process.env,a.db);if(!mapa)return failed(503)
  const current=await a.db.rpc('leer_reto_envio_datos_detalle_v4',detalleArgs(a,'alumna',raw.id,mapa.map(x=>x.productId+':'+x.variantId).sort()))
  if(current.error||!obj(current.data)||current.data.status!=='ready'||!whopPaymentId(current.data.payment_id))return failed(403)
  const order=await leerPedidoWhopPorId(current.data.payment_id)
  if(order.estado!=='lista'||order.pedido.paymentId!==current.data.payment_id||!eligible(order.pedido))return estadoEnvioError('review')
  const exact=await a.db.rpc('leer_reto_envio_datos_detalle_v4',detalleArgs(a,'alumna',raw.id,pairs(order.pedido)))
  if(exact.error||!obj(exact.data)||exact.data.status!=='ready'||exact.data.payment_id!==order.pedido.paymentId)return failed(403)
  const list=await leerMisPedidosSeguimiento()
  if(list.status!==200||!('pedidos' in list))return failed(403)
  const row=list.pedidos.find(x=>x.id===raw.id)
  if(!row?.envio||!(row.revision===raw.revision||row.revision===raw.revision+1&&row.estado==='envio_pago_informado')||!['recibido','envio_pago_pendiente','envio_pago_informado'].includes(row.estado))return estadoEnvioError('stale')
  if(row.envio.modalidad==='vendedora')return estadoEnvioError('review')
  if(!proof&&!row.comprobanteDisponible&&!row.envio.cubiertoPorFlor)return {status:400,error:'Adjuntá el comprobante de envío.'}
  return await persistirEnvioV3(a,'alumna',{id:raw.id,revision:raw.revision,estado:'envio_pago_informado',datosEnvio:datos},order.pedido,proof)
 }catch{return failed(503)}
}
function metadataV3(raw:unknown,payment:string){
 if(!obj(raw)||Object.keys(raw).sort().join(',')!=='digest,key,mime,status'||raw.status!=='ready'||!digestEnvio(raw.digest)||typeof raw.key!=='string'||raw.mime!=='image/webp'&&raw.mime!=='application/pdf')return null
 const ext=raw.mime==='application/pdf'?'.pdf':'.webp'
 const chunks=raw.key.split('/')
 const newKey=chunks.length===4&&chunks[0]==='v3'&&chunks[1]===payment&&/^[1-9][0-9]{0,8}$/.test(chunks[2])&&chunks[3]===raw.digest+ext
 const oldKey=raw.mime==='image/webp'&&chunks.length===4&&idReto(chunks[0])&&idReto(chunks[1])&&/^[1-9][0-9]{0,8}$/.test(chunks[2])&&chunks[3]===raw.digest+'.webp'
 return newKey||oldKey?{key:raw.key,digest:raw.digest,mime:raw.mime}:null
}
async function abrirComprobanteV3Admin(paymentId:string):Promise<Response>{
 if(!whopPaymentId(paymentId))return proofError(404)
 const auth=await authorize('admin');if(auth.status!==200)return proofError(auth.status)
 try{
  const args={p_actor:auth.actor,p_session:auth.session,p_payment:paymentId},r=await auth.db.rpc('leer_reto_envio_comprobante_admin_v3',args)
  if(r.error||!obj(r.data))return proofError(503)
  if(r.data.status==='denied')return proofError(403)
  if(r.data.status==='not_found')return proofError(404)
  const m=metadataV3(r.data,paymentId);if(!m)return proofError(503)
  const download=await auth.db.storage.from(bucketComprobanteEnvio).download(m.key),file=download.data
  if(download.error||!file||file.type!==m.mime||file.size<=0||file.size>MAX_COMPROBANTE_ENVIO)return proofError(503)
  const bytes=Buffer.from(await file.arrayBuffer())
  if(bytes.length!==file.size||createHash('sha256').update(bytes).digest('hex')!==m.digest)return proofError(503)
  if(!sameAuth(auth,await authorize('admin')))return proofError(403)
  const check=await auth.db.rpc('leer_reto_envio_comprobante_admin_v3',args),current=check.error?null:metadataV3(check.data,paymentId)
  if(!current||current.key!==m.key||current.digest!==m.digest||current.mime!==m.mime)return proofError(409)
  return new Response(Uint8Array.from(bytes),{headers:{...proofHeaders,'Content-Type':m.mime,'Content-Disposition':m.mime==='application/pdf'?'attachment; filename="comprobante-envio.pdf"':'inline; filename="comprobante-envio.webp"','Content-Security-Policy':"default-src 'none'; sandbox"}})
 }catch{return proofError(503)}
}
/** Exact active affiliate may download only her own assigned receipt. */
export async function abrirComprobanteEnvioAfiliada(saleId:string):Promise<Response>{
 if(!datosEnvioHabilitados()||!idReto(saleId))return proofError(404)
 const auth=await authorize('alumna');if(auth.status!==200)return proofError(auth.status)
 try{
  const mapa=await leerMapaFisicoActual(process.env,auth.db);if(!mapa)return proofError(503)
  const physical=mapa.map(x=>x.productId+':'+x.variantId).sort()
  const target=await auth.db.rpc('leer_reto_envio_datos_detalle_v4',detalleArgs(auth,'alumna',saleId,physical))
  if(target.error||!obj(target.data)||target.data.status!=='ready'||!whopPaymentId(target.data.payment_id))return proofError(403)
  const payment=target.data.payment_id,order=await leerPedidoWhopPorId(payment)
  if(order.estado!=='lista'||order.pedido.paymentId!==payment||!eligible(order.pedido))return proofError(409)
  const args={p_actor:auth.actor,p_session:auth.session,p_sale_id:saleId,p_pairs:pairs(order.pedido)}
  const found=await auth.db.rpc('leer_reto_envio_comprobante_alumna_v3',args)
  if(found.error||!obj(found.data))return proofError(503)
  if(found.data.status==='denied')return proofError(403)
  if(found.data.status==='not_found')return proofError(404)
  const m=metadataV3(found.data,payment);if(!m)return proofError(503)
  const download=await auth.db.storage.from(bucketComprobanteEnvio).download(m.key),file=download.data
  if(download.error||!file||file.type!==m.mime||file.size<=0||file.size>MAX_COMPROBANTE_ENVIO)return proofError(503)
  const bytes=Buffer.from(await file.arrayBuffer())
  if(bytes.length!==file.size||createHash('sha256').update(bytes).digest('hex')!==m.digest)return proofError(503)
  if(!sameAuth(auth,await authorize('alumna')))return proofError(403)
  const check=await auth.db.rpc('leer_reto_envio_comprobante_alumna_v3',args),current=check.error?null:metadataV3(check.data,payment)
  if(!current||current.key!==m.key||current.digest!==m.digest||current.mime!==m.mime)return proofError(409)
  return new Response(Uint8Array.from(bytes),{headers:{...proofHeaders,'Content-Type':m.mime,'Content-Disposition':m.mime==='application/pdf'?'attachment; filename="comprobante-envio.pdf"':'inline; filename="comprobante-envio.webp"','Content-Security-Policy':"default-src 'none'; sandbox"}})
 }catch{return proofError(503)}
}
