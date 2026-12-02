import {NextResponse} from 'next/server'
import {autorizarAdmin} from '@/lib/admin-auth'
import {createAdminClient} from '@/lib/supabase/admin'
import {retoDiciembreHabilitado,retoAprendizajeHabilitado,fichaReto,claveVideoReto} from '@/lib/reto-diciembre-server'
import {esUuid} from '@/lib/class-management'
import {encuestaRetoPara,leerCompletitudEncuestaReto} from '@/lib/reto-encuesta-access'
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
function filaVideo(value:unknown):value is {id:string;video_key:string|null;tipo?:'bienvenida'|'clase'}{
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const row=value as Record<string,unknown>
 return esUuid(row.id)&&(row.video_key===null||typeof row.video_key==='string')&&(row.tipo===undefined||row.tipo==='bienvenida'||row.tipo==='clase')
}
export async function POST(request:Request){
 if(!retoDiciembreHabilitado())return json({error:'Reto no disponible.'},503)
 const auth=await autorizarAdmin(request)
 if(auth.error)return auth.error
 try{
  const input=await request.json()
  if(!input||typeof input!=='object'||Array.isArray(input))return json({error:'Solicitud no válida.'},400)
  if(Object.hasOwn(input,'tipo')&&!retoAprendizajeHabilitado())return json({error:'La organización de bienvenida todavía no está habilitada.'},503)
  const db=createAdminClient()
  if(input.action==='aprobar'||input.action==='revocar'){
   if(!esUuid(input.id))return json({error:'Solicitud no válida.'},400)
   if(input.action==='aprobar'){
    const identidad=await db.auth.admin.getUserById(input.id)
    if(identidad.error||!identidad.data.user||identidad.data.user.is_anonymous||!identidad.data.user.email_confirmed_at)return json({error:'El correo de esta cuenta no está confirmado.'},409)
    if(encuestaRetoPara(input.id)){
     const encuesta=await leerCompletitudEncuestaReto(db,input.id)
     if(encuesta!=='completa')return json({error:encuesta==='pendiente'?'Falta completar la encuesta de esta edición.':'No pudimos comprobar la encuesta de esta edición.'},encuesta==='pendiente'?409:503)
    }
   }
   const estado=input.action==='aprobar'?'aprobada':'revocada'
   const {data,error}=await db.rpc(encuestaRetoPara(input.id)?'revisar_reto_diciembre_con_encuesta_reto':'revisar_reto_diciembre',{p_usuaria_id:input.id,p_estado:estado})
   if(error||data!==estado)return json({error:'No se confirmó el cambio. Recargá y revisá.'},409)
   return json({estado})
  }
  if(input.action==='crear'){
   const ficha=fichaReto(input)
   if(!ficha)return json({error:'Revisá los datos de la clase.'},400)
   const {data,error}=await db.from('reto_diciembre_clases').insert({...ficha,activo:false}).select('id').single()
   if(error||!data)return json({error:'No se confirmó la ficha. Recargá antes de reintentar.'},503)
   return json({id:data.id})
  }
  if(!esUuid(input.id))return json({error:'Clase no válida.'},400)
  if(input.action==='editar'){
   const ficha=fichaReto(input)
   if(!ficha)return json({error:'Revisá los datos de la clase.'},400)
   const {data,error}=await db.from('reto_diciembre_clases').update(ficha).eq('id',input.id).select('id').maybeSingle()
   if(error?.code==='23505')return json({error:'Ya hay una bienvenida publicada. Retirala antes de publicar otra.'},409)
   if(error||!data)return json({error:'No se confirmó el cambio. Recargá y revisá.'},503)
   return json({id:data.id})
  }
  if(input.action==='publicar'||input.action==='retirar'){
   const lectura=await db.from('reto_diciembre_clases').select(retoAprendizajeHabilitado()?'id,video_key,tipo':'id,video_key').eq('id',input.id).maybeSingle()
   const data:unknown=lectura.data
   if(lectura.error||!filaVideo(data)||data.id!==input.id)return json({error:'Clase no disponible.'},404)
   const activo=input.action==='publicar'
   if(retoAprendizajeHabilitado()&&data.tipo!=='bienvenida'&&data.tipo!=='clase')return json({error:'No pudimos comprobar el tipo de clase.'},503)
   if(activo&&!claveVideoReto(input.id,data.video_key))return json({error:'Cargá el video privado antes de publicar.'},409)
   let update=db.from('reto_diciembre_clases').update({activo}).eq('id',input.id)
   if(activo)update=update.eq('video_key',data.video_key)
   if(retoAprendizajeHabilitado())update=update.eq('tipo',data.tipo)
   const saved=await update.select('id,activo').maybeSingle()
   if(saved.error?.code==='23505')return json({error:'Ya hay una bienvenida publicada. Retirala antes de publicar otra.'},409)
   if(saved.error||saved.data?.activo!==activo)return json({error:'No se confirmó el cambio. Recargá y revisá.'},409)
   return json({activo})
  }
  return json({error:'Acción no válida.'},400)
 }catch{return json({error:'No pudimos comprobar los cambios. Recargá antes de reintentar.'},503)}
}
