import 'server-only'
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
  const r=admin?await a.db.rpc('leer_reto_soporte_admin',{...args,p_id:query.id,p_pagina:query.pagina}):await a.db.rpc('leer_reto_soporte_propio',args)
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
export async function guardarSoporteReto(admin:boolean,input:MutacionSoporte){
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
