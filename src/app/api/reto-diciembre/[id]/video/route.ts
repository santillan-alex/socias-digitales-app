import {NextResponse} from 'next/server'
import {estadoRetoDiciembre,claveVideoReto,retoAprendizajeHabilitado} from '@/lib/reto-diciembre-server'
import {createAdminClient} from '@/lib/supabase/admin'
import {esUuid} from '@/lib/class-management'
import {firmarVideoReto,r2Configurado} from '@/lib/r2-upload'
import {leerMiAfiliacionReto,soyInscriptaRetoDiciembreValida} from '@/lib/reto-affiliate-gate-server'
import {retoExperienciaNuevaPara} from '@/lib/reto-experience'
import {secuenciaRetoHabilitada} from '@/lib/reto-class-sequence'
import {comprobarSecuenciaClaseReto} from '@/lib/reto-class-sequence-server'
export const dynamic='force-dynamic'
export const runtime='nodejs'
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}})
export async function GET(request:Request,context:{params:Promise<{id:string}>}){
 try{
  const {id}=await context.params
  if(new URL(request.url).search||!esUuid(id))return json({error:'Clase no disponible.'},404)
  const auth=await estadoRetoDiciembre()
  if(!esUuid(auth.usuariaId))return json({error:'Tu acceso al Reto no está habilitado.'},403)
  const pendiente=auth.estado==='pendiente'&&retoExperienciaNuevaPara(auth.usuariaId)&&retoAprendizajeHabilitado()&&await soyInscriptaRetoDiciembreValida(auth.usuariaId)
  if(auth.estado!=='aprobada'&&!pendiente)return json({error:'Tu acceso al Reto no está habilitado.'},403)
  const nuevaExperiencia=retoExperienciaNuevaPara(auth.usuariaId),aprendizaje=nuevaExperiencia&&retoAprendizajeHabilitado(),secuencia=aprendizaje&&secuenciaRetoHabilitada(),db=createAdminClient()
  const read=()=>aprendizaje?db.from('reto_diciembre_clases').select('id,activo,video_key,tipo').eq('id',id).eq('activo',true).maybeSingle():db.from('reto_diciembre_clases').select('id,activo,video_key').eq('id',id).eq('activo',true).maybeSingle()
  const first=await read(),data=first.data as {id?:unknown;activo?:unknown;video_key?:unknown;tipo?:unknown}|null
  if(first.error)return json({error:'No pudimos comprobar la clase.'},503)
  if(!data||data.id!==id||data.activo!==true||!claveVideoReto(id,data.video_key)||aprendizaje&&data.tipo!=='bienvenida'&&data.tipo!=='clase')return json({error:'Clase no disponible.'},404)
  if(pendiente&&(!aprendizaje||data.tipo!=='bienvenida'))return json({error:'Vinculá tu cuenta para entrar a las clases del Reto.'},403)
  if(nuevaExperiencia&&!(aprendizaje&&data.tipo==='bienvenida')){
   const affiliation=await leerMiAfiliacionReto()
   if(affiliation.estado!=='verificada')return json({error:'Vinculá tu cuenta para entrar a las clases del Reto.'},affiliation.estado==='error'?503:403)
  }
  if(nuevaExperiencia&&!(aprendizaje&&data.tipo==='bienvenida')){
   const vigente=await leerMiAfiliacionReto()
   if(vigente.estado!=='verificada')return json({error:'Vinculá tu cuenta para entrar a las clases del Reto.'},vigente.estado==='error'?503:403)
  }
  const [after,access]=await Promise.all([read(),estadoRetoDiciembre()])
  if(after.error)return json({error:'No pudimos comprobar la clase.'},503)
  const siguePendiente=access.estado==='pendiente'&&aprendizaje&&data.tipo==='bienvenida'&&await soyInscriptaRetoDiciembreValida(auth.usuariaId)
  if(access.estado!=='aprobada'&&!siguePendiente||access.usuariaId!==auth.usuariaId||retoExperienciaNuevaPara(auth.usuariaId)!==nuevaExperiencia||(nuevaExperiencia&&retoAprendizajeHabilitado())!==aprendizaje||(aprendizaje&&secuenciaRetoHabilitada())!==secuencia)return json({error:'Tu acceso cambió. Volvé a ingresar.'},403)
  if(JSON.stringify(after.data)!==JSON.stringify(first.data))return json({error:'La clase cambió. Volvé a abrirla.'},409)
  if(secuencia&&data.tipo==='clase'){
   const acceso=await comprobarSecuenciaClaseReto(db,auth.usuariaId,id)
   if(acceso!=='abierta')return json({error:acceso==='bloqueada'?'Completá primero la clase anterior.':'No pudimos comprobar tu avance.'},acceso==='bloqueada'?403:503)
   if(!secuenciaRetoHabilitada()||!retoAprendizajeHabilitado()||!retoExperienciaNuevaPara(auth.usuariaId))return json({error:'Tu acceso cambió. Volvé a ingresar.'},403)
  }
  if(!r2Configurado())return json({error:'Reproducción no disponible.'},503)
  return json({url:firmarVideoReto(data.video_key),expiresIn:300})
 }catch{return json({error:'No pudimos comprobar la clase.'},503)}
}
