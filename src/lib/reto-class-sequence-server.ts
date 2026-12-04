import 'server-only'
import {esUuid} from './class-management'
import {clasesDesbloqueadasReto,type ClaseSecuenciaReto} from './reto-class-sequence'
import type {createAdminClient} from './supabase/admin'

type Db=ReturnType<typeof createAdminClient>
export type EstadoSecuenciaReto='abierta'|'bloqueada'|'error'
const maxClases=1000,clockTolerance=60_000

/** Only callers with a verified own member and current Whop affiliation may
 * check a regular lesson. Free modules are independently available. Read the
 * current assignment and exact module before checking own progress. */
export async function comprobarSecuenciaClaseReto(db:Db,ownerId:string,claseId:string):Promise<EstadoSecuenciaReto>{
 if(!esUuid(ownerId)||!esUuid(claseId))return 'error'
 try{
  const r=await db.from('reto_diciembre_clases').select('id,orden,activo,tipo,modulo_id',{count:'exact'}).eq('activo',true).eq('tipo','clase').order('orden').order('id').limit(maxClases)
  if(r.error||!Array.isArray(r.data)||r.count!==r.data.length||r.data.length>maxClases)return 'error'
  const clases:ClaseSecuenciaReto[]=[],ids=new Set<string>()
  for(const c of r.data){
   if(!esUuid(c.id)||ids.has(c.id)||typeof c.orden!=='number'||!Number.isInteger(c.orden)||c.orden<0||c.orden>9999||c.activo!==true||c.tipo!=='clase'||!esUuid(c.modulo_id))return 'error'
   ids.add(c.id);clases.push({id:c.id,orden:c.orden,activo:true,moduloId:c.modulo_id})
  }
  const actual=clases.find(c=>c.id===claseId)
  if(!actual)return 'bloqueada'
  const mod=await db.from('reto_diciembre_modulos').select('id,acceso').eq('id',actual.moduloId).maybeSingle()
  if(mod.error||!mod.data||mod.data.id!==actual.moduloId||mod.data.acceso!=='libre'&&mod.data.acceso!=='secuencial')return 'error'
  if(mod.data.acceso==='libre')return 'abierta'
  const propias=clases.filter(c=>c.moduloId===actual.moduloId),propiasIds=new Set(propias.map(c=>c.id))
  const p=await db.from('reto_diciembre_progreso').select('usuaria_id,clase_id,completada_at',{count:'exact'}).eq('usuaria_id',ownerId).in('clase_id',[...propiasIds]).limit(propiasIds.size+1)
  if(p.error||!Array.isArray(p.data)||p.count!==p.data.length||p.data.length>propiasIds.size)return 'error'
  const completed=new Set<string>()
  for(const row of p.data){
   if(row.usuaria_id!==ownerId||!propiasIds.has(row.clase_id)||completed.has(row.clase_id)||typeof row.completada_at!=='string'||!Number.isFinite(Date.parse(row.completada_at))||Date.parse(row.completada_at)>Date.now()+clockTolerance)return 'error'
   completed.add(row.clase_id)
  }
  return clasesDesbloqueadasReto(propias,completed,true,true).has(claseId)?'abierta':'bloqueada'
 }catch{return 'error'}
}
