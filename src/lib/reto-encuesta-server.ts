import 'server-only'
import {createClient} from './supabase/server'
import {createAdminClient,isAdminSupabaseConfigured} from './supabase/admin'
import {encuestaRetoHabilitada,encuestaRetoPara} from './reto-encuesta-access'
import {EDICION_ENCUESTA_RETO,PLANTILLA_ENCUESTA_RETO,definicionEncuestaReto,versionEncuestaReto,respuestaEncuestaReto,entradaRespuestaReto,normalizarRespuestaReto,estadoRespuestasReto,idEncuestaReto,type RespuestaEncuestaReto,type VersionEncuestaReto} from './reto-encuesta'
import {FILTRO_CUENTAS_PRUEBA,esCuentaPrueba} from './test-accounts'
export {encuestaRetoHabilitada,encuestaRetoPara,leerCompletitudEncuestaReto} from './reto-encuesta-access'
const CAMPOS_VERSION='id,edicion,version,revision,estado,activa,definicion'
const CAMPOS_RESPUESTA='usuaria_id,edicion,version_id,version,revision,respuestas,respondidas,omitidas,completado_at,actualizado_at'
type Sesion=Awaited<ReturnType<typeof createClient>>
type Acceso={status:number;db:Sesion;ownerId?:string;nombre?:string}
async function acceso(admin=false):Promise<Acceso>{
 const db=await createClient(),auth=await db.auth.getUser(),user=auth.data.user
 if(auth.error||!user||user.is_anonymous)return{status:401,db}
 if(!user.email_confirmed_at)return{status:403,db}
 const p=await db.from('perfiles').select('id,rol,estado,nombre').eq('id',user.id).maybeSingle()
 if(p.error||p.data?.id!==user.id)return{status:503,db}
 if(admin?p.data.rol!=='admin':p.data.rol==='admin'||p.data.estado!=='activa')return{status:403,db}
 return{status:200,db,ownerId:user.id,nombre:typeof p.data.nombre==='string'?p.data.nombre:''}
}
export type FormularioEncuestaReto={status:number;version?:VersionEncuestaReto;respuesta?:RespuestaEncuestaReto|null;userId?:string;nombreInicial?:string}
async function leerFormulario(db:Sesion,ownerId:string):Promise<FormularioEncuestaReto>{
 const answer=await db.from('reto_encuesta_respuestas').select(CAMPOS_RESPUESTA).eq('usuaria_id',ownerId).eq('edicion',EDICION_ENCUESTA_RETO).maybeSingle()
 if(answer.error)return{status:503}
 const respuesta=answer.data?respuestaEncuestaReto(answer.data,ownerId):null
 if(answer.data&&!respuesta)return{status:503}
 let q=db.from('reto_encuesta_versiones').select(CAMPOS_VERSION).eq('edicion',EDICION_ENCUESTA_RETO).eq('estado','publicada')
 q=respuesta?q.eq('id',respuesta.versionId):q.eq('activa',true)
 const r=await q.maybeSingle(),version=r.data?versionEncuestaReto(r.data):null
 if(r.error||!version||respuesta&&respuesta.version!==version.version)return{status:503}
 if(respuesta&&(Object.keys(respuesta.respuestas).some(id=>!version.definicion.preguntas.some(p=>p.id===id))||respuesta.respondidas.some(id=>!(id in respuesta.respuestas))))return{status:503}
 return{status:200,version,respuesta,userId:ownerId}
}
export async function leerMiEncuestaReto():Promise<FormularioEncuestaReto>{
 if(!encuestaRetoHabilitada())return{status:503}
 const s=await acceso();if(s.status!==200||!s.ownerId)return{status:s.status}
 if(!encuestaRetoPara(s.ownerId))return{status:404}
 return{...await leerFormulario(s.db,s.ownerId),nombreInicial:s.nombre}
}
const igual=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
export async function guardarMiEncuestaReto(raw:unknown){
 const input=entradaRespuestaReto(raw);if(!input)return{status:400,error:'Revisá tu respuesta.'}
 if(!encuestaRetoHabilitada()||!isAdminSupabaseConfigured())return{status:503,error:'La encuesta no está disponible.'}
 const s=await acceso();if(s.status!==200||!s.ownerId)return{status:s.status,error:'Ingresá con tu cuenta activa y correo confirmado.'}
 if(!encuestaRetoPara(s.ownerId))return{status:403,error:'La bienvenida de esta edición no está habilitada para esta cuenta.'}
 const actual=await leerFormulario(s.db,s.ownerId),{version,respuesta}=actual
 if(actual.status!==200||!version)return{status:503,error:'No pudimos cargar tu encuesta. Actualizá para volver a intentar.'}
 if(version.id!==input.versionId||(respuesta?.revision??null)!==input.expected)return{status:409,error:'Tu encuesta cambió. Actualizá antes de continuar.'}
 const contexto={userId:s.ownerId,supabaseUrl:process.env.NEXT_PUBLIC_SUPABASE_URL!},respuestas={...(respuesta?.respuestas??{})},respondidas=[...(respuesta?.respondidas??[])],omitidas=[...(respuesta?.omitidas??[])]
 const actualEstado=estadoRespuestasReto(version.definicion,respuestas,respondidas,omitidas,contexto),p=version.definicion.preguntas.find(x=>x.id===input.preguntaId)
 const posicion=actualEstado.visibles.findIndex(x=>x.id===input.preguntaId),limite=actualEstado.siguiente?actualEstado.visibles.findIndex(x=>x.id===actualEstado.siguiente):actualEstado.visibles.length
 if(!p||posicion<0||posicion>limite)return{status:409,error:'Completá las preguntas anteriores primero.'}
 try{respuestas[p.id]=normalizarRespuestaReto(p,input.valor,input.omitir,contexto)}catch(e){return{status:400,error:e instanceof Error?e.message:'Revisá tu respuesta.'}}
 if(!respondidas.includes(p.id))respondidas.push(p.id)
 const anteriores=omitidas.filter(id=>id!==p.id);if(input.omitir)anteriores.push(p.id)
 const siguiente=estadoRespuestasReto(version.definicion,respuestas,respondidas,anteriores,contexto)
 const admin=createAdminClient(),r=await admin.rpc('guardar_encuesta_reto',{p_actor:s.ownerId,p_version_id:version.id,p_esperado:input.expected,p_respuestas:respuestas,p_respondidas:respondidas,p_omitidas:anteriores,p_completa:siguiente.completa})
 if(r.error||r.data!=='guardado')return{status:r.data==='conflicto'?409:503,error:'No pudimos confirmar el guardado. Actualizá antes de reintentar.'}
 const check=await leerFormulario(s.db,s.ownerId),saved=check.respuesta
 const order=(value:Record<string,unknown>)=>Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)))
 if(check.status!==200||!saved||saved.versionId!==version.id||saved.revision!==(input.expected??0)+1||!igual(order(saved.respuestas),order(respuestas))||!igual(saved.respondidas,respondidas)||!igual(saved.omitidas,anteriores)||Boolean(saved.completadoAt)!==siguiente.completa)return{status:503,error:'No pudimos confirmar el guardado. Actualizá antes de reintentar.'}
 // The first saved answer already records the enrollment intent atomically.
 // A final read confirms only admission, never Whop/catalog approval. Older
 // completed records with no membership fall back to the existing registration route.
 let inscripcionConfirmada=false
 if(siguiente.completa){
  try{
   const m=await s.db.from('reto_diciembre_membresias').select('usuaria_id,estado').eq('usuaria_id',s.ownerId).maybeSingle()
   inscripcionConfirmada=!m.error&&m.data?.usuaria_id===s.ownerId&&(m.data.estado==='pendiente'||m.data.estado==='aprobada')
  }catch{/* Existing registration route safely recovers missing/unavailable rows. */}
 }
 return{status:200,respuesta:saved,siguiente:siguiente.siguiente,completa:siguiente.completa,...(siguiente.completa?{inscripcionConfirmada}:{})}
}
export type FilaEncuestaReto=RespuestaEncuestaReto&{nombre:string}
export async function leerAdminEncuestaReto(){
 if(!encuestaRetoHabilitada())return{status:503,versiones:[] as VersionEncuestaReto[],filas:[] as FilaEncuestaReto[]}
 const s=await acceso(true);if(s.status!==200)return{status:s.status,versiones:[] as VersionEncuestaReto[],filas:[] as FilaEncuestaReto[]}
 const versions=await s.db.from('reto_encuesta_versiones').select(CAMPOS_VERSION).eq('edicion',EDICION_ENCUESTA_RETO).order('version',{ascending:false}).limit(200)
 if(versions.error||!versions.data||versions.data.length>=200)return{status:503,versiones:[] as VersionEncuestaReto[],filas:[] as FilaEncuestaReto[]}
 const versiones=versions.data.map(versionEncuestaReto);if(versiones.some(v=>!v))return{status:503,versiones:[] as VersionEncuestaReto[],filas:[] as FilaEncuestaReto[]}
 const filas:FilaEncuestaReto[]=[]
 for(let offset=0;offset<10000;offset+=500){
  const r=await s.db.from('reto_encuesta_respuestas').select(CAMPOS_RESPUESTA+',perfiles(nombre)').eq('edicion',EDICION_ENCUESTA_RETO).not('usuaria_id','in',FILTRO_CUENTAS_PRUEBA).order('usuaria_id').range(offset,offset+499)
  if(r.error||!r.data)return{status:503,versiones:[] as VersionEncuestaReto[],filas:[] as FilaEncuestaReto[]}
  for(const value of r.data as unknown[]){
   if(!value||typeof value!=='object'||Array.isArray(value))return{status:503,versiones:[] as VersionEncuestaReto[],filas:[] as FilaEncuestaReto[]}
   const raw=value as Record<string,unknown>,ownerId=typeof raw.usuaria_id==='string'?raw.usuaria_id:''
   if(esCuentaPrueba(ownerId))continue
   const row=respuestaEncuestaReto(raw,ownerId);if(!row||!versiones.some(v=>v?.id===row.versionId))return{status:503,versiones:[] as VersionEncuestaReto[],filas:[] as FilaEncuestaReto[]}
   const profile=Array.isArray(raw.perfiles)?raw.perfiles[0]:raw.perfiles,p=profile&&typeof profile==='object'?profile as Record<string,unknown>:null
   filas.push({...row,nombre:typeof p?.nombre==='string'?p.nombre:'Socia'})
  }
  if(r.data.length<500)return{status:200,versiones:versiones as VersionEncuestaReto[],filas}
 }
 return{status:503,versiones:[] as VersionEncuestaReto[],filas:[] as FilaEncuestaReto[]}
}
export async function guardarVersionEncuestaReto(raw:unknown){
 if(!encuestaRetoHabilitada()||!isAdminSupabaseConfigured())return{status:503,error:'La encuesta no está disponible.'}
 const s=await acceso(true);if(s.status!==200||!s.ownerId)return{status:s.status,error:'Esta acción es solo para el equipo de Flor.'}
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return{status:400,error:'Revisá el formulario.'}
 const e=raw as Record<string,unknown>,action=e.action
 if(!['crear','guardar','publicar'].includes(String(action)))return{status:400,error:'Acción no válida.'}
 if(action==='crear'){
  if(Object.keys(e).some(k=>!['action','baseId'].includes(k))||!(e.baseId===null||idEncuestaReto(e.baseId)))return{status:400,error:'Revisá la versión de base.'}
  let definicion=PLANTILLA_ENCUESTA_RETO
  if(e.baseId){const r=await s.db.from('reto_encuesta_versiones').select(CAMPOS_VERSION).eq('id',e.baseId).eq('edicion',EDICION_ENCUESTA_RETO).maybeSingle(),base=r.data?versionEncuestaReto(r.data):null;if(r.error||!base)return{status:409,error:'La versión de base ya no está disponible.'};definicion=base.definicion}
  const r=await createAdminClient().rpc('crear_version_encuesta_reto',{p_actor:s.ownerId,p_definicion:definicion})
  if(r.error||!idEncuestaReto(r.data))return{status:503,error:'No pudimos confirmar la nueva versión. Actualizá antes de reintentar.'}
  const check=await s.db.from('reto_encuesta_versiones').select(CAMPOS_VERSION).eq('id',r.data).maybeSingle(),version=check.data?versionEncuestaReto(check.data):null
  return !check.error&&version&&version.estado==='borrador'?{status:200,version}:{status:503,error:'No pudimos confirmar la nueva versión. Actualizá antes de reintentar.'}
 }
 if(Object.keys(e).some(k=>!['action','id','expected','definicion'].includes(k))||!idEncuestaReto(e.id)||typeof e.expected!=='number'||!Number.isSafeInteger(e.expected)||e.expected<1)return{status:400,error:'Revisá la versión.'}
 const d=action==='guardar'?definicionEncuestaReto(e.definicion):null
 if(action==='guardar'&&!d)return{status:400,error:'Revisá las preguntas, opciones y condiciones.'}
 const current=await s.db.from('reto_encuesta_versiones').select(CAMPOS_VERSION).eq('id',e.id).eq('edicion',EDICION_ENCUESTA_RETO).maybeSingle(),draft=current.data?versionEncuestaReto(current.data):null
 if(current.error||!draft||draft.estado!=='borrador'||draft.revision!==e.expected)return{status:409,error:'La versión cambió. Actualizá antes de continuar.'}
 const r=await createAdminClient().rpc('editar_version_encuesta_reto',{p_actor:s.ownerId,p_id:e.id,p_esperado:e.expected,p_definicion:d,p_publicar:action==='publicar'})
 if(r.error||r.data!=='guardado')return{status:r.data==='conflicto'?409:503,error:'No pudimos confirmar el cambio. Actualizá antes de reintentar.'}
 const check=await s.db.from('reto_encuesta_versiones').select(CAMPOS_VERSION).eq('id',e.id).maybeSingle(),version=check.data?versionEncuestaReto(check.data):null
 return !check.error&&version&&version.revision===e.expected+1&&(action!=='guardar'||igual(version.definicion,d))&&(action!=='publicar'||version.estado==='publicada'&&version.activa)?{status:200,version}:{status:503,error:'No pudimos confirmar el cambio. Actualizá antes de reintentar.'}
}
