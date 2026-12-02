import type {SupabaseClient} from '@supabase/supabase-js'
import {EDICION_ENCUESTA_RETO,idEncuestaReto} from './reto-encuesta'
import {retoExperienciaNuevaPara} from './reto-experience'
export const encuestaRetoHabilitada=()=>process.env.RETO_DICIEMBRE_ENABLED==='true'&&process.env.RETO_ENCUESTA_ENABLED==='true'&&process.env.RETO_ENCUESTA_SCHEMA_READY==='true'
export const encuestaRetoPara=(ownerId:string)=>encuestaRetoHabilitada()&&idEncuestaReto(ownerId)&&retoExperienciaNuevaPara(ownerId)
export type CompletitudEncuestaReto='completa'|'pendiente'|'error'|'deshabilitada'
export async function leerCompletitudEncuestaReto(db:Pick<SupabaseClient,'from'>,ownerId:string):Promise<CompletitudEncuestaReto>{
 if(!encuestaRetoHabilitada())return'deshabilitada'
 if(!idEncuestaReto(ownerId))return'error'
 if(!encuestaRetoPara(ownerId))return'deshabilitada'
 const r=await db.from('reto_encuesta_respuestas').select('usuaria_id,edicion,version_id,version,revision,completado_at').eq('usuaria_id',ownerId).eq('edicion',EDICION_ENCUESTA_RETO).maybeSingle()
 if(r.error)return'error'
 if(!r.data)return'pendiente'
 const x=r.data
 if(x.usuaria_id!==ownerId||x.edicion!==EDICION_ENCUESTA_RETO||!idEncuestaReto(x.version_id)||!Number.isInteger(x.version)||x.version<1||!Number.isInteger(x.revision)||x.revision<1)return'error'
 return x.completado_at===null?'pendiente':typeof x.completado_at==='string'&&Number.isFinite(Date.parse(x.completado_at))?'completa':'error'
}
