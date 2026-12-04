import 'server-only'
import {createHash} from 'node:crypto'
import {normalizarPruebaUsd} from './ranking-usd-server'
import {createClient} from './supabase/server'
import {createAdminClient,isAdminSupabaseConfigured} from './supabase/admin'
import {estadoRetoDiciembre} from './reto-diciembre-server'
import {encuestaRetoPara} from './reto-encuesta-access'
import {esUuidSoporte,leerConversacionSoporte,leerListaSoporteAdmin,objetoSoporte,type ConsultaSoporte,type MutacionSoporte} from './reto-support'

type Env=Record<string,string|undefined>
export const soporteRetoHabilitado=(env:Env=process.env)=>env.RETO_DICIEMBRE_ENABLED==='true'&&env.SOCIAS_RETO_SOPORTE_ENABLED==='true'&&env.SOCIAS_RETO_SOPORTE_SCHEMA_READY==='true'
type Autorizacion={status:200;actor:string;session:string;db:ReturnType<typeof createAdminClient>}|{status:401|403|404|503}
export async function autorizarSoporteReto(admin:boolean):Promise<Autorizacion>{
 if(!soporteRetoHabilitado())return {status:404}
 try{
  const client=await createClient(),auth=await client.auth.getUser(),user=auth.data.user
  if(auth.error||!user||user.is_anonymous||!user.email||!user.email_confirmed_at||!esUuidSoporte(user.id))return {status:401}
  const p=await client.from('perfiles').select('id,rol,estado').eq('id',user.id).maybeSingle()
  if(p.error)return {status:503}
  if(p.data?.id!==user.id||p.data.rol!==(admin?'admin':'alumna')||p.data.estado!=='activa')return {status:403}
  if(!admin){
   if(!encuestaRetoPara(user.id))return {status:403}
   const reto=await estadoRetoDiciembre()
   if(reto.estado==='error')return {status:503}
   if(reto.usuariaId!==user.id||!(reto.estado==='pendiente'||reto.estado==='aprobada'))return {status:403}
  }
  const q=await client.auth.getClaims(),claims=q.data?.claims
  if(q.error||claims?.sub!==user.id||!esUuidSoporte(claims.session_id))return {status:401}
  if(!isAdminSupabaseConfigured())return {status:503}
  return {status:200,actor:user.id,session:claims.session_id,db:createAdminClient()}
 }catch{return {status:503}}
}
export const errorSoporte=(status:number)=>({status,error:status===400?'Revisá la consulta antes de enviarla.':status===401?'Iniciá sesión nuevamente.':status===403?'No tenés acceso a esta consulta.':status===404?'Consulta no disponible.':status===409?'La conversación cambió. Actualizá antes de reintentar.':status===429?'Enviaste varios mensajes. Esperá un momento para volver a escribir.':'No pudimos confirmar la consulta. Volvé a intentar.'})
const statusRpc=(status:unknown)=>status==='denied'?403:status==='invalid'?400:status==='not_found'?404:status==='conflict'?409:status==='rate'?429:503
const keys=(x:Record<string,unknown>,v:string[])=>Object.keys(x).sort().join(',')===v.sort().join(',')
export async function leerSoporteReto(admin:boolean,query:ConsultaSoporte){
 const a=await autorizarSoporteReto(admin);if(a.status!==200)return errorSoporte(a.status)
 try{
  const args={p_actor:a.actor,p_session:a.session,p_antes:query.antes}
  const r=admin?await a.db.rpc(query.id===null?'leer_reto_soporte_admin':'leer_reto_soporte_admin_v2',{...args,p_id:query.id,p_pagina:query.pagina}):await a.db.rpc('leer_reto_soporte_propio_v2',args)
  if(r.error||!objetoSoporte(r.data))return errorSoporte(503)
  if(r.data.status!=='ok')return errorSoporte(statusRpc(r.data.status))
  if(admin&&query.id===null){const lista=leerListaSoporteAdmin(r.data,query.pagina);return lista?{status:200,...lista}:errorSoporte(503)}
  if(!keys(r.data,['status','conversacion']))return errorSoporte(503)
  if(r.data.conversacion===null&&!admin)return {status:200,estado:'lista',conversacion:null}
  const conversacion=leerConversacionSoporte(r.data.conversacion,admin,query.antes)
  if(!conversacion||admin&&conversacion.id!==query.id)return errorSoporte(503)
  return {status:200,estado:'lista',conversacion}
 }catch{return errorSoporte(503)}
}
export async function guardarSoporteReto(admin:boolean,input:MutacionSoporte,adjunto?:{bytes:Uint8Array;mime:string}){
 if(adjunto)return guardarSoporteAdjunto(admin,input,adjunto)
 const a=await autorizarSoporteReto(admin);if(a.status!==200)return errorSoporte(a.status)
 try{
  const r=await a.db.rpc('guardar_reto_soporte',{p_actor:a.actor,p_session:a.session,p_rol:admin?'admin':'alumna',p_accion:input.accion,
   p_id:admin?input.id??null:null,p_expected:'revision' in input?input.revision??null:null,p_request:input.accion==='mensaje'?input.requestId:null,
   p_text:input.accion==='mensaje'?input.texto:null,p_hasta:input.accion==='leer'?input.hasta:null})
  if(r.error||!objetoSoporte(r.data)||!keys(r.data,['status']))return errorSoporte(503)
  if(r.data.status!=='ok')return errorSoporte(statusRpc(r.data.status))
  return {status:200,ok:true}
 }catch{return errorSoporte(503)}
}

