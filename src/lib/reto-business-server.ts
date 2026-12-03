import 'server-only'
import {createHash} from 'node:crypto'
import {unstable_rethrow} from 'next/navigation'
import {createClient} from './supabase/server'
import {createAdminClient,isAdminSupabaseConfigured} from './supabase/admin'
import {leerMiAfiliacionReto} from './reto-affiliate-gate-server'
import {esCuentaPrueba} from './test-accounts'
import {permitePilotoComercialPrueba} from './catalogo-test-pilot'
import {idReto} from './reto-catalogo'
import {retoExperienciaNuevaPara} from './reto-experience'
import {negocioRetoDesconocido,resumirNegocioReto,type NegocioReto} from './reto-business'

export type VistaNegocioReto={estado:'listo'|'vista_previa'|'deshabilitado'|'denegado'|'error';negocio:NegocioReto}
export type FilaRankingNegocioReto={nombre:string;puntos:number;posicion:number|null;esMiCuenta:boolean}
export type VistaRankingNegocioReto={estado:'listo'|'deshabilitado'|'denegado'|'error';filas:FilaRankingNegocioReto[]}
export const negocioRetoHabilitado=()=>process.env.SOCIAS_RETO_BUSINESS_ENABLED==='true'&&process.env.SOCIAS_RETO_BUSINESS_SCHEMA_READY==='true'
const unknown=(estado:VistaNegocioReto['estado']):VistaNegocioReto=>({estado,negocio:negocioRetoDesconocido()})
export function hashReferenciaNegocioReto(provider:string,reference:string){return createHash('sha256').update(provider+'\n'+reference).digest('hex')}

/** If any Whop ingestion mode is configured, a missing quarantine read
 * migration must not masquerade as current verified revenue. Manual-only
 * deployments do not acquire an unrelated provider dependency. */
export async function comprobarLecturaFinancieraWhopReto(db:ReturnType<typeof createAdminClient>,env=process.env):Promise<boolean>{
 if(![env.SOCIAS_RETO_WHOP_SYNC_ENABLED,env.SOCIAS_RETO_WHOP_INBOX_ENABLED,env.SOCIAS_RETO_WHOP_AUTO_WORKER_ENABLED,env.SOCIAS_RETO_WHOP_AUTO_QUARANTINE_READY].includes('true'))return true
 try{const r=await db.rpc('reto_whop_financial_reads_ready');return !r.error&&r.data===true}catch{return false}
}

/** A learner receives only her own verified totals, never another account's
 * receipt, payment IDs, name, identity evidence or ledger rows. */
export async function leerMiNegocioReto():Promise<VistaNegocioReto>{
 if(!negocioRetoHabilitado())return unknown('deshabilitado')
 try{
  const session=await createClient(),auth=await session.auth.getUser(),user=auth.data.user
  if(auth.error||!user||user.is_anonymous||!user.email||!user.email_confirmed_at||!idReto(user.id)||!retoExperienciaNuevaPara(user.id))return unknown('denegado')
  const profile=await session.from('perfiles').select('id,rol,estado').eq('id',user.id).maybeSingle()
  if(profile.error||profile.data?.id!==user.id)return unknown('error')
  if(profile.data.rol!=='alumna'||profile.data.estado!=='activa')return unknown('denegado')
  // QA reads only the separate own test projection, never the real ranking.
  // Its pilot permission does not replace approved cohort + live affiliation.
  const preview=esCuentaPrueba(user.id)
  if(preview&&!permitePilotoComercialPrueba(user.id)||(await leerMiAfiliacionReto()).estado!=='verificada')return unknown('denegado')
  if(!isAdminSupabaseConfigured())return unknown('error')
  const db=createAdminClient();if(!await comprobarLecturaFinancieraWhopReto(db))return unknown('error')
  const result=await db.rpc(preview?'reto_business_test_totals':'reto_business_totals',{p_owner:user.id})
  if(result.error||!Array.isArray(result.data)||result.data.length!==1)return unknown('error')
  const row=result.data[0]
  if(row&&row.owner_id!==user.id)return unknown('error')
  const totals=resumirNegocioReto(row)
  if(!totals)return unknown('error')
  const [again,access]=await Promise.all([session.auth.getUser(),leerMiAfiliacionReto()])
  if(again.error||again.data.user?.id!==user.id||again.data.user.is_anonymous||!again.data.user.email_confirmed_at||access.estado!=='verificada'||!retoExperienciaNuevaPara(user.id))return unknown('denegado')
  return {estado:preview?'vista_previa':'listo',negocio:totals}
 }catch(e){unstable_rethrow(e);return unknown('error')}
}

