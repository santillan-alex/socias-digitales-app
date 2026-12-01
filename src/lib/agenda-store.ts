import 'server-only'
import { pedirR2 } from './r2-upload'
import { HITO_INICIAL, validarHito, validarColeccionAgenda, type HitoEditable } from './agenda-management'

// Configuración privada: no usar configuracion (tiene lectura anónima).
// Objeto independiente de los archivos de clases; nunca se entrega su URL.
const CLAVE = 'plataforma/agenda-v1.json'
const LIMITE = 16_000
export class ConflictoAgenda extends Error {}
export interface AgendaGuardada { hito: HitoEditable; revision: string | null; actualizado: string | null }

export function condicionRevisionAgenda(valor: unknown): string | null {
  if (valor === null) return null
  if (typeof valor !== 'string' || valor.length > 256)
    throw new ConflictoAgenda('Recargá la agenda antes de guardar.')
  // Un ETag es opaco, no necesariamente un MD5. No quitar W/ sin obtener
  // antes un validador fuerte del servidor. Exigir una sola etiqueta y rechazar
  // comodines, listas o controles que cambiarían la condición de escritura.
  if (/^(?:W\/)?"[\x21\x23-\x7e]{1,200}"$/.test(valor)) return valor
  // Algunos adaptadores devuelven el digest sin las comillas HTTP.
  if (/^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/.test(valor)) return `"${valor}"`
  throw new ConflictoAgenda('Recargá la agenda antes de guardar.')
}

// One canonical key. Historical separate v2 path is retired with a
// create-once marker only at an explicitly authorized first collection save.
// Never replace a previously populated historical v2 object.
const CLAVE_RETIRO_V2 = 'plataforma/agenda-v2.json'
const MARCADOR = JSON.stringify({version:0,estado:'retirado',canon:'agenda-v1'})
const LIMITE_V2 = 128 * 1024
export interface AgendaColeccionGuardada { hitos: HitoEditable[]; revision: string; actualizado: string | null; origen: 'v1' | 'v2' }
type ArchivoLegado = {revision: string; cuerpo: string} | null
type Canonica = {vista: AgendaColeccionGuardada; revisionR2:string|null; legado:ArchivoLegado}

