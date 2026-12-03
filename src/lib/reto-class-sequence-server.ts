import 'server-only'
import {esUuid} from './class-management'
import {clasesDesbloqueadasReto,type ClaseSecuenciaReto} from './reto-class-sequence'
import type {createAdminClient} from './supabase/admin'

type Db=ReturnType<typeof createAdminClient>
export type EstadoSecuenciaReto='abierta'|'bloqueada'|'error'
const maxClases=1000,clockTolerance=60_000

/** Only callers with a verified own member and current Whop affiliation may
 * check a regular lesson. No owner or progress is accepted from the client.
 * Read the exact complete published set, and fail closed rather than treating
 * a failed/truncated progress read as an empty set. */
export async function comprobarSecuenciaClaseReto(db:Db,ownerId:string,claseId:string):Promise<EstadoSecuenciaReto>{
 if(!esUuid(ownerId)||!esUuid(claseId))return 'error'
 try{
  const r=await db.from('reto_diciembre_clases').select('id,orden,activo,tipo',{count:'exact'}).eq('activo',true).eq('tipo','clase').order('orden').order('id').limit(maxClases)
  if(r.error||!Array.isArray(r.data)||r.count!==r.data.length||r.data.length>maxClases)return 'error'
  const clases:ClaseSecuenciaReto[]=[],ids=new Set<string>()
  for(const c of r.data){
   if(!esUuid(c.id)||ids.has(c.id)||typeof c.orden!=='number'||!Number.isInteger(c.orden)||c.orden<0||c.orden>9999||c.activo!==true||c.tipo!=='clase')return 'error'
   ids.add(c.id);clases.push({id:c.id,orden:c.orden,activo:true})
  }
  if(!ids.has(claseId))return 'bloqueada'
  const p=await db.from('reto_diciembre_progreso').select('usuaria_id,clase_id,completada_at',{count:'exact'}).eq('usuaria_id',ownerId).in('clase_id',[...ids]).limit(ids.size+1)
  if(p.error||!Array.isArray(p.data)||p.count!==p.data.length||p.data.length>ids.size)return 'error'
  const completed=new Set<string>()
  for(const row of p.data){
   if(row.usuaria_id!==ownerId||!ids.has(row.clase_id)||completed.has(row.clase_id)||typeof row.completada_at!=='string'||!Number.isFinite(Date.parse(row.completada_at))||Date.parse(row.completada_at)>Date.now()+clockTolerance)return 'error'
   completed.add(row.clase_id)
  }
  return clasesDesbloqueadasReto(clases,completed,true,true).has(claseId)?'abierta':'bloqueada'
 }catch{return 'error'}
}
