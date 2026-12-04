/** Administrative matrix: each audience is independent. Null is not a denial. */
export const MODULE_ACCESS_AUDIENCES = ['academy','desafio','reto_diciembre','farmasi','gratuito','afiliadas'] as const
export type ModuleAccessAudience = typeof MODULE_ACCESS_AUDIENCES[number]
export type ModuleAccessState = 'configurable' | 'solo_lectura' | 'pendiente'
export type ModuleAccessRow = {
  id:string
  label:string
  audiences:Record<ModuleAccessAudience,boolean|null>
  editableAudiences:ModuleAccessAudience[]
  estado:ModuleAccessState
}
export type ModuleAccessMatrix = {version:number;modules:ModuleAccessRow[]}
export type ModuleAccessChange = {version:number;moduleId:string;audience:ModuleAccessAudience;enabled:boolean}
export const MODULE_ACCESS_LABELS:Record<ModuleAccessAudience,string> = {
  academy:'Socias Academy',desafio:'Desafío',reto_diciembre:'Reto Diciembre',farmasi:'Farmasi',gratuito:'Gratis',afiliadas:'Afiliadas',
}
const object=(x:unknown):x is Record<string,unknown>=>Boolean(x&&typeof x==='object'&&!Array.isArray(x))
const clean=(x:unknown,max:number):x is string=>typeof x==='string'&&x.length>0&&x.length<=max&&x===x.trim()&&!/[\u0000-\u001f\u007f]/.test(x)
const exact=(x:Record<string,unknown>,keys:readonly string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k))
export function isModuleAccessAudience(x:unknown):x is ModuleAccessAudience {
  return typeof x==='string'&&(MODULE_ACCESS_AUDIENCES as readonly string[]).includes(x)
}
function isModuleAccessRow(x:unknown):x is ModuleAccessRow {
  if(!object(x)||!exact(x,['id','label','audiences','editableAudiences','estado'])||!clean(x.id,80)||!/^[-a-z0-9_]+$/.test(x.id)||!clean(x.label,100))return false
  if(!object(x.audiences)||!exact(x.audiences,MODULE_ACCESS_AUDIENCES)||!Object.values(x.audiences).every(v=>v===null||typeof v==='boolean'))return false
  if(!Array.isArray(x.editableAudiences)||!x.editableAudiences.every(isModuleAccessAudience)||new Set(x.editableAudiences).size!==x.editableAudiences.length)return false
  if(x.estado!=='configurable'&&x.estado!=='solo_lectura'&&x.estado!=='pendiente')return false
  const values=x.audiences
  return x.estado==='configurable'?x.editableAudiences.length>0&&x.editableAudiences.every(k=>typeof values[k]==='boolean'):x.editableAudiences.length===0
}
export function isModuleAccessMatrix(x:unknown):x is ModuleAccessMatrix {
  if(!object(x)||!exact(x,['version','modules'])||!Number.isSafeInteger(x.version)||Number(x.version)<0||!Array.isArray(x.modules)||!x.modules.length||x.modules.length>100)return false
  return x.modules.every(isModuleAccessRow)&&new Set(x.modules.map(m=>m.id)).size===x.modules.length
}
