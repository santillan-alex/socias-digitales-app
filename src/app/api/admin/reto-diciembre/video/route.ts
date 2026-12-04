import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { retoDiciembreHabilitado, claveVideoReto } from '@/lib/reto-diciembre-server'
import { createAdminClient } from '@/lib/supabase/admin'
import { autorizarAdmin } from '@/lib/admin-auth'
import { esUuid, TAMANO_PARTE, validarVideo } from '@/lib/class-management'
import {
  r2Configurado,
  pedirR2,
  xmlValue,
  xmlEscape,
  leerPartes,
  partesCompletas,
  firmarParte,
  tokenCargaReto,
  leerTokenCargaReto,
  type CargaVideoReto,
} from '@/lib/r2-upload'

export const maxDuration = 60
const camposClase = 'id,titulo,activo,video_key'
const json = (body: object, status = 200) => NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
type ClaseVideo = {id:string;titulo:string;activo:boolean;video_key:string|null}
function filaClase(value:unknown,id:string):value is ClaseVideo {
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  const fila=value as Record<string,unknown>
  return fila.id===id&&typeof fila.titulo==='string'&&!!fila.titulo.trim()&&fila.titulo.length<=180&&
    typeof fila.activo==='boolean'&&(fila.video_key===null||claveVideoReto(id,fila.video_key))&&
    (!fila.activo||fila.video_key!==null)
}
async function leerClase(id:string){
  const {data,error}=await createAdminClient().from('reto_diciembre_clases')
    .select(camposClase).eq('id',id).maybeSingle()
  return {clase:!error&&filaClase(data,id)?data:null,error}
}
function coincideConfirmacion(clase:ClaseVideo,state:CargaVideoReto){
  if(clase.video_key!==state.anterior)return false
  // A pre-release token may complete a new, inactive class (no existing video).
  // It must never replace an existing video as it carries no express confirmation.
  return state.confirmacion
    ? clase.titulo===state.confirmacion.titulo&&clase.activo===state.confirmacion.activo&&
      state.confirmacion.reemplazo===(clase.video_key!==null||clase.activo)
    : clase.video_key===null&&!clase.activo
}
const cambio=()=>json({error:'La clase, el video o su publicación cambiaron, o falta confirmar el reemplazo. Recargá la ficha y confirmá el destino antes de volver a cargar.'},409)
async function verificarObjeto(state:CargaVideoReto){
  if(!claveVideoReto(state.claseId,state.key))throw new Error('R2 clave')
  const verified=await pedirR2('HEAD',state.key)
  if(!verified.ok||Number(verified.headers.get('content-length'))!==state.bytes||
    verified.headers.get('content-type')?.split(';')[0]!=='video/mp4')
    throw new Error('R2 tamaño/formato')
  const cabecera=await pedirR2('GET',state.key,{},'',undefined,undefined,{rango:{inicio:0,fin:31}})
  if(cabecera.status!==206||Number(cabecera.headers.get('content-length'))>32||
    !Buffer.from(await cabecera.arrayBuffer()).subarray(4,8).equals(Buffer.from('ftyp')))
    throw new Error('R2 formato MP4')
}
function resultado(clase:ClaseVideo,state:CargaVideoReto){
  if(clase.id!==state.claseId||clase.video_key!==state.key||!claveVideoReto(clase.id,clase.video_key))return cambio()
  return json({ok:true,claseId:clase.id,titulo:clase.titulo,activo:clase.activo,tieneVideo:true})
}
export async function POST(request: Request) {
  if (!retoDiciembreHabilitado()) return json({error:'Reto no disponible.'},503)
  const auth = await autorizarAdmin(request)
  if (auth.error) return auth.error
  if (!r2Configurado()) return json({error:'La carga de videos no está configurada.'},503)
  try {
    const input = await request.json()
    if(!input||typeof input!=='object'||Array.isArray(input))
      return json({error:'Solicitud no válida.'},400)
    if (input.action === 'iniciar') {
      if (!esUuid(input.claseId) || !validarVideo(input.nombre, input.bytes))
        return json({error:'Elegí un archivo MP4 de hasta 8 GB.'},400)
      const {clase} = await leerClase(input.claseId)
      if (!clase)
        return json({error:'Guardá la ficha de la clase primero.'},404)
      const necesitaReemplazo=clase.video_key!==null||clase.activo
      // Must be a deliberate decision for this exact current destination, not
      // merely the presence of a truthy flag supplied by an outdated UI.
      if(typeof input.tituloConfirmado!=='string'||input.tituloConfirmado!==clase.titulo||
        typeof input.confirmarReemplazo!=='boolean'||input.confirmarReemplazo!==necesitaReemplazo)
        return cambio()
      const key = `reto-diciembre/${clase.id}/${randomUUID()}.mp4`
      const result = await pedirR2('POST', key, { uploads: '' }, '', 'video/mp4')
      const xml = await result.text(), uploadId = xmlValue(xml, 'UploadId')
      if (!result.ok || !uploadId) throw new Error('R2 iniciar')
      const token = tokenCargaReto({
        userId: auth.user.id,
        claseId: clase.id,
        key,
        uploadId,
        bytes: input.bytes,
        anterior: clase.video_key,
        confirmacion:{titulo:clase.titulo,activo:clase.activo,reemplazo:necesitaReemplazo},
        exp: Date.now() + 12 * 60 * 60 * 1000,
      })
      return json({token,partSize:TAMANO_PARTE})
    }
    const state = leerTokenCargaReto(input.token, auth.user.id)
    if (!state)
      return json({error:'La sesión de carga venció. Volvé a elegir el archivo.'},400)
    const {clase} = await leerClase(state.claseId)
    if (!clase)
      return json({error:'La clase ya no está disponible.'},404)
    if (input.action === 'cancelar') {
      const result = await pedirR2('DELETE', state.key, { uploadId: state.uploadId })
      if (!result.ok && result.status !== 404) throw new Error('R2 cancelar')
      return json({ok:true})
    }
    if (clase.video_key !== state.anterior && clase.video_key !== state.key)
      return cambio()
    if (input.action === 'parte') {
      if (
        !Number.isInteger(input.numero) ||
        input.numero < 1 ||
        input.numero > Math.ceil(state.bytes / TAMANO_PARTE)
      ) return json({error:'Parte inválida.'},400)
      return json({url:firmarParte(state.key,state.uploadId,input.numero,Math.min(TAMANO_PARTE,state.bytes-(input.numero-1)*TAMANO_PARTE))})
    }
    if (input.action !== 'finalizar')
      return json({error:'Acción inválida.'},400)
    // Retry after a completed response only reads the linked, verified object
    // and returns the CURRENT publication state. No new upload or DB update.
    if (clase.video_key === state.key) {
      await verificarObjeto(state)
      const actual=await leerClase(state.claseId)
      if(!actual.clase)return json({error:'No pudimos comprobar la ficha. Reintentá.'},503)
      return resultado(actual.clase,state)
    }
    if (!coincideConfirmacion(clase,state))return cambio()
    const head = await pedirR2('HEAD', state.key)
    if (!head.ok) {
      const list = await pedirR2('GET', state.key, {
        uploadId: state.uploadId,
        'max-parts': '1000',
      })
      const parts = leerPartes(await list.text())
      if (!list.ok || !partesCompletas(parts, state.bytes))
        return json({error:'Faltan partes del video. Reintentá la carga sin cerrar esta ventana.'},409)
      const body = `<CompleteMultipartUpload>${parts.map((p) => `<Part><PartNumber>${p.number}</PartNumber><ETag>${xmlEscape(p.etag)}</ETag></Part>`).join('')}</CompleteMultipartUpload>`
      const completed = await pedirR2('POST', state.key, { uploadId: state.uploadId }, body, 'application/xml')
      const xml = await completed.text()
      if (!completed.ok || xml.includes('<Error>')) throw new Error('R2 finalizar')
    }
    await verificarObjeto(state)
    // Between validation and finalization another administrator may rename,
    // publish or replace the class. The update must atomically match the
    // exact title, active state and key which this upload was authorized for.
    const previo=await leerClase(state.claseId)
    if(!previo.clase)return json({error:'No pudimos comprobar la ficha. Reintentá.'},503)
    if(previo.clase.video_key===state.key)return resultado(previo.clase,state)
    if(!coincideConfirmacion(previo.clase,state))return cambio()
    let update = createAdminClient()
      .from('reto_diciembre_clases')
      .update({ video_key: state.key, activo:false })
      .eq('id', state.claseId)
      .eq('titulo',previo.clase.titulo)
      .eq('activo',previo.clase.activo)
    update = state.anterior === null ? update.is('video_key', null) : update.eq('video_key', state.anterior)
    const saved = await update.select(camposClase).maybeSingle()
    // Read back the exact row, not an assumed draft flag or client state.
    // Covers a concurrent retry of the same token without repeating a write.
    const actual=await leerClase(state.claseId)
    if(!actual.clase)return json({error:'No pudimos confirmar la ficha. Reintentá para comprobar la carga.'},503)
    if(actual.clase.video_key!==state.key){
      if(saved.error)return json({error:'No pudimos confirmar la carga. Recargá la ficha antes de reintentar.'},503)
      return cambio()
    }
    console.info('admin_video_uploaded', {
      adminId: auth.user.id,
      claseId: state.claseId,
      bytes: state.bytes,
    })
    return resultado(actual.clase,state)
  } catch {
    console.error('admin_video_upload_failed')
    return json({error:'No pudimos confirmar la carga. Reintentá para comprobar el estado de la ficha.'},502)
  }
}
