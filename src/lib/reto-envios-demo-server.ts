import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient,isAdminSupabaseConfigured } from '@/lib/supabase/admin'

// Exact temporary teaching identities. This is deliberately unrelated to
// commercial access, Whop affiliations, provider orders, or student payments.
const FLOR_DEMO_OWNER='f92cf1e6-9c1e-4f8e-a8f4-a3f1161a5726'
const FLOR_DEMO_ADMINS=['37cde110-6dc0-457f-adf2-aca62746788f','4b07d2d8-c1e7-4663-8403-ff08c738fc55'] as const
const FLOR_DEMO_EMAIL='herramientas@mujerblack.com'
export const esCuentaDemoEnviosFlor=(id:unknown)=>id===FLOR_DEMO_OWNER
export const esAdminDemoEnviosFlor=(id:unknown)=>FLOR_DEMO_ADMINS.some(admin=>id===admin)
type Role='alumna'|'admin'
export type DemoEnviosEstado={role:Role;estado:'recibido'|'envio_pago_informado'|'preparando';revision:number}
type Auth={status:200;actor:string;session:string;role:Role}|{status:401|403|503}
type Result={status:200;demo:DemoEnviosEstado}|{status:400|401|403|409|503}
type Action='informar'|'preparar'|'reset'
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x)
const objeto=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
async function sesionDemo():Promise<Auth>{
 try{
  const db=await createClient(), r=await db.auth.getUser(), user=r.data.user
  if(r.error||!user)return {status:401}
  const role:Role|null=esCuentaDemoEnviosFlor(user.id)?'alumna':esAdminDemoEnviosFlor(user.id)?'admin':null
  if(!role||!user.email||!user.email_confirmed_at||user.is_anonymous||role==='alumna'&&user.email.toLowerCase()!==FLOR_DEMO_EMAIL)return {status:403}
  const p=await db.from('perfiles').select('id,rol,estado').eq('id',user.id).maybeSingle()
  if(p.error||p.data?.id!==user.id||p.data.rol!==role||p.data.estado!=='activa')return {status:403}
  const claim=await db.auth.getClaims(),c=claim.data?.claims
  if(claim.error||c?.sub!==user.id||!uuid(c.session_id))return {status:401}
  return {status:200,actor:user.id,session:c.session_id,role}
 }catch{return {status:503}}
}
async function acceso(role:Role):Promise<'permitida'|'sin_sesion'|'denegada'>{
 const a=await sesionDemo()
 return a.status===401?'sin_sesion':a.status===200&&a.role===role?'permitida':'denegada'
}
export const accesoDemoEnviosFlor=()=>acceso('alumna')
export const accesoDemoEnviosFlorAdmin=()=>acceso('admin')
function interpretar(raw:unknown,role:Role):Result{
 if(!objeto(raw))return {status:503}
 if(raw.status==='denied')return {status:403}
 if(raw.status==='invalid')return {status:400}
 if(raw.status==='stale'||raw.status==='transition')return {status:409}
 if(raw.status!=='ready'||Object.keys(raw).sort().join(',')!=='estado,revision,role,status'||raw.role!==role||typeof raw.estado!=='string'||!['recibido','envio_pago_informado','preparando'].includes(raw.estado)||typeof raw.revision!=='number'||!Number.isSafeInteger(raw.revision)||raw.revision<0||raw.revision>999999999)return {status:503}
 return {status:200,demo:{role,estado:raw.estado as DemoEnviosEstado['estado'],revision:raw.revision}}
}
export async function consultarDemoEnviosFlor():Promise<Result>{
 const a=await sesionDemo();if(a.status!==200)return a
 if(!isAdminSupabaseConfigured())return {status:503}
 try{
  const r=await createAdminClient().rpc('leer_reto_envio_demo_flor',{p_actor:a.actor,p_session:a.session})
  return r.error?{status:503}:interpretar(r.data,a.role)
 }catch{return {status:503}}
}
export async function leerDemoEnviosFlor():Promise<DemoEnviosEstado|null>{
 const r=await consultarDemoEnviosFlor()
 return r.status===200?r.demo:null
}
export async function actualizarDemoEnviosFlor(raw:unknown):Promise<Result>{
 if(!objeto(raw)||Object.keys(raw).sort().join(',')!=='action,revision'||typeof raw.action!=='string'||!['informar','preparar','reset'].includes(raw.action)||typeof raw.revision!=='number'||!Number.isSafeInteger(raw.revision)||raw.revision<0||raw.revision>999999998)return {status:400}
 const a=await sesionDemo();if(a.status!==200)return a
 const action=raw.action as Action
 if(action==='informar'&&a.role!=='alumna'||action==='preparar'&&a.role!=='admin')return {status:403}
 if(!isAdminSupabaseConfigured())return {status:503}
 try{
  const r=await createAdminClient().rpc('actualizar_reto_envio_demo_flor',{p_actor:a.actor,p_session:a.session,p_revision:raw.revision,p_action:action})
  return r.error?{status:503}:interpretar(r.data,a.role)
 }catch{return {status:503}}
}
