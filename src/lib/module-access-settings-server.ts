import 'server-only'
import {createAdminClient} from './supabase/admin'
import {CALENDARIO_POR_DEFECTO, matrizModulos, puedeEditarCalendario, type ConfiguracionModulos, type AudienciaCalendario} from './module-access-settings'
import type {ModuleAccessChange} from './admin-module-access'
import {agendaV2Enabled} from './agenda-store'

export function modulosAccesoHabilitado(){return process.env.SOCIAS_MODULE_ACCESS_ENABLED==='true'}
export function agendaAfiliadasHabilitada(){return process.env.SOCIAS_AGENDA_AFILIADAS_ENABLED==='true'}
const CAMPOS='version,calendar_academy,calendar_desafio,calendar_farmasi,calendar_reto_diciembre,calendar_gratuito' as const
export async function leerConfiguracionModulos():Promise<ConfiguracionModulos>{
  const db=createAdminClient(), afiliadas=agendaAfiliadasHabilitada()
  const {data,error}=afiliadas
    ? await db.from('module_access_settings').select('version,calendar_academy,calendar_desafio,calendar_farmasi,calendar_reto_diciembre,calendar_gratuito,calendar_afiliadas').eq('id',1).maybeSingle()
    : await db.from('module_access_settings').select(CAMPOS).eq('id',1).maybeSingle()
  if(error)throw new Error('No pudimos comprobar la configuración de módulos.')
  if(!data)return {version:0,calendario:{...CALENDARIO_POR_DEFECTO}}
  const v=data.version, calendario={academy:data.calendar_academy,desafio:data.calendar_desafio,farmasi:data.calendar_farmasi,reto_diciembre:data.calendar_reto_diciembre,gratuito:data.calendar_gratuito,afiliadas:afiliadas?('calendar_afiliadas' in data?data.calendar_afiliadas:undefined):false}
  if(!Number.isSafeInteger(v)||v<1||v>999_999_999||Object.values(calendario).some(x=>typeof x!=='boolean'))throw new Error('No pudimos comprobar la configuración de módulos.')
  return {version:v,calendario:calendario as ConfiguracionModulos['calendario']}
}
export async function snapshotModulos(){return matrizModulos(await leerConfiguracionModulos(),modulosAccesoHabilitado(),agendaV2Enabled(),process.env.RETO_DICIEMBRE_ENABLED==='true',agendaAfiliadasHabilitada())}
export class ConflictoModulo extends Error{}
export class ModuloNoEditable extends Error{}
export async function guardarCambioModulo(actor:string,cambio:ModuleAccessChange){
  if(cambio.moduleId!=='calendar'||!puedeEditarCalendario(cambio.audience,modulosAccesoHabilitado(),agendaV2Enabled(),process.env.RETO_DICIEMBRE_ENABLED==='true',agendaAfiliadasHabilitada()))throw new ModuloNoEditable('Este permiso todavía no se puede configurar.')
  const actual=await leerConfiguracionModulos()
  if(actual.version!==cambio.version)throw new ConflictoModulo('La configuración cambió. Actualizá antes de guardar.')
  const audiencia=cambio.audience as AudienciaCalendario
  if(actual.calendario[audiencia]===cambio.enabled)return matrizModulos(actual,modulosAccesoHabilitado(),agendaV2Enabled(),process.env.RETO_DICIEMBRE_ENABLED==='true',agendaAfiliadasHabilitada())
  const {data,error}=await createAdminClient().rpc('guardar_acceso_modulo_calendario',{p_actor:actor,p_version:cambio.version,p_audiencia:audiencia,p_habilitado:cambio.enabled})
  if(error)throw new Error('No pudimos confirmar el guardado. Actualizá antes de reintentar.')
  if(data==='conflict')throw new ConflictoModulo('La configuración cambió. Actualizá antes de guardar.')
  if(data!=='saved')throw new ModuloNoEditable('Este permiso no se pudo modificar.')
  const guardado=await leerConfiguracionModulos()
  if(guardado.version!==cambio.version+1||guardado.calendario[audiencia]!==cambio.enabled)throw new ConflictoModulo('La configuración cambió mientras guardabas. Actualizá para comprobarla.')
  return matrizModulos(guardado,modulosAccesoHabilitado(),agendaV2Enabled(),process.env.RETO_DICIEMBRE_ENABLED==='true',agendaAfiliadasHabilitada())
}