/** Cohort-only ranking; names and points only. All receipts, commissions,
 * provider identities and transaction references stay behind the service. */
export async function leerRankingNegocioReto():Promise<VistaRankingNegocioReto>{
 const fail=(estado:VistaRankingNegocioReto['estado']):VistaRankingNegocioReto=>({estado,filas:[]})
 if(!negocioRetoHabilitado())return fail('deshabilitado')
 try{
  const session=await createClient(),auth=await session.auth.getUser(),user=auth.data.user
  if(auth.error||!user||user.is_anonymous||!user.email||!user.email_confirmed_at||!idReto(user.id)||!retoExperienciaNuevaPara(user.id)||esCuentaPrueba(user.id))return fail('denegado')
  if((await leerMiAfiliacionReto()).estado!=='verificada')return fail('denegado')
  if(!isAdminSupabaseConfigured())return fail('error')
  const db=createAdminClient();if(!await comprobarLecturaFinancieraWhopReto(db))return fail('error')
  const totals=await db.rpc('reto_business_totals',{}, {count:'exact'}).limit(1000)
  if(totals.error||!Array.isArray(totals.data)||totals.count!==totals.data.length||totals.data.length>1000)return fail('error')
  const included=totals.data.filter((r:Record<string,unknown>)=>retoExperienciaNuevaPara(r.owner_id))
  const ids=included.map((r:Record<string,unknown>)=>r.owner_id)
  if(ids.some((id:unknown)=>!idReto(id)||esCuentaPrueba(String(id)))||new Set(ids).size!==ids.length||!ids.includes(user.id))return fail('error')
  const names=new Map<string,string>()
  for(let offset=0;offset<ids.length;offset+=100){
   const part=ids.slice(offset,offset+100),profiles=await db.from('perfiles').select('id,nombre').in('id',part).eq('estado','activa').eq('rol','alumna')
   if(profiles.error||!Array.isArray(profiles.data)||profiles.data.length!==part.length)return fail('error')
   for(const p of profiles.data){if(!part.includes(p.id)||names.has(p.id)||typeof p.nombre!=='string'||!p.nombre.trim())return fail('error');names.set(p.id,p.nombre.trim().slice(0,120))}
  }
  const rows:{id:string;summary:NegocioReto}[]=[]
  for(const row of included){const summary=resumirNegocioReto(row);if(!summary||summary.puntos===null)return fail('error');rows.push({id:String(row.owner_id),summary})}
  rows.sort((a,b)=>b.summary.puntos!-a.summary.puntos!||names.get(a.id)!.localeCompare(names.get(b.id)!,'es-AR')||a.id.localeCompare(b.id))
  let previous:number|null=null,position=0
  const result=rows.map((row,index)=>{
   const points=row.summary.puntos!
   if(points!==previous){previous=points;position=index+1}
   return {nombre:names.get(row.id)!,puntos:points,posicion:points>0?position:null,esMiCuenta:row.id===user.id}
  })
  const [again,access]=await Promise.all([session.auth.getUser(),leerMiAfiliacionReto()])
  if(again.error||again.data.user?.id!==user.id||again.data.user.is_anonymous||!again.data.user.email_confirmed_at||access.estado!=='verificada'||!retoExperienciaNuevaPara(user.id))return fail('denegado')
  return {estado:'listo',filas:result}
 }catch(e){unstable_rethrow(e);return fail('error')}
}
