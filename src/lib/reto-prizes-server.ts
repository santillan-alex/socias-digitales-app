import 'server-only'
import {createAdminClient,isAdminSupabaseConfigured} from './supabase/admin'
import {negocioRetoHabilitado,comprobarLecturaFinancieraWhopReto} from './reto-business-server'
import {esCuentaPrueba} from './test-accounts'
import {retoExperienciaNuevaPara} from './reto-experience'
import {idReto} from './reto-catalogo'
import {esMetaReto,type PremioReto,type PremioRetoAdmin} from './reto-prizes'
import type {AuthVentasReto} from './reto-business-sales-server'

/** Called only from verified, server-side writes or the authorized cron.
 * A transient failure never changes the committed sale; the worker retries. */
export async function reconciliarPremiosReto(owner?:string):Promise<boolean>{
 if(!negocioRetoHabilitado()||!isAdminSupabaseConfigured())return false
 if(owner!==undefined){if(!idReto(owner)||esCuentaPrueba(owner)||!retoExperienciaNuevaPara(owner))return false}
 else if(process.env.VERCEL_ENV!=='production'||process.env.SOCIAS_RETO_REVOLUTION_ENABLED!=='true'||process.env.SOCIAS_RETO_DECEMBER_GENERAL_ROLLOUT_ENABLED!=='true')return false
 try{
  const db=createAdminClient()
  if(!await comprobarLecturaFinancieraWhopReto(db))return false
  const r=await db.rpc('reconcile_reto_prizes',{p_owner:owner??null})
  return !r.error&&typeof r.data==='number'&&Number.isSafeInteger(r.data)&&r.data>=0
 }catch{return false}
}
const entero=(x:unknown)=>typeof x==='string'&&/^(0|[1-9]\d{0,15})$/.test(x)&&Number.isSafeInteger(Number(x))?Number(x):null
const fecha=(x:unknown):x is string=>typeof x==='string'&&Number.isFinite(Date.parse(x))
export async function leerPremiosReto(auth:AuthVentasReto):Promise<PremioReto[]|PremioRetoAdmin[]>{
 if(!auth.admin&&auth.test)return []
 if(!await comprobarLecturaFinancieraWhopReto(auth.db))throw Error('Financial projection unavailable')
 const r=await auth.db.rpc('reto_prize_read',{p_owner:auth.admin?null:auth.user.id},{count:'exact'}).limit(1000)
 if(r.error||!Array.isArray(r.data)||r.count!==r.data.length||!auth.admin&&r.data.length>3)throw Error('Prize read unavailable')
 const seen=new Set<string>(),rows=r.data.filter((row:Record<string,unknown>)=>{
  if(!idReto(row.owner_id)||esCuentaPrueba(row.owner_id)||!auth.admin&&row.owner_id!==auth.user.id||!esMetaReto(row.threshold))throw Error('Invalid award')
  const key=row.owner_id+':'+row.threshold;if(seen.has(key))throw Error('Duplicate award');seen.add(key)
  return retoExperienciaNuevaPara(row.owner_id)
 })
 const names=new Map<string,string>()
 if(auth.admin){const ids=[...new Set<string>(rows.map(row=>row.owner_id))];for(let i=0;i<ids.length;i+=100){
  const part=ids.slice(i,i+100),p=await auth.db.from('perfiles').select('id,nombre').in('id',part)
  if(p.error||!Array.isArray(p.data)||p.data.length!==part.length)throw Error('Incomplete accounts')
  for(const x of p.data){if(!part.includes(x.id)||names.has(x.id))throw Error('Invalid accounts');names.set(x.id,typeof x.nombre==='string'&&x.nombre.trim()?x.nombre.trim().slice(0,120):'Alumna')}
 }}
 return rows.map((row:Record<string,unknown>)=>{
  if(!esMetaReto(row.threshold)||!fecha(row.achieved_at)||[row.student_read_at,row.admin_read_at,row.delivered_at].some(x=>x!==null&&!fecha(x)))throw Error('Invalid award')
  const earned=entero(row.earned_hundredths),current=entero(row.current_hundredths)
  if(earned===null||earned<row.threshold*100||row.current_hundredths!==null&&current===null)throw Error('Invalid points')
  const premio:PremioReto={meta:row.threshold,logrado:row.achieved_at,puntos:current===null?null:current/100,enRevision:current===null||current<row.threshold*100,leido:(auth.admin?row.admin_read_at:row.student_read_at)!==null,entregado:row.delivered_at as string|null}
  return auth.admin?{...premio,ownerId:String(row.owner_id),nombre:names.get(String(row.owner_id))??'Alumna'}:premio
 })
}
