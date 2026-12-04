import 'server-only'
import {createClient} from './supabase/server'
import {createAdminClient,isAdminSupabaseConfigured} from './supabase/admin'
import {retoDiciembreHabilitado,retoAprendizajeHabilitado} from './reto-diciembre-server'
import {idModuloReto,modulosRetoPublicos,leerModulosAdminReto,leerModuloGuardadoReto,type InputModuloReto} from './reto-modulos'
type Db=ReturnType<typeof createAdminClient>
export async function leerModulosReto(db:Db){
 try{
  const r=await db.from('reto_diciembre_modulos').select('id,codigo,titulo,descripcion,orden,acceso,revision',{count:'exact'}).order('orden').order('id').limit(31)
  if(r.error||!Array.isArray(r.data)||r.count!==r.data.length)return null
  return modulosRetoPublicos(r.data)
 }catch{return null}
}
type Auth={status:200;actor:string;session:string;db:Db}|{status:401|403|404|503}
async function authorize():Promise<Auth>{
 if(!retoDiciembreHabilitado()||!retoAprendizajeHabilitado())return {status:404}
 try{
  const c=await createClient(),r=await c.auth.getUser(),u=r.data.user
  if(r.error||!u||u.is_anonymous||!u.email||!u.email_confirmed_at||!idModuloReto(u.id))return {status:401}
  const p=await c.from('perfiles').select('id,rol,estado').eq('id',u.id).maybeSingle()
  if(p.error||p.data?.id!==u.id)return {status:503}
  if(p.data.rol!=='admin'||p.data.estado!=='activa')return {status:403}
  const q=await c.auth.getClaims()
  if(q.error||q.data?.claims?.sub!==u.id||!idModuloReto(q.data?.claims?.session_id))return {status:401}
  if(!isAdminSupabaseConfigured())return {status:503}
  return {status:200,actor:u.id,session:q.data.claims.session_id,db:createAdminClient()}
 }catch{return {status:503}}
}
const same=(a:Extract<Auth,{status:200}>,b:Auth)=>b.status===200&&a.actor===b.actor&&a.session===b.session
const failure=(status:number)=>({status,error:status===401?'Iniciá sesión nuevamente.':status===403?'Solo administradores activos.':status===404?'Organización de clases no disponible.':status===400?'Revisá los datos del módulo.':status===409?'La organización cambió. Actualizá antes de guardar.':status===429?'Alcanzaste el límite de módulos.':'No pudimos comprobar la organización de clases.'})
const status=(x:unknown)=>typeof x==='object'&&x!==null&&'status' in x?x.status:null
const fromStatus=(x:unknown)=>failure(status(x)==='denied'?403:status(x)==='invalid'?400:status(x)==='stale'?409:status(x)==='limit'?429:503)
const args=(a:Extract<Auth,{status:200}>)=>({p_actor:a.actor,p_session:a.session})
export async function leerOrganizacionAdminReto(){
 const a=await authorize();if(a.status!==200)return failure(a.status)
 try{
  const r=await a.db.rpc('leer_reto_modulos_admin',args(a));if(r.error)return failure(503)
  if(status(r.data)!=='ok')return fromStatus(r.data)
  const out=leerModulosAdminReto(r.data)
  if(!out)return failure(503)
  if(!same(a,await authorize()))return failure(403)
  return {status:200,estado:'lista' as const,...out}
 }catch{return failure(503)}
}
export async function guardarOrganizacionAdminReto(input:InputModuloReto){
 const a=await authorize();if(a.status!==200)return failure(a.status)
 try{
  const r=await a.db.rpc('guardar_reto_modulos_admin',{...args(a),p_input:input});if(r.error)return failure(503)
  if(status(r.data)!=='ok')return fromStatus(r.data)
  const out=leerModuloGuardadoReto(r.data,input)
  if(!out)return failure(503)
  if(!same(a,await authorize()))return failure(403)
  return {status:200,estado:'lista' as const,...out}
 }catch{return failure(503)}
}
