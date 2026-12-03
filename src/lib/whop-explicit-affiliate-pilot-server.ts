import 'server-only'
import {autorizarAdmin} from './admin-auth'
import {createAdminClient} from './supabase/admin'
import {encuestaRetoPara} from './reto-encuesta-access'
import {permitePilotoComercialPrueba} from './catalogo-test-pilot'
import {propietarioPermitidoEnPiloto} from './reto-experience'
import {crearAfiliacionWhopPiloto,WHOP_AFFILIATE_CREATE_PILOT_OWNER,WHOP_AFFILIATE_CREATE_PILOT_CODE} from './whop-affiliate-create-pilot-server'
import {esResultadoCrearWhopPiloto,type EstadoCrearWhopPiloto,type ResultadoCrearWhopPiloto} from './whop-explicit-affiliate-pilot'

const owner=WHOP_AFFILIATE_CREATE_PILOT_OWNER
const table='whop_explicit_second_test_affiliate_attempt',retryTable='whop_explicit_second_test_affiliate_retry',thirdTable='whop_explicit_second_test_affiliate_third'
const retryEnabled=()=>process.env.SOCIAS_WHOP_EXPLICIT_CREATE_TEST_RETRY_ENABLED==='true'
const thirdEnabled=()=>process.env.SOCIAS_WHOP_EXPLICIT_CREATE_TEST_THIRD_ENABLED==='true'
const intentoHabilitado=():0|1|2|3=>thirdEnabled()?(retryEnabled()?3:0):retryEnabled()?2:1
const uuid=(s:unknown):s is string=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s)
function habilitado(){
 return process.env.VERCEL_ENV==='production'&&process.env.SOCIAS_WHOP_EXPLICIT_CREATE_TEST_OWNER_ID===owner
  &&process.env.SOCIAS_WHOP_AFFILIATE_RECORD_CREATE_PILOT_ENABLED==='true'&&process.env.SOCIAS_WHOP_SINGLE_CODE_PROVIDER_READ_ENABLED==='true'
  &&process.env.SOCIAS_WHOP_SINGLE_CODE_SCHEMA_READY==='true'&&process.env.SOCIAS_WHOP_OAUTH_ENABLED==='true'
  &&process.env.WHOP_OAUTH_CLIENT_ID==='app_QNNmSWRkPNwTr1'&&encuestaRetoPara(owner)&&permitePilotoComercialPrueba(owner)
  &&propietarioPermitidoEnPiloto(owner,process.env.SOCIAS_WHOP_OAUTH_PILOT_OWNER_ID,process.env.SOCIAS_WHOP_OAUTH_PILOT_OWNER_IDS)
}
async function admin(request?:Request){
 const a=await autorizarAdmin(request,64)
 if(a.error||!a.user.email||!a.user.email_confirmed_at||a.user.is_anonymous||!uuid(a.user.id))return null
 const p=await a.supabase.from('perfiles').select('id,rol,estado').eq('id',a.user.id).maybeSingle()
 if(p.error||p.data?.id!==a.user.id||p.data.rol!=='admin'||p.data.estado!=='activa')return null
 const {data,error}=await a.supabase.auth.getClaims()
 const sid=data?.claims?.session_id
 if(error||data?.claims?.sub!==a.user.id||!uuid(sid))return null
 return {actor:a.user.id,session:sid}
}
export async function leerEstadoCrearWhopPiloto():Promise<EstadoCrearWhopPiloto>{
 try{
  const a=await admin()
  if(!a)return 'denied'
  const intento=intentoHabilitado()
  if(!habilitado()||!intento)return 'disabled'
  const db=createAdminClient(),row=await db.from(table).select('outcome,claimed_by').eq('owner_id',owner).maybeSingle()
  if(row.error)return 'unavailable'
  if(intento===1){
   if(!row.data)return 'ready'
   return row.data.outcome==='claimed'||esResultadoCrearWhopPiloto(row.data.outcome)?row.data.outcome:'unavailable'
  }
  if(!row.data||row.data.claimed_by!==a.actor)return 'blocked'
  if(row.data.outcome!=='write_denied')return row.data.outcome==='claimed'||esResultadoCrearWhopPiloto(row.data.outcome)?row.data.outcome:'unavailable'
  const retry=await db.from(retryTable).select('outcome,claimed_by').eq('owner_id',owner).maybeSingle()
  if(retry.error)return 'unavailable'
  if(intento===2){
   if(!retry.data)return 'retry_ready'
   return retry.data.outcome==='claimed'||esResultadoCrearWhopPiloto(retry.data.outcome)?retry.data.outcome:'unavailable'
  }
  if(!retry.data||retry.data.claimed_by!==a.actor)return 'blocked'
  if(retry.data.outcome!=='write_denied')return retry.data.outcome==='claimed'||esResultadoCrearWhopPiloto(retry.data.outcome)?retry.data.outcome:'unavailable'
  const third=await db.from(thirdTable).select('outcome').eq('owner_id',owner).maybeSingle()
  if(third.error)return 'unavailable'
  if(!third.data)return 'third_ready'
  return third.data.outcome==='claimed'||esResultadoCrearWhopPiloto(third.data.outcome)?third.data.outcome:'unavailable'
 }catch{return 'unavailable'}
}

/** No user-controlled account selection; only a one-time, admin-initiated test.
 * A claim commits before the provider call, including irrecoverable ambiguity.
 * Approval of the Reto is deliberately left to the owner's normal reverify. */
export async function ejecutarCrearWhopPiloto(request:Request,intento:1|2|3=1):Promise<EstadoCrearWhopPiloto>{
 try{
  const a=await admin(request)
  if(!a)return 'denied'
  // Stale confirmations can never consume a later, separately authorized
  // attempt just because a deployment enabled a new flag.
  if(!habilitado()||(intento!==1&&intento!==2&&intento!==3)||intentoHabilitado()!==intento)return 'disabled'
  const db=createAdminClient(),selectedTable=intento===3?thirdTable:intento===2?retryTable:table
  const claim=await db.rpc(intento===3?'claim_whop_explicit_second_test_affiliate_third':intento===2?'claim_whop_explicit_second_test_affiliate_retry':'claim_whop_explicit_second_test_affiliate_attempt',{p_actor:a.actor,p_session:a.session})
  if(claim.error||!claim.data||typeof claim.data!=='object')return 'unavailable'
  const {status,user_id:uid}=claim.data as {status?:unknown;user_id?:unknown}
  if(status==='denied'||status==='blocked'||status==='attempt_exists')return status
  if(status!=='claimed'||typeof uid!=='string'||!/^user_[A-Za-z0-9]{1,80}$/.test(uid))return 'unavailable'
  // If flags were removed, keep the claim and do not touch the merchant.
  let outcome:ResultadoCrearWhopPiloto='write_unconfirmed'
  if(habilitado()&&intentoHabilitado()===intento){
   try{const result=await crearAfiliacionWhopPiloto({ownerId:owner,userId:uid,code:WHOP_AFFILIATE_CREATE_PILOT_CODE});if(esResultadoCrearWhopPiloto(result))outcome=result}catch{/* uncertain, never re-run */}
  }else outcome='blocked'
  // If this write is uncertain, the prior durable claim still prohibits retries.
  const finished=await db.from(selectedTable).update({outcome,finished_at:new Date().toISOString()}).eq('owner_id',owner).eq('outcome','claimed').select('outcome').maybeSingle()
  return !finished.error&&finished.data?.outcome===outcome?outcome:'claimed'
 }catch{return 'unavailable'}
}
