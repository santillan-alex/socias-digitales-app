import 'server-only'
import {unstable_rethrow} from 'next/navigation'
import {createAdminClient} from './supabase/admin'
import {estadoRetoDiciembre,retoAprendizajeHabilitado,claveVideoReto} from './reto-diciembre-server'
import {leerMiAfiliacionReto,soyInscriptaRetoDiciembreValida} from './reto-affiliate-gate-server'
import {esUuid} from './class-management'
import {retoExperienciaNuevaPara} from './reto-experience'
import {secuenciaRetoHabilitada} from './reto-class-sequence'
import {comprobarSecuenciaClaseReto} from './reto-class-sequence-server'

export type TipoClaseReto='bienvenida'|'clase'
export {retoAprendizajeHabilitado}
export type ProgresoReto={estado:'lista'|'error'|'sin_acceso'|'deshabilitado';completadas:string[]}
type ResultadoRegistro={status:number;claseId?:string;completada?:true}
// Database and application clocks can differ slightly across regions.
const clockTolerance=60_000
const validoTipo=(v:unknown):v is TipoClaseReto=>v==='bienvenida'||v==='clase'
/** Learning is self-reported by the player. It never awards financial points.
 * The caller supplies only its current published class IDs, never an owner. */
export async function leerProgresoReto(ids:readonly string[]):Promise<ProgresoReto>{
 if(!retoAprendizajeHabilitado())return {estado:'deshabilitado',completadas:[]}
 try{
  if(ids.length>1000||ids.some(id=>!esUuid(id))||new Set(ids).size!==ids.length)return {estado:'error',completadas:[]}
  const auth=await estadoRetoDiciembre()
  if(!esUuid(auth.usuariaId)||!retoExperienciaNuevaPara(auth.usuariaId))return {estado:'sin_acceso',completadas:[]}
  const pendiente=auth.estado==='pendiente'&&await soyInscriptaRetoDiciembreValida(auth.usuariaId)
  if(auth.estado!=='aprobada'&&!pendiente)return {estado:'sin_acceso',completadas:[]}
  if(!ids.length)return {estado:'lista',completadas:[]}
  if(pendiente){const q=await createAdminClient().from('reto_diciembre_clases').select('id,activo,tipo',{count:'exact'}).in('id',[...ids]).eq('activo',true).eq('tipo','bienvenida').limit(ids.length+1);if(q.error||!Array.isArray(q.data)||q.count!==ids.length||q.data.length!==ids.length||q.data.some(c=>!ids.includes(c.id)||c.activo!==true||c.tipo!=='bienvenida'))return {estado:'sin_acceso',completadas:[]}}
  const out=await createAdminClient().from('reto_diciembre_progreso').select('usuaria_id,clase_id,completada_at',{count:'exact'}).eq('usuaria_id',auth.usuariaId).in('clase_id',[...ids]).limit(ids.length+1)
  if(out.error||!Array.isArray(out.data)||out.count!==out.data.length||out.data.length>ids.length)return {estado:'error',completadas:[]}
  const completed=new Set<string>()
  for(const row of out.data){if(row.usuaria_id!==auth.usuariaId||!ids.includes(row.clase_id)||completed.has(row.clase_id)||typeof row.completada_at!=='string'||!Number.isFinite(Date.parse(row.completada_at))||Date.parse(row.completada_at)>Date.now()+clockTolerance)return {estado:'error',completadas:[]};completed.add(row.clase_id)}
  const after=await estadoRetoDiciembre()
  const vigente=after.estado==='aprobada'||after.estado==='pendiente'&&pendiente&&await soyInscriptaRetoDiciembreValida(auth.usuariaId)
  return vigente&&after.usuariaId===auth.usuariaId&&retoExperienciaNuevaPara(auth.usuariaId)?{estado:'lista',completadas:[...completed]}:{estado:'sin_acceso',completadas:[]}
 }catch(e){unstable_rethrow(e);return {estado:'error',completadas:[]}}
}
export async function registrarProgresoReto(claseId:unknown):Promise<ResultadoRegistro>{
 if(!retoAprendizajeHabilitado())return {status:503}
 if(!esUuid(claseId))return {status:400}
 try{
  const auth=await estadoRetoDiciembre()
  if(!esUuid(auth.usuariaId)||!retoExperienciaNuevaPara(auth.usuariaId))return {status:403}
  const pendiente=auth.estado==='pendiente'&&await soyInscriptaRetoDiciembreValida(auth.usuariaId)
  if(auth.estado!=='aprobada'&&!pendiente)return {status:403}
  const db=createAdminClient(),secuencia=secuenciaRetoHabilitada()
  const read=()=>db.from('reto_diciembre_clases').select('id,activo,tipo,video_key').eq('id',claseId).eq('activo',true).maybeSingle()
  const before=await read(),c=before.data
  if(before.error)return {status:503}
  if(!c||c.id!==claseId||c.activo!==true||!validoTipo(c.tipo)||!claveVideoReto(claseId,c.video_key))return {status:404}
  if(c.tipo==='clase'&&(pendiente||(await leerMiAfiliacionReto()).estado!=='verificada'))return {status:403}
  const [after,access]=await Promise.all([read(),estadoRetoDiciembre()])
  if(after.error)return {status:503}
  const vigente=access.estado==='aprobada'||access.estado==='pendiente'&&c.tipo==='bienvenida'&&await soyInscriptaRetoDiciembreValida(auth.usuariaId)
  if(!retoAprendizajeHabilitado()||!retoExperienciaNuevaPara(auth.usuariaId)||!vigente||access.usuariaId!==auth.usuariaId)return {status:403}
  if(JSON.stringify(after.data)!==JSON.stringify(c))return {status:409}
  if(secuenciaRetoHabilitada()!==secuencia)return {status:409}
  if(secuencia&&c.tipo==='clase'){
   const sec=await comprobarSecuenciaClaseReto(db,auth.usuariaId,claseId)
   if(sec!=='abierta')return {status:sec==='error'?503:403}
   const afiliacion=await leerMiAfiliacionReto()
   if(afiliacion.estado!=='verificada'||!secuenciaRetoHabilitada()||!retoAprendizajeHabilitado()||!retoExperienciaNuevaPara(auth.usuariaId))return {status:403}
  }
  // The RPC locks and rechecks the actual cohort/class before the write. Neither
  // owner nor key is accepted from the request; this also rejects replacements.
  const saved=secuencia&&c.tipo==='clase'?await db.rpc('registrar_progreso_reto_diciembre_secuencial',{p_usuaria_id:auth.usuariaId,p_clase_id:claseId,p_video_key:c.video_key}):await db.rpc(pendiente?'registrar_progreso_reto_diciembre_inscripta':'registrar_progreso_reto_diciembre',{p_usuaria_id:auth.usuariaId,p_clase_id:claseId,p_tipo:c.tipo,p_video_key:c.video_key}),r=saved.data
  if(saved.error)return {status:503}
  if(!r||r.clase_id!==claseId||typeof r.completada_at!=='string'||!Number.isFinite(Date.parse(r.completada_at))||Date.parse(r.completada_at)>Date.now()+clockTolerance)return {status:409}
  return {status:200,claseId,completada:true}
 }catch(e){unstable_rethrow(e);return {status:503}}
}
