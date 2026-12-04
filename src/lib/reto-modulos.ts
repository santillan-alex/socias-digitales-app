export type AccesoModuloReto='secuencial'|'libre'
export type ModuloReto={id:string;titulo:string;descripcion:string;orden:number;acceso:AccesoModuloReto;revision:number}
export type ModuloAdminReto=ModuloReto&{accesoFijo:boolean}
export type ClaseModuloAdminReto={id:string;titulo:string;orden:number;activo:boolean;tipo:'bienvenida'|'clase';moduloId:string|null;revision:number}
export type InputModuloReto=
 |{accion:'crear';requestId:string;titulo:string;descripcion:string;orden:number;acceso:AccesoModuloReto}
 |{accion:'editar';id:string;revision:number;titulo:string;descripcion:string;orden:number;acceso:AccesoModuloReto}
 |{accion:'asignar';id:string;revision:number;moduloId:string;orden:number}
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const exact=(x:Record<string,unknown>,keys:string)=>Object.keys(x).sort().join(',')===keys
export const idModuloReto=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x)
export const accesoModuloReto=(x:unknown):x is AccesoModuloReto=>x==='secuencial'||x==='libre'
const entero=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max
const texto=(x:unknown,min:number,max:number):x is string=>typeof x==='string'&&x.trim()===x&&Array.from(x).length>=min&&Array.from(x).length<=max&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(x)&&!/[\uD800-\uDFFF]/u.test(x)
function campos(x:Record<string,unknown>){return texto(x.titulo,1,120)&&texto(x.descripcion,0,500)&&entero(x.orden,1,9999)&&accesoModuloReto(x.acceso)?{titulo:x.titulo,descripcion:x.descripcion,orden:x.orden,acceso:x.acceso}:null}
export function validarInputModuloReto(raw:unknown):InputModuloReto|null{
 if(!obj(raw))return null
 if(raw.accion==='crear'&&exact(raw,'acceso,accion,descripcion,orden,requestId,titulo')&&idModuloReto(raw.requestId)){const d=campos(raw);return d?{accion:'crear',requestId:raw.requestId,...d}:null}
 if(!idModuloReto(raw.id)||!entero(raw.revision,1,999999998))return null
 if(raw.accion==='editar'&&exact(raw,'acceso,accion,descripcion,id,orden,revision,titulo')){const d=campos(raw);return d?{accion:'editar',id:raw.id,revision:raw.revision,...d}:null}
 if(raw.accion==='asignar'&&exact(raw,'accion,id,moduloId,orden,revision')&&idModuloReto(raw.moduloId)&&entero(raw.orden,0,9999))return {accion:'asignar',id:raw.id,revision:raw.revision,moduloId:raw.moduloId,orden:raw.orden}
 return null
}
export function moduloReto(raw:unknown):ModuloReto|null{
 if(!obj(raw)||!idModuloReto(raw.id)||!entero(raw.revision,1,999999999))return null
 const d=campos(raw);return d?{id:raw.id,revision:raw.revision,...d}:null
}
export function modulosRetoPublicos(raw:unknown):ModuloReto[]|null{
 if(!Array.isArray(raw)||raw.length<2||raw.length>30)return null
 const ids=new Set<string>(),codigos=new Set<string>(),out:ModuloReto[]=[]
 for(const row of raw){
  if(!obj(row)||!exact(row,'acceso,codigo,descripcion,id,orden,revision,titulo')||row.codigo!==null&&row.codigo!=='bootcamp'&&row.codigo!=='herramientas')return null
  const m=moduloReto(row);if(!m||ids.has(m.id)||row.codigo==='bootcamp'&&m.acceso!=='secuencial'||row.codigo==='herramientas'&&m.acceso!=='libre')return null
  if(typeof row.codigo==='string'){if(codigos.has(row.codigo))return null;codigos.add(row.codigo)}
  ids.add(m.id);out.push(m)
 }
 return codigos.has('bootcamp')&&codigos.has('herramientas')?out.sort((a,b)=>a.orden-b.orden||a.id.localeCompare(b.id)):null
}
function moduloAdmin(raw:unknown):ModuloAdminReto|null{
 if(!obj(raw)||!exact(raw,'acceso,accesoFijo,descripcion,id,orden,revision,titulo')||typeof raw.accesoFijo!=='boolean')return null
 const m=moduloReto(raw);return m?{...m,accesoFijo:raw.accesoFijo}:null
}
function claseAdmin(raw:unknown):ClaseModuloAdminReto|null{
 if(!obj(raw)||!exact(raw,'activo,id,moduloId,orden,revision,tipo,titulo')||!idModuloReto(raw.id)||!texto(raw.titulo,1,180)||!entero(raw.orden,0,9999)||!entero(raw.revision,1,999999999)||typeof raw.activo!=='boolean'||raw.tipo!=='bienvenida'&&raw.tipo!=='clase'||(raw.tipo==='bienvenida'?raw.moduloId!==null:!idModuloReto(raw.moduloId)))return null
 return {id:raw.id,titulo:raw.titulo,orden:raw.orden,revision:raw.revision,activo:raw.activo,tipo:raw.tipo,moduloId:raw.moduloId as string|null}
}
export function leerModulosAdminReto(raw:unknown):{modulos:ModuloAdminReto[];clases:ClaseModuloAdminReto[]}|null{
 if(!obj(raw)||!exact(raw,'clases,modulos,status')||raw.status!=='ok'||!Array.isArray(raw.modulos)||raw.modulos.length<2||raw.modulos.length>30||!Array.isArray(raw.clases)||raw.clases.length>1000)return null
 const modulos:ModuloAdminReto[]=[],clases:ClaseModuloAdminReto[]=[],ids=new Set<string>(),clasesIds=new Set<string>()
 for(const row of raw.modulos){const m=moduloAdmin(row);if(!m||ids.has(m.id))return null;ids.add(m.id);modulos.push(m)}
 for(const row of raw.clases){const c=claseAdmin(row);if(!c||clasesIds.has(c.id)||c.moduloId!==null&&!ids.has(c.moduloId))return null;clasesIds.add(c.id);clases.push(c)}
 return {modulos:modulos.sort((a,b)=>a.orden-b.orden||a.id.localeCompare(b.id)),clases:clases.sort((a,b)=>a.orden-b.orden||a.id.localeCompare(b.id))}
}
export function leerModuloGuardadoReto(raw:unknown,input:InputModuloReto):{modulo:ModuloAdminReto}|{clase:ClaseModuloAdminReto}|null{
 if(!obj(raw)||raw.status!=='ok')return null
 if(input.accion==='asignar'){
  if(!exact(raw,'clase,status'))return null
  const c=claseAdmin(raw.clase)
  return c&&c.id===input.id&&c.tipo==='clase'&&c.moduloId===input.moduloId&&c.orden===input.orden&&(c.revision===input.revision||c.revision===input.revision+1)?{clase:c}:null
 }
 if(!exact(raw,'modulo,status'))return null
 const m=moduloAdmin(raw.modulo)
 return m&&m.id===(input.accion==='crear'?input.requestId:input.id)&&m.revision===(input.accion==='crear'?1:input.revision+1)&&m.titulo===input.titulo&&m.descripcion===input.descripcion&&m.orden===input.orden&&m.acceso===input.acceso?{modulo:m}:null
}
