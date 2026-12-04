import 'server-only'
import {autorizarAdmin} from './admin-auth'
import {createAdminClient,isAdminSupabaseConfigured} from './supabase/admin'
import {idReto} from './reto-catalogo'
import {retoDiciembreHabilitado} from './reto-diciembre-server'
import {construirMensajeDiarioReto,fechaMensajeReto,fechaEdicionMensaje,leerMensajeProgramadoReto,validarEdicionMensajeReto,type MensajeProgramadoReto} from './reto-mensaje-diario'
export async function leerMensajeDiarioReto(nombre:unknown,ahora=new Date()){
 let programado:MensajeProgramadoReto|null=null
 const fecha=fechaMensajeReto(ahora)
 if(fechaEdicionMensaje(fecha)&&isAdminSupabaseConfigured())try{
  const r=await createAdminClient().from('reto_mensajes_diarios').select('fecha,apertura,mensaje,accion,activo,revision').eq('fecha',fecha).eq('activo',true).maybeSingle()
  if(!r.error&&r.data)programado=leerMensajeProgramadoReto(r.data)
 }catch{}
 return construirMensajeDiarioReto(nombre,ahora,programado)
}
type Auth={status:200;actor:string;session:string;db:ReturnType<typeof createAdminClient>}|{status:401|403|404|503}
async function autorizarMensajeReto(request?:Request):Promise<Auth>{
 if(!retoDiciembreHabilitado())return {status:404}
 try{
  const a=await autorizarAdmin(request,2048)
  if(a.error)return {status:a.error.status===401?401:403}
  const u=a.user
  if(u.is_anonymous||!u.email||!u.email_confirmed_at||!idReto(u.id))return {status:401}
  const p=await a.supabase.from('perfiles').select('id,rol,estado').eq('id',u.id).maybeSingle()
  if(p.error||p.data?.id!==u.id)return {status:503}
  if(p.data.rol!=='admin'||p.data.estado!=='activa')return {status:403}
  const c=await a.supabase.auth.getClaims(),claims=c.data?.claims
  if(c.error||claims?.sub!==u.id||!idReto(claims.session_id))return {status:401}
  if(!isAdminSupabaseConfigured())return {status:503}
  return {status:200,actor:u.id,session:claims.session_id,db:createAdminClient()}
 }catch{return {status:503}}
}
const same=(a:Extract<Auth,{status:200}>,b:Auth)=>b.status===200&&b.actor===a.actor&&b.session===a.session
const error=(status:number)=>({status,error:status===401?'Iniciá sesión nuevamente.':status===403?'Acceso no disponible.':status===404?'El Reto no está disponible.':status===409?'El mensaje cambió. Actualizá antes de guardar.':status===400?'Revisá la fecha y el texto.':'No pudimos comprobar los mensajes.'})
export async function listarMensajesDiariosRetoAdmin(){
 const a=await autorizarMensajeReto();if(a.status!==200)return error(a.status)
 try{
  const r=await a.db.rpc('leer_reto_mensajes_diarios_admin',{p_actor:a.actor,p_session:a.session})
  if(r.error||!r.data||typeof r.data!=='object'||Array.isArray(r.data))return error(503)
  if(r.data.status==='denied')return error(403)
  if(r.data.status!=='ok'||!Array.isArray(r.data.mensajes)||r.data.mensajes.length>31)return error(503)
  const mensajes:MensajeProgramadoReto[]=[],seen=new Set<string>()
  for(const raw of r.data.mensajes){const v=leerMensajeProgramadoReto(raw);if(!v||seen.has(v.fecha))return error(503);seen.add(v.fecha);mensajes.push(v)}
  if(!same(a,await autorizarMensajeReto()))return error(403)
  return {status:200,fecha:fechaMensajeReto(),mensajes}
 }catch{return error(503)}
}
export async function guardarMensajeDiarioRetoAdmin(request:Request,raw:unknown){
 const a=await autorizarMensajeReto(request);if(a.status!==200)return error(a.status)
 const v=validarEdicionMensajeReto(raw)
 if(!v||v.fecha<fechaMensajeReto())return error(400)
 try{
  const r=await a.db.rpc('guardar_reto_mensaje_diario_admin',{p_actor:a.actor,p_session:a.session,p_fecha:v.fecha,p_expected:v.revision,p_apertura:v.apertura,p_mensaje:v.mensaje,p_accion:v.accion,p_activo:v.activo})
  if(r.error||!r.data||typeof r.data!=='object'||Array.isArray(r.data))return error(503)
  const {status,...rest}=r.data
  if(status!=='ok')return error(status==='denied'?403:status==='stale'?409:status==='invalid'?400:503)
  const guardado=leerMensajeProgramadoReto(rest)
  if(!guardado||guardado.fecha!==v.fecha||guardado.revision!==v.revision+1||guardado.apertura!==v.apertura||guardado.mensaje!==v.mensaje||guardado.accion!==v.accion||guardado.activo!==v.activo)return error(503)
  if(!same(a,await autorizarMensajeReto()))return error(403)
  return {status:200,ok:true,mensaje:guardado}
 }catch{return error(503)}
}
