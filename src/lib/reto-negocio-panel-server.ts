import 'server-only'
import {createClient} from './supabase/server'
import {createAdminClient,isAdminSupabaseConfigured} from './supabase/admin'
import {leerMiAfiliacionReto} from './reto-affiliate-gate-server'
import {esCuentaPrueba} from './test-accounts'
import {permitePilotoComercialPrueba} from './catalogo-test-pilot'
import {idReto} from './reto-catalogo'
import {retoExperienciaNuevaPara} from './reto-experience'
import {comprobarLecturaFinancieraWhopReto,negocioRetoHabilitado} from './reto-business-server'
import {leerPanelNegocioReto,type PeriodoNegocioReto} from './reto-negocio-panel'
type Auth={status:200;actor:string;session:string;test:boolean;db:ReturnType<typeof createAdminClient>}|{status:401|403|404|503}
async function autorizarPanelNegocio():Promise<Auth>{
 if(!negocioRetoHabilitado())return {status:404}
 try{
  const c=await createClient(),a=await c.auth.getUser(),u=a.data.user
  if(a.error||!u||u.is_anonymous||!u.email||!u.email_confirmed_at||!idReto(u.id))return {status:401}
  const p=await c.from('perfiles').select('id,rol,estado').eq('id',u.id).maybeSingle()
  if(p.error||p.data?.id!==u.id)return {status:503}
  if(p.data.rol!=='alumna'||p.data.estado!=='activa'||!retoExperienciaNuevaPara(u.id))return {status:403}
  const test=esCuentaPrueba(u.id)
  if(test&&!permitePilotoComercialPrueba(u.id)||(await leerMiAfiliacionReto()).estado!=='verificada')return {status:403}
  const q=await c.auth.getClaims(),claims=q.data?.claims
  if(q.error||claims?.sub!==u.id||!idReto(claims.session_id))return {status:401}
  if(!isAdminSupabaseConfigured())return {status:503}
  const db=createAdminClient()
  if(!await comprobarLecturaFinancieraWhopReto(db))return {status:503}
  return {status:200,actor:u.id,session:claims.session_id,test,db}
 }catch{return {status:503}}
}
const same=(a:Extract<Auth,{status:200}>,b:Auth)=>b.status===200&&a.actor===b.actor&&a.session===b.session&&a.test===b.test
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const failure=(status:number)=>({status,error:status===401?'Iniciá sesión nuevamente.':status===403?'Completá tu afiliación para ver tu negocio.':status===404?'Mi negocio no está disponible.':status===409?'La meta cambió. Actualizá antes de guardarla.':status===400?'Revisá el importe y el mes de la meta.':'No pudimos comprobar tu negocio. Volvé a intentar.'})
const args=(a:Extract<Auth,{status:200}>)=>({p_actor:a.actor,p_session:a.session,p_test:a.test})
async function read(a:Extract<Auth,{status:200}>,periodo:PeriodoNegocioReto){
 const r=await a.db.rpc('leer_reto_negocio_panel',{...args(a),p_periodo:periodo})
 if(r.error||!object(r.data))return failure(503)
 if(r.data.status!=='ok')return failure(r.data.status==='denied'?403:r.data.status==='invalid'?400:r.data.status==='not_started'?404:503)
 const panel=leerPanelNegocioReto(r.data,periodo,a.test)
 return panel?{status:200,panel}:failure(503)
}
export async function consultarMiPanelNegocioReto(periodo:PeriodoNegocioReto){
 const a=await autorizarPanelNegocio();if(a.status!==200)return failure(a.status)
 try{
  const r=await read(a,periodo)
  if(r.status!==200||!('panel' in r))return r
  if(!same(a,await autorizarPanelNegocio()))return failure(403)
  return {status:200,...r.panel}
 }catch{return failure(503)}
}
export async function actualizarMiMetaNegocioReto(input:{mes:string;revision:number;objetivoMinor:number}){
 const a=await autorizarPanelNegocio();if(a.status!==200)return failure(a.status)
 try{
  const r=await a.db.rpc('guardar_reto_negocio_meta',{...args(a),p_mes:input.mes,p_expected:input.revision,p_objetivo:input.objetivoMinor})
  if(r.error||!object(r.data))return failure(503)
  if(r.data.status==='closed')return {status:409,error:'La edición de diciembre no está abierta para editar la meta.'}
  if(r.data.status!=='ok')return failure(r.data.status==='denied'?403:r.data.status==='stale'?409:r.data.status==='invalid'?400:503)
  if(Object.keys(r.data).sort().join(',')!=='mes,objetivo_usd_minor,revision,status'||r.data.mes!==input.mes||r.data.revision!==input.revision+1||r.data.objetivo_usd_minor!==String(input.objetivoMinor))return failure(503)
  // Never invent revenue after an uncertain read; the user can refresh a
  // durable write. A concurrent later revision is explicitly a stale view.
  const readback=await read(a,'mes')
  if(readback.status!==200||!('panel' in readback)||!readback.panel)return failure(503)
  const meta=readback.panel.meta
  if(meta.mes!==input.mes||meta.revision!==input.revision+1||meta.objetivoUSD!==input.objetivoMinor/100)return failure(409)
  if(!same(a,await autorizarPanelNegocio()))return failure(403)
  return {status:200,ok:true,meta}
 }catch{return failure(503)}
}
