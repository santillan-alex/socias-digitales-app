import type { ModuleAccessAudience, ModuleAccessMatrix, ModuleAccessRow, ModuleAccessChange } from './admin-module-access'

export const AUDIENCIAS_CALENDARIO = ['academy','desafio','farmasi','reto_diciembre','gratuito','afiliadas'] as const
export type AudienciaCalendario = typeof AUDIENCIAS_CALENDARIO[number]
export type PermisosCalendario = Record<AudienciaCalendario,boolean>
export type ConfiguracionModulos={version:number; calendario:PermisosCalendario}
export const CALENDARIO_POR_DEFECTO:PermisosCalendario={academy:true,desafio:true,farmasi:true,reto_diciembre:false,gratuito:false,afiliadas:false}
const valores=(academy:boolean|null,desafio:boolean|null,reto_diciembre:boolean|null,farmasi:boolean|null,gratuito:boolean|null,afiliadas:boolean|null)=>({academy,desafio,reto_diciembre,farmasi,gratuito,afiliadas})
const fija=(id:string,label:string,audiences:ModuleAccessRow['audiences'],estado:'solo_lectura'|'pendiente'='solo_lectura'):ModuleAccessRow=>({id,label,audiences,editableAudiences:[],estado})
export function puedeEditarCalendario(audience:ModuleAccessAudience,habilitado:boolean,v2:boolean,reto=true,afiliadas=false):audience is AudienciaCalendario {
  return habilitado && (audience==='academy'||audience==='desafio'||(v2 && (audience==='farmasi'||(reto&&audience==='reto_diciembre')||audience==='gratuito'||(afiliadas&&audience==='afiliadas'))))
}
export function calendarioEfectivo(config:ConfiguracionModulos,habilitado:boolean,v2:boolean,reto=true,afiliadas=false):PermisosCalendario {
  return {...config.calendario,farmasi:v2&&config.calendario.farmasi,reto_diciembre:habilitado&&v2&&reto&&config.calendario.reto_diciembre,gratuito:habilitado&&v2&&config.calendario.gratuito,afiliadas:habilitado&&v2&&afiliadas&&config.calendario.afiliadas}
}
export function matrizModulos(config:ConfiguracionModulos,habilitado:boolean,v2:boolean,reto:boolean,afiliadas=false,ranking=false):ModuleAccessMatrix {
  const c=calendarioEfectivo(config,habilitado,v2,reto,afiliadas)
  const editableAudiences=AUDIENCIAS_CALENDARIO.filter(a=>puedeEditarCalendario(a,habilitado,v2,reto,afiliadas))
  return {version:config.version,modules:[
    fija('academy_classes','Clases Academy',valores(true,null,false,false,false,null)),
    fija('reto_classes','Clases Reto Diciembre',valores(null,null,reto?true:false,null,false,null)),
    fija('farmasi_classes','Clases Farmasi',valores(null,null,false,true,false,null)),
    {id:'calendar',label:'Calendario',audiences:valores(c.academy,c.desafio,c.reto_diciembre,c.farmasi,c.gratuito,c.afiliadas),editableAudiences:[...editableAudiences],estado:editableAudiences.length?'configurable':'solo_lectura'},
    fija('strategy','Estrategia',valores(null,null,false,false,false,null)),
    fija('products','Productos',valores(false,false,false,false,false,null),'pendiente'),
    fija('results','Mis resultados',valores(null,false,false,false,false,null)),
    fija('objectives','Mis objetivos',valores(false,false,false,false,false,false),'pendiente'),
    fija('metrics','Mis métricas',valores(null,false,false,false,false,null)),
    fija('checklist','Mi día',valores(null,false,false,false,false,null)),
    fija('community','Comunidad',valores(true,false,false,false,false,null)),
    fija('achievements','Mis logros',valores(true,false,false,false,false,null)),
    fija('ranking','Ranking · accesos activos y aprobados',valores(ranking,ranking,ranking,ranking,false,ranking),ranking?'solo_lectura':'pendiente'),
    fija('affiliate_resources','Recursos Afiliadas',valores(null,null,null,null,null,null)),
    fija('class_materials','Materiales de clases',valores(true,null,false,true,true,null)),
  ]}
}
export function validarCambioModulo(value:unknown):ModuleAccessChange|null {
  if(!value||typeof value!=='object'||Array.isArray(value))return null
  const x=value as Record<string,unknown>
  if(Object.keys(x).sort().join(',')!=='audience,enabled,moduleId,version'||x.moduleId!=='calendar'||!AUDIENCIAS_CALENDARIO.includes(x.audience as AudienciaCalendario)||typeof x.enabled!=='boolean'||typeof x.version!=='number'||!Number.isSafeInteger(x.version)||x.version<0||x.version>=999_999_999)return null
  return x as unknown as ModuleAccessChange
}