async function revisionFuerte(response: Response, clave: string) {
  const etag = response.headers.get('etag')
  if (!etag) throw new Error('No pudimos verificar la versión de la agenda.')
  const revision = condicionRevisionAgenda(etag)
  if (!revision) throw new Error('No pudimos verificar la versión de la agenda.')
  if (!revision.startsWith('W/')) return revision
  const head = await pedirR2('HEAD', clave, {}, '', undefined, undefined, { sinCompresion: true })
  const fuerte = head.ok ? condicionRevisionAgenda(head.headers.get('etag')) : null
  if (!fuerte || fuerte.startsWith('W/') || fuerte !== revision.slice(2))
    throw new Error('No pudimos verificar la versión de la agenda. Volvé a cargarla.')
  return fuerte
}
async function leerTexto(response:Response,limite:number) {
  if (!response.ok || Number(response.headers.get('content-length') || 0) > limite) throw new Error('La agenda requiere revisión técnica.')
  const raw=await response.text()
  if(new TextEncoder().encode(raw).length>limite)throw new Error('La agenda requiere revisión técnica.')
  return raw
}
function hitoLegado(raw:string):{hito:HitoEditable;actualizado:string} {
  if(new TextEncoder().encode(raw).length>LIMITE)throw new Error('La agenda requiere revisión técnica.')
  const x=JSON.parse(raw)
  if(x?.version!==1 || !x.hito || typeof x.actualizado!=='string')throw new Error('La agenda requiere revisión técnica.')
  const h=x.hito
  if(typeof h.fecha!=='string'||!/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}:00-03:00$/.test(h.fecha))throw new Error('La agenda requiere revisión técnica.')
  const hito=validarHito({titulo:h.titulo,dia:h.fecha.slice(0,10),hora:h.fecha.slice(11,16),enlace:h.enlace??'',publicado:h.publicado,audiencias:h.audiencias})
  if(hito.audiencias.some(a=>a!=='desafio'&&a!=='socia'))throw new Error('La agenda requiere revisión técnica.')
  return {hito,actualizado:x.actualizado}
}
function verificarArchivoLegado(valor:unknown):ArchivoLegado {
  if(valor===null)return null
  if(!valor||typeof valor!=='object'||Array.isArray(valor))throw new Error('La agenda requiere revisión técnica.')
  const x=valor as Record<string,unknown>
  if(Object.keys(x).sort().join(',')!=='cuerpo,revision'||typeof x.cuerpo!=='string'||typeof x.revision!=='string')throw new Error('La agenda requiere revisión técnica.')
  const revision=condicionRevisionAgenda(x.revision)
  if(!revision||revision.startsWith('W/')||revision!==x.revision)throw new Error('La agenda requiere revisión técnica.')
  hitoLegado(x.cuerpo)
  return {revision,cuerpo:x.cuerpo}
}
async function leerCanonica():Promise<Canonica> {
  const response=await pedirR2('GET',CLAVE,{},'',undefined,undefined,{sinCompresion:true})
  if(response.status===404)return {vista:{hitos:[HITO_INICIAL],revision:'v1:-',actualizado:null,origen:'v1'},revisionR2:null,legado:null}
  const raw=await leerTexto(response,LIMITE_V2),x=JSON.parse(raw)
  if(x?.version===1){
    const {hito,actualizado}=hitoLegado(raw),revision=await revisionFuerte(response,CLAVE)
    return {vista:{hitos:[hito],revision:'v1:'+revision,actualizado,origen:'v1'},revisionR2:revision,legado:{revision,cuerpo:raw}}
  }
  // A distinct format prevents previous v1 and v2 readers from accepting it.
  if(x?.version!==3||!Array.isArray(x.hitos)||typeof x.actualizado!=='string')throw new Error('La agenda requiere revisión técnica.')
  const hitos=validarColeccionAgenda(x.hitos.map((h:HitoEditable)=>{
    if(typeof h?.fecha!=='string'||!/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}:00-03:00$/.test(h.fecha))throw new Error('La agenda requiere revisión técnica.')
    return {id:h.id,titulo:h.titulo,dia:h.fecha.slice(0,10),hora:h.fecha.slice(11,16),enlace:h.enlace??'',publicado:h.publicado,audiencias:h.audiencias}
  }))
  if(!hitos.some(h=>h.id==='proximo-encuentro'))throw new Error('La agenda requiere revisión técnica.')
  const legado=verificarArchivoLegado(x.legado),revision=await revisionFuerte(response,CLAVE)
  return {vista:{hitos,revision:'v2:'+revision,actualizado:x.actualizado,origen:'v2'},revisionR2:revision,legado}
}
export async function leerAgenda():Promise<AgendaGuardada> {
  const c=await leerCanonica()
  if(c.vista.origen!=='v1')throw new ConflictoAgenda('La agenda ya usa encuentros múltiples. No se puede volver al editor anterior.')
  return {hito:c.vista.hitos[0],revision:c.revisionR2,actualizado:c.vista.actualizado}
}
export async function guardarAgenda(hito:HitoEditable,revision:string|null,administradora:string){
  if(hito.audiencias.some(a=>a!=='desafio'&&a!=='socia'))throw new Error('Esa audiencia requiere agenda v2.')
  const condicion=condicionRevisionAgenda(revision)
  if(condicion?.startsWith('W/'))throw new ConflictoAgenda('Recargá la última versión de la agenda antes de guardar.')
  const actual=await leerAgenda()
  if(actual.revision!==condicion)throw new ConflictoAgenda('La agenda cambió. Recargá antes de guardar.')
  const body=JSON.stringify({version:1,hito,actualizado:new Date().toISOString(),administradora})
  const response=await pedirR2('PUT',CLAVE,{},body,'application/json',condicion?{'If-Match':condicion}:{'If-None-Match':'*'})
  if(response.status===412||response.status===409)throw new ConflictoAgenda('Otra administradora modificó la agenda. Recargá antes de guardar; tus cambios siguen en el formulario.')
  if(!response.ok)throw new Error('No pudimos guardar. Recargá para comprobar el estado antes de reintentar.')
  const guardada=await leerAgenda()
  if(JSON.stringify(guardada.hito)!==JSON.stringify(hito))throw new ConflictoAgenda('La agenda cambió mientras guardabas. Recargá para revisar la última versión.')
  return guardada
}
async function estadoRetiro():Promise<'ausente'|'retirado'> {
  const r=await pedirR2('GET',CLAVE_RETIRO_V2,{},'',undefined,undefined,{sinCompresion:true})
  if(r.status===404)return 'ausente'
  if(!r.ok||Number(r.headers.get('content-length')||0)>256)throw new ConflictoAgenda('La agenda anterior requiere revisión técnica; no guardamos cambios.')
  const raw=await leerTexto(r,256)
  if(raw!==MARCADOR)throw new ConflictoAgenda('Hay una colección anterior que requiere revisión técnica; no guardamos cambios.')
  return 'retirado'
}
export async function leerAgendaV2():Promise<AgendaColeccionGuardada> {
  const c=await leerCanonica()
  // When the old separate path contains any historical schedule, do not guess
  // a merge or overwrite. After cutover it must remain the exact marker.
  const retirada=await estadoRetiro()
  if(c.vista.origen==='v2'&&retirada!=='retirado')throw new ConflictoAgenda('La agenda requiere revisión técnica; no guardamos cambios.')
  return c.vista
}
export async function guardarAgendaV2(hitos:HitoEditable[],revision:string,administradora:string){
  const actual=await leerCanonica()
  if(actual.vista.revision!==revision)throw new ConflictoAgenda('Otra administradora modificó la agenda. Recargá antes de guardar; tus cambios siguen en el formulario.')
  if(actual.vista.hitos.some(h=>!hitos.some(n=>n.id===h.id)))throw new ConflictoAgenda('Ocultá los encuentros en lugar de eliminarlos.')
  if(process.env.SOCIAS_AGENDA_AFILIADAS_ENABLED!=='true'&&hitos.some(h=>h.audiencias.includes('afiliadas')&&!actual.vista.hitos.find(a=>a.id===h.id)?.audiencias.includes('afiliadas')))throw new ConflictoAgenda('La audiencia Afiliadas todavía no se puede configurar.')
  const body=JSON.stringify({version:3,hitos,actualizado:new Date().toISOString(),administradora,legado:actual.legado})
  if(new TextEncoder().encode(body).length>LIMITE_V2)throw new Error('El calendario es demasiado largo.')
  const retirada=await estadoRetiro()
  if(retirada==='ausente'){
    // Requires a separate explicit cutover gate even if the existing UI flag
    // is enabled. On ambiguity never keep writing: verify marker or reload.
    if(actual.vista.origen!=='v1'||!agendaCutoverEnabled())throw new ConflictoAgenda('La activación de encuentros múltiples aún requiere revisión técnica.')
    const marker=await pedirR2('PUT',CLAVE_RETIRO_V2,{},MARCADOR,'application/json',{'If-None-Match':'*'})
    if(!marker.ok&&marker.status!==409&&marker.status!==412)throw new Error('No pudimos confirmar la activación. Recargá antes de reintentar.')
    if(await estadoRetiro()!=='retirado')throw new ConflictoAgenda('No pudimos comprobar la activación. Recargá antes de reintentar.')
  }
  if(actual.vista.origen==='v1'&&!agendaCutoverEnabled())throw new ConflictoAgenda('La activación de encuentros múltiples aún requiere revisión técnica.')
  // Recheck legacy revision after retiring the old path; the conditional PUT
  // remains the authoritative serialization point on the canonical key.
  const comprobada=await leerCanonica()
  if(comprobada.vista.revision!==revision)throw new ConflictoAgenda('La agenda cambió. Recargá antes de guardar.')
  const condicion=actual.revisionR2
  const response=await pedirR2('PUT',CLAVE,{},body,'application/json',condicion?{'If-Match':condicion}:{'If-None-Match':'*'})
  if(response.status===412||response.status===409)throw new ConflictoAgenda('Otra administradora modificó la agenda. Recargá antes de guardar; tus cambios siguen en el formulario.')
  if(!response.ok)throw new Error('No pudimos guardar. Recargá para comprobar el estado antes de reintentar.')
  const guardada=await leerCanonica()
  if(guardada.vista.origen!=='v2'||JSON.stringify(guardada.vista.hitos)!==JSON.stringify(hitos)||JSON.stringify(guardada.legado)!==JSON.stringify(actual.legado)||await estadoRetiro()!=='retirado')
    throw new ConflictoAgenda('La agenda cambió mientras guardabas. Recargá para revisar la última versión.')
  return guardada.vista
}
export function agendaV2Enabled(){return process.env.SOCIAS_AGENDA_V2_ENABLED==='true'}
export function agendaCutoverEnabled(){return agendaV2Enabled()&&process.env.SOCIAS_AGENDA_CUTOVER_ENABLED==='true'}
// Once canonical collection is committed, turning flags OFF never sends
// students back to stale legacy data. Existing audience gates still decide.
export async function leerAgendaVisible(){return {hitos:(await leerCanonica()).vista.hitos}}
