// Private Reto support DTOs only; internal author IDs, owner IDs, auth and
// idempotency keys never leave the server response.
export const ESTADOS_SOPORTE=['pendiente','respondida','resuelta'] as const
export type EstadoSoporte=typeof ESTADOS_SOPORTE[number]
export type MensajeSoporte={seq:number;autor:'alumna'|'equipo';texto:string;creadoAt:string;adjunto?:null|{tipo:'imagen';mime:'image/webp'}}
export type ResumenSoporte={id:string;estado:EstadoSoporte;revision:number;actualizadoAt:string;ultimoSeq:number;sinLeer:number}
export type ResumenSoporteAdmin=ResumenSoporte&{nombre:string}
export type ConversacionSoporte=ResumenSoporte&{mensajes:MensajeSoporte[];hayMasAntiguos:boolean}
export type ConversacionSoporteAdmin=ConversacionSoporte&{nombre:string}
export type ListaSoporteAdmin={estado:'lista';conversaciones:ResumenSoporteAdmin[];total:number;pendientes:number;sinLeer:number;pagina:number;tamano:50}
export type ConsultaSoporte={id:string|null;pagina:number;antes:number|null}
export type MutacionSoporte={accion:'mensaje';requestId:string;texto:string;id?:string;revision?:number}|{accion:'leer';hasta:number;id?:string}|{accion:'resolver';id:string;revision:number}
export const esUuidSoporte=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x)&&x!=='00000000-0000-0000-0000-000000000000'
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
export const objetoSoporte=obj
const exact=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).sort().join(',')===keys.slice().sort().join(',')
const int=(x:unknown,min=1,max=999999999):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max
const parsedInt=(x:string|null,max=999999999)=>x!==null&&/^[1-9][0-9]{0,8}$/.test(x)&&int(Number(x),1,max)?Number(x):null
const fecha=(x:unknown):x is string=>typeof x==='string'&&x.length<=50&&/^\d{4}-\d\d-\d\dT/.test(x)&&Number.isFinite(Date.parse(x))
const control=/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/
export function normalizarTextoSoporte(x:unknown):string|null{
 if(typeof x!=='string'||x.length>2100)return null
 const text=x.replace(/\r\n?/g,'\n').trim()
 return text.length>=1&&text.length<=2000&&!control.test(text)&&!Array.from(text).some(c=>c.length===1&&c.charCodeAt(0)>=0xd800&&c.charCodeAt(0)<=0xdfff)?text:null
}
export function consultaSoporte(url:URL,admin:boolean):ConsultaSoporte|null{
 const names=[...url.searchParams.keys()]
 if(new Set(names).size!==names.length||names.some(k=>!(admin?['id','antes','pagina']:['antes']).includes(k)))return null
 const id=url.searchParams.get('id'),paginaRaw=url.searchParams.get('pagina'),antesRaw=url.searchParams.get('antes')
 if(id!==null&&!esUuidSoporte(id)||id!==null&&paginaRaw!==null||admin&&id===null&&antesRaw!==null)return null
 const pagina=paginaRaw===null?1:parsedInt(paginaRaw,10000),antes=antesRaw===null?null:parsedInt(antesRaw)
 if(pagina===null||antesRaw!==null&&antes===null)return null
 return {id,pagina,antes}
}
export function mutacionSoporte(x:unknown,admin:boolean,conAdjunto=false):MutacionSoporte|null{
 if(!obj(x)||typeof x.accion!=='string'||!['mensaje','leer','resolver'].includes(x.accion)||conAdjunto&&x.accion!=='mensaje')return null
 if(admin&&!esUuidSoporte(x.id))return null
 if(x.accion==='mensaje'){
  if(!exact(x,admin?['accion','id','revision','requestId','texto']:['accion','requestId','texto'])||!esUuidSoporte(x.requestId)||admin&&!int(x.revision))return null
  const texto=conAdjunto&&x.texto===''?'':normalizarTextoSoporte(x.texto);if(texto===null)return null
  return {accion:'mensaje',requestId:x.requestId,texto,...(admin?{id:x.id as string,revision:x.revision as number}:{})}
 }
 if(x.accion==='leer'){
  if(!exact(x,admin?['accion','id','hasta']:['accion','hasta'])||!int(x.hasta))return null
  return {accion:'leer',hasta:x.hasta,...(admin?{id:x.id as string}:{})}
 }
 if(!admin||!exact(x,['accion','id','revision'])||!int(x.revision))return null
 return {accion:'resolver',id:x.id as string,revision:x.revision}
}
const baseKeys=['id','estado','revision','actualizadoAt','ultimoSeq','sinLeer']
function resumen(x:Record<string,unknown>,admin:boolean):ResumenSoporte|ResumenSoporteAdmin|null{
 if(!esUuidSoporte(x.id)||!ESTADOS_SOPORTE.includes(x.estado as EstadoSoporte)||!int(x.revision)||!int(x.ultimoSeq)||x.revision<x.ultimoSeq||!int(x.sinLeer,0,x.ultimoSeq)||!fecha(x.actualizadoAt))return null
 const r={id:x.id,estado:x.estado as EstadoSoporte,revision:x.revision,actualizadoAt:x.actualizadoAt,ultimoSeq:x.ultimoSeq,sinLeer:x.sinLeer}
 if(admin){if(typeof x.nombre!=='string'||!x.nombre.trim()||x.nombre.length>240||/[\u0000-\u001f\u007f-\u009f]/.test(x.nombre))return null;return {...r,nombre:x.nombre}}
 return r
}
export function leerResumenSoporteAdmin(x:unknown):ResumenSoporteAdmin|null{
 if(!obj(x)||!exact(x,[...baseKeys,'nombre']))return null
 return resumen(x,true) as ResumenSoporteAdmin|null
}
export function leerConversacionSoporte(x:unknown,admin:boolean,antes:number|null=null):ConversacionSoporte|ConversacionSoporteAdmin|null{
 if(!obj(x)||!exact(x,[...baseKeys,...(admin?['nombre']:[]),'mensajes','hayMasAntiguos'])||!Array.isArray(x.mensajes)||x.mensajes.length>50||typeof x.hayMasAntiguos!=='boolean'||x.hayMasAntiguos&&x.mensajes.length!==50)return null
 const r=resumen(x,admin);if(!r)return null
 const mensajes:MensajeSoporte[]=[];let anterior=0
 for(const m of x.mensajes){
  if(!obj(m))return null
  const has=Object.hasOwn(m,'adjunto'),imagen=has&&obj(m.adjunto)&&exact(m.adjunto,['tipo','mime'])&&m.adjunto.tipo==='imagen'&&m.adjunto.mime==='image/webp'
  if(has&&m.adjunto!==null&&!imagen||!exact(m,['seq','autor','texto','creadoAt',...(has?['adjunto']:[])])||!int(m.seq)||m.seq<=anterior||m.seq>r.ultimoSeq||antes!==null&&m.seq>=antes||!(m.autor==='alumna'||m.autor==='equipo')||typeof m.texto!=='string'||!(imagen&&m.texto===''||normalizarTextoSoporte(m.texto)===m.texto)||!fecha(m.creadoAt))return null
  anterior=m.seq;mensajes.push({seq:m.seq,autor:m.autor,texto:m.texto,creadoAt:m.creadoAt,...(has?{adjunto:imagen?{tipo:'imagen' as const,mime:'image/webp' as const}:null}:{})})
 }
 if(antes===null&&(!mensajes.length||mensajes.at(-1)?.seq!==r.ultimoSeq))return null
 return {...r,mensajes,hayMasAntiguos:x.hayMasAntiguos}
}
export function leerListaSoporteAdmin(x:unknown,pagina:number):ListaSoporteAdmin|null{
 if(!obj(x)||!exact(x,['status','conversaciones','total','pendientes','sinLeer','pagina','tamano'])||x.status!=='ok'||x.pagina!==pagina||x.tamano!==50||!int(x.total,0)||!int(x.pendientes,0,x.total)||!int(x.sinLeer,0,x.total)||!Array.isArray(x.conversaciones)||x.conversaciones.length!==Math.min(50,Math.max(0,x.total-(pagina-1)*50)))return null
 const conversaciones:ResumenSoporteAdmin[]=[];const ids=new Set<string>()
 for(const item of x.conversaciones){const row=leerResumenSoporteAdmin(item);if(!row||ids.has(row.id))return null;ids.add(row.id);conversaciones.push(row)}
 return {estado:'lista',conversaciones,total:x.total,pendientes:x.pendientes,sinLeer:x.sinLeer,pagina,tamano:50}
}