const bucket='reto-soporte-adjuntos',maxAdjunto=3*1024*1024
const digestOk=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const keyAdjunto=(actor:string,request:string,digest:string)=>actor+'/'+request+'/'+digest+'.webp'
const sameActor=(a:Extract<Autorizacion,{status:200}>,b:Autorizacion)=>b.status===200&&a.actor===b.actor&&a.session===b.session
async function guardarSoporteAdjunto(admin:boolean,input:MutacionSoporte,adjunto:{bytes:Uint8Array;mime:string}){
 if(input.accion!=='mensaje'||!esUuidSoporte(input.requestId)||!adjunto.bytes.length||adjunto.bytes.length>maxAdjunto||!['image/jpeg','image/png','image/webp'].includes(adjunto.mime))return errorSoporte(400)
 const a=await autorizarSoporteReto(admin);if(a.status!==200)return errorSoporte(a.status)
 try{
  let bytes:Buffer
  try{bytes=await normalizarPruebaUsd(adjunto.bytes,adjunto.mime)}catch{return {status:422,error:'La captura no es una imagen JPG, PNG o WebP válida.'}}
  if(!bytes.length||bytes.length>maxAdjunto)return {status:422,error:'La imagen supera el tamaño permitido (3 MB).'}
  const digest=createHash('sha256').update(bytes).digest('hex'),key=keyAdjunto(a.actor,input.requestId,digest),role=admin?'admin':'alumna'
  const base={p_actor:a.actor,p_session:a.session,p_rol:role,p_id:admin?input.id??null:null,p_expected:admin?input.revision??null:null,p_request:input.requestId,p_text:input.texto,p_digest:digest}
  // DB rechecks exact live role/session and thread, the current revision,
  // request idempotency and the existing message rate before storage.
  const pre=await a.db.rpc('preparar_reto_soporte_adjunto',base)
  if(pre.error||!objetoSoporte(pre.data)||!keys(pre.data,['status']))return errorSoporte(503)
  if(pre.data.status!=='ok')return errorSoporte(statusRpc(pre.data.status))
  if(!sameActor(a,await autorizarSoporteReto(admin)))return errorSoporte(403)
  const upload=await a.db.storage.from(bucket).upload(key,bytes,{contentType:'image/webp',cacheControl:'0',upsert:false})
  if(upload.error){
   if(String((upload.error as {statusCode?:string}).statusCode)!=='409')return errorSoporte(503)
   const existing=await a.db.storage.from(bucket).download(key)
   if(existing.error||!existing.data||existing.data.type!=='image/webp'||existing.data.size!==bytes.length||!Buffer.from(await existing.data.arrayBuffer()).equals(bytes))return errorSoporte(409)
  }
  if(!sameActor(a,await autorizarSoporteReto(admin)))return errorSoporte(403)
  const r=await a.db.rpc('guardar_reto_soporte_v2',{...base,p_accion:'mensaje',p_hasta:null,p_key:key})
  // Immutable file retained if RPC result ambiguous; exact retry is safe.
  if(r.error||!objetoSoporte(r.data)||!keys(r.data,['status']))return errorSoporte(503)
  if(r.data.status!=='ok')return errorSoporte(statusRpc(r.data.status))
  return {status:200,ok:true}
 }catch{return errorSoporte(503)}
}
const headersAdjunto={'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}
const errorAdjunto=(status:number)=>Response.json({error:'Imagen no disponible.'},{status,headers:headersAdjunto})
function metadataAdjunto(x:unknown){
 if(!objetoSoporte(x)||!keys(x,['status','key','digest','actor','request'])||x.status!=='ok'||!esUuidSoporte(x.actor)||!esUuidSoporte(x.request)||!digestOk(x.digest)||x.key!==keyAdjunto(x.actor,x.request,x.digest))return null
 return {key:x.key as string,digest:x.digest}
}
/** Same authenticated session can access only the exact permitted message.
 * Neither storage path, original filename, digest nor signed URL leave server. */
export async function abrirSoporteAdjunto(admin:boolean,id:string,seq:number):Promise<Response>{
 if(!esUuidSoporte(id)||!Number.isSafeInteger(seq)||seq<1||seq>999999999)return errorAdjunto(404)
 const a=await autorizarSoporteReto(admin);if(a.status!==200)return errorAdjunto(a.status)
 try{
  const args={p_actor:a.actor,p_session:a.session,p_rol:admin?'admin':'alumna',p_id:id,p_seq:seq}
  const r=await a.db.rpc('leer_reto_soporte_adjunto',args)
  if(r.error||!objetoSoporte(r.data))return errorAdjunto(503)
  if(r.data.status!=='ok')return errorAdjunto(statusRpc(r.data.status))
  const m=metadataAdjunto(r.data);if(!m)return errorAdjunto(503)
  const file=await a.db.storage.from(bucket).download(m.key),blob=file.data
  if(file.error||!blob||blob.type!=='image/webp'||blob.size<=0||blob.size>maxAdjunto)return errorAdjunto(503)
  const bytes=Buffer.from(await blob.arrayBuffer())
  if(bytes.length!==blob.size||createHash('sha256').update(bytes).digest('hex')!==m.digest)return errorAdjunto(503)
  if(!sameActor(a,await autorizarSoporteReto(admin)))return errorAdjunto(403)
  const check=await a.db.rpc('leer_reto_soporte_adjunto',args),now=check.error?null:metadataAdjunto(check.data)
  if(!now||now.key!==m.key||now.digest!==m.digest)return errorAdjunto(409)
  return new Response(Uint8Array.from(bytes),{headers:{...headersAdjunto,'Content-Type':'image/webp','Content-Disposition':'inline; filename="captura.webp"'}})
 }catch{return errorAdjunto(503)}
}
