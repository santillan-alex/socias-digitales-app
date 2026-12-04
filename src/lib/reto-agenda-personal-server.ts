import 'server-only'
import {createClient} from './supabase/server'
import {createAdminClient,isAdminSupabaseConfigured} from './supabase/admin'
import {leerMiAfiliacionReto} from './reto-affiliate-gate-server'
import {esCuentaPrueba} from './test-accounts'
import {permitePilotoComercialPrueba} from './catalogo-test-pilot'
import {idReto} from './reto-catalogo'
import {retoExperienciaNuevaPara} from './reto-experience'
import {leerAgendaPersonalLista,leerAgendaPersonalGuardado,type RangoAgendaPersonal,type AgendaPersonalInput} from './reto-agenda-personal'

type Auth={status:200;actor:string;session:string;test:boolean;db:ReturnType<typeof createAdminClient>}|{status:401|403|404|503}
export function agendaPersonalRetoHabilitada(env:Record<string,string|undefined>=process.env){return env.RETO_DICIEMBRE_ENABLED==='true'&&env.SOCIAS_RETO_AGENDA_PERSONAL_ENABLED!=='false'}
async function autorizarAgenda():Promise<Auth>{
 if(!agendaPersonalRetoHabilitada())return {status:404}
 try{
  const c=await createClient(),a=await c.auth.getUser(),u=a.data.user
  if(a.error||!u||u.is_anonymous||!u.email||!u.email_confirmed_at||!idReto(u.id))return {status:401}
  const p=await c.from('perfiles').select('id,rol,estado').eq('id',u.id).maybeSingle()
  if(p.error||p.data?.id!==u.id)return {status:503}
  if(p.data.rol!=='alumna'||p.data.estado!=='activa'||!retoExperienciaNuevaPara(u.id))return {status:403}
  const test=esCuentaPrueba(u.id)
  if(test&&!permitePilotoComercialPrueba(u.id))return {status:403}
  const afiliacion=await leerMiAfiliacionReto()
  if(afiliacion.estado!=='verificada')return {status:afiliacion.estado==='error'?503:403}
  const claims=await c.auth.getClaims()
  if(claims.error||claims.data?.claims?.sub!==u.id||!idReto(claims.data?.claims?.session_id))return {status:401}
  if(!isAdminSupabaseConfigured())return {status:503}
  return {status:200,actor:u.id,session:claims.data.claims.session_id,test,db:createAdminClient()}
 }catch{return {status:503}}
}
const same=(a:Extract<Auth,{status:200}>,b:Auth)=>b.status===200&&a.actor===b.actor&&a.session===b.session&&a.test===b.test
const args=(a:Extract<Auth,{status:200}>)=>({p_actor:a.actor,p_session:a.session,p_test:a.test})
const error=(status:number)=>({status,error:status===401?'Iniciá sesión nuevamente.':status===403?'Tu agenda personal no está disponible.':status===404?'Agenda no disponible.':status===400?'Revisá los datos de tu agenda.':status===409?'La agenda cambió. Actualizá antes de volver a intentar.':status===429?'Alcanzaste el límite de elementos de esta agenda.':'No pudimos comprobar tu agenda. Volvé a intentar.'})
const actualStatus=(x:unknown)=>typeof x==='object'&&x!==null&&'status' in x?x.status:null
const errorRpc=(x:unknown)=>error(actualStatus(x)==='denied'?403:actualStatus(x)==='invalid'?400:actualStatus(x)==='stale'?409:actualStatus(x)==='limit'?429:503)

export async function leerMiAgendaPersonal(rango:RangoAgendaPersonal){
 const a=await autorizarAgenda();if(a.status!==200)return error(a.status)
 try{
  const r=await a.db.rpc('leer_reto_agenda_personal',{...args(a),p_desde:rango.desde,p_hasta:rango.hasta})
  if(r.error)return error(503)
  if(actualStatus(r.data)!=='ok')return errorRpc(r.data)
  const items=leerAgendaPersonalLista(r.data,rango)
  if(items===null)return error(503)
  if(!same(a,await autorizarAgenda()))return error(403)
  return {status:200,estado:'lista' as const,items}
 }catch{return error(503)}
}

export async function guardarMiAgendaPersonal(input:AgendaPersonalInput){
 const a=await autorizarAgenda();if(a.status!==200)return error(a.status)
 try{
  const r=await a.db.rpc('guardar_reto_agenda_personal',{...args(a),p_input:input})
  if(r.error)return error(503)
  if(actualStatus(r.data)!=='ok')return errorRpc(r.data)
  const saved=leerAgendaPersonalGuardado(r.data,input)
  if(!saved)return error(503)
  if(!same(a,await autorizarAgenda()))return error(403)
  return {status:200,estado:'lista' as const,...saved}
 }catch{return error(503)}
}
