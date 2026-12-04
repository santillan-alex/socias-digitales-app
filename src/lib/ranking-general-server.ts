import 'server-only'
import { unstable_rethrow } from 'next/navigation'
import { createClient } from './supabase/server'
import { createAdminClient, isAdminSupabaseConfigured } from './supabase/admin'
import { FILTRO_CUENTAS_PRUEBA,esCuentaPrueba } from './test-accounts'
import { rankingUsdHabilitado } from './ranking-usd'
import { rankingGeneralHabilitado,participaRankingGeneral,filasRankingGeneral,propioRankingGeneral,type FilaRankingGeneral,type RankingGeneralPropio } from './ranking-general'

type BaseEstado={estado:'deshabilitado'|'denegado'|'error'}
export type VistaRankingPropio=BaseEstado|{estado:'sin_regla'}|({estado:'listo'}&RankingGeneralPropio)
export type VistaRankingFlor=BaseEstado|{estado:'sin_regla';filas:FilaRankingGeneral[]}|{estado:'listo';filas:FilaRankingGeneral[]}
export const habilitarRankingGeneral=()=>rankingGeneralHabilitado(process.env.SOCIAS_RANKING_GENERAL_ENABLED)
export const usarFuenteRankingUsd=()=>habilitarRankingGeneral()&&rankingUsdHabilitado(process.env.SOCIAS_RANKING_USD_ENABLED)
const completos=(r:{error:unknown;data:unknown;count:number|null})=>!r.error&&Array.isArray(r.data)&&Number.isInteger(r.count)&&r.count===r.data.length

async function leerRanking(escenario:'propio'|'flor'){
 if(!habilitarRankingGeneral())return {estado:'deshabilitado'} as const
 try{
  const sesion=await createClient()
  const {data:{user},error}=await sesion.auth.getUser()
  if(error||!user||user.is_anonymous||esCuentaPrueba(user.id))return {estado:'denegado'} as const
  const perfil=await sesion.from('perfiles').select('id,rol,estado,tipo_usuario,desafio_socias_habilitada,desafio_socias_estado,socias_farmaci_habilitada').eq('id',user.id).maybeSingle()
  if(perfil.error||!perfil.data||perfil.data.id!==user.id)return {estado:'error'} as const
  if(perfil.data.estado!=='activa'||(escenario==='flor')!==(perfil.data.rol==='admin'))return {estado:'denegado'} as const
  if(escenario==='propio'){
   const [miAfiliada,miReto]=await Promise.all([
    sesion.from('accesos_afiliadas').select('usuaria_id,habilitada').eq('usuaria_id',user.id).maybeSingle(),
    sesion.from('reto_diciembre_membresias').select('usuaria_id,estado').eq('usuaria_id',user.id).maybeSingle(),
   ])
   if(miAfiliada.error||miReto.error||miAfiliada.data&&miAfiliada.data.usuaria_id!==user.id||miReto.data&&miReto.data.usuaria_id!==user.id)return {estado:'error'} as const
   const habilitada = miAfiliada.data?.habilitada===true ? new Set<string>([user.id]) : new Set<string>()
   const aprobada = miReto.data?.estado==='aprobada' ? new Set<string>([user.id]) : new Set<string>()
   if(!participaRankingGeneral(perfil.data,habilitada,aprobada))return {estado:'denegado'} as const
  }
  if(!isAdminSupabaseConfigured())return {estado:'error'} as const
  // Service reader may aggregate both cohorts and the existing private ledger,
  // but only authenticated Flor receives names; the learner gets own projection.
  // No evidence, buyer data, capture or legacy sales/comisiones are queried.
  const db=createAdminClient(),nuevaFuente=usarFuenteRankingUsd()
  const [perfiles,afiliadas,reto,politica,totales]=await Promise.all([
   db.from('perfiles').select('id,nombre,rol,estado,tipo_usuario,desafio_socias_habilitada,desafio_socias_estado,socias_farmaci_habilitada',{count:'exact'}).eq('estado','activa').neq('rol','admin').not('id','in',FILTRO_CUENTAS_PRUEBA).order('id').limit(1000),
   db.from('accesos_afiliadas').select('usuaria_id,habilitada',{count:'exact'}).eq('habilitada',true).order('usuaria_id').limit(1000),
   db.from('reto_diciembre_membresias').select('usuaria_id,estado',{count:'exact'}).eq('estado','aprobada').order('usuaria_id').limit(1000),
   nuevaFuente?Promise.resolve({data:null,error:null}):db.from('ranking_december_policy').select('points_per_usd_hundredths').eq('id','2026-12').maybeSingle(),
   db.rpc(nuevaFuente?'ranking_usd_totals':'ranking_december_totals',{}, {count:'exact'}).limit(1000),
  ])
  if(!completos(perfiles)||!completos(afiliadas)||!completos(reto)||!completos(totales)||politica.error)return {estado:'error'} as const
  const rate=politica.data?.points_per_usd_hundredths
  if(!nuevaFuente&&(politica.data&&(!Number.isInteger(rate)||rate<1||rate>10000)||!politica.data&&(totales.data?.length??0)>0))return {estado:'error'} as const
  const filas=filasRankingGeneral(perfiles.data??[],afiliadas.data??[],reto.data??[],totales.data??[])
  if(!filas)return {estado:'error'} as const
  // Recheck that the current own profile still occurs in the protected eligible
  // roster before returning anything, including an unconfigured-policy state.
  if(escenario==='propio'&&!propioRankingGeneral(filas,user.id))return {estado:'denegado'} as const
  return {estado:nuevaFuente||politica.data?'listo':'sin_regla',filas,userId:user.id} as const
 }catch(e){unstable_rethrow(e);return {estado:'error'} as const}
}
export async function leerRankingGeneralPropio():Promise<VistaRankingPropio>{
 const data=await leerRanking('propio')
 if(data.estado==='listo'){
  const own=propioRankingGeneral(data.filas,data.userId)
  return own?{estado:'listo',...own}:{estado:'denegado'}
 }
 // Nothing except the status crosses the learner projection boundary.
 return {estado:data.estado}
}
export async function leerRankingGeneralFlor():Promise<VistaRankingFlor>{
 const data=await leerRanking('flor')
 if(data.estado==='listo')return {estado:'listo',filas:data.filas}
 if(data.estado==='sin_regla')return {estado:'sin_regla',filas:data.filas}
 return {estado:data.estado}
}
