/** Safe private support read models. Reject unexpected fields rather than
 * displaying a provider or administrative record accidentally. */
export const ESTADOS_CONSULTA = { pendiente:'Pendiente', respondida:'Respondida', resuelta:'Resuelta' } as const
export type EstadoConsulta = keyof typeof ESTADOS_CONSULTA
export type ResumenConsulta = {id:string;estado:EstadoConsulta;revision:number;actualizadoAt:string;ultimoSeq:number;sinLeer:number}
export type ResumenConsultaAdmin = ResumenConsulta & {nombre:string}
export type AdjuntoConsulta={tipo:'imagen';mime:'image/webp'}
export type MensajeConsulta = {seq:number;autor:'alumna'|'equipo';texto:string;creadoAt:string;adjunto?:AdjuntoConsulta|null}
export type ConversacionConsulta = ResumenConsulta & {mensajes:MensajeConsulta[];hayMasAntiguos:boolean}
export type ConversacionConsultaAdmin = ConversacionConsulta & {nombre:string}
export type BandejaConsultas = {conversaciones:ResumenConsultaAdmin[];total:number;pendientes:number;sinLeer:number;pagina:number;tamano:50}
const objeto=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const exacto=(x:Record<string,unknown>,keys:string)=>Object.keys(x).sort().join(',')===keys
const entero=(x:unknown,min=0,max=999999999):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x)&&x!=='00000000-0000-0000-0000-000000000000'
const fecha=(x:unknown):x is string=>typeof x==='string'&&x.length<=50&&/^\d{4}-\d\d-\d\dT/.test(x)&&Number.isFinite(Date.parse(x))
const nombre=(x:unknown):x is string=>typeof x==='string'&&x.trim().length>0&&x.length<=240&&!/[\u0000-\u001f\u007f-\u009f]/.test(x)
export function normalizarTextoConsulta(x:unknown):string|null{
 if(typeof x!=='string'||x.length>2100)return null
 const texto=x.replace(/\r\n?/g,'\n').trim()
 return texto.length>0&&texto.length<=2000&&!/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/.test(texto)?texto:null
}
export const textoConsultaValido=(x:unknown):x is string=>normalizarTextoConsulta(x)!==null
export const adjuntoConsultaValido=(archivo:File|null):archivo is File=>!!archivo&&Number.isSafeInteger(archivo.size)&&archivo.size>0&&archivo.size<=3*1024*1024&&['image/jpeg','image/png','image/webp'].includes(archivo.type)
export function normalizarMensajeConsulta(texto:unknown,archivo:File|null):string|null{
 const normal=normalizarTextoConsulta(texto)
 if(archivo!==null&&!adjuntoConsultaValido(archivo))return null
 if(normal!==null)return normal
 return adjuntoConsultaValido(archivo)&&typeof texto==='string'&&texto.length<=2000&&!/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/.test(texto.replace(/\r\n?/g,'\n'))&&texto.trim()===''?'':null
}
export const mensajeConsultaValido=(texto:unknown,archivo:File|null)=>normalizarMensajeConsulta(texto,archivo)!==null
const leerAdjuntoConsulta=(x:unknown):AdjuntoConsulta|null=>objeto(x)&&exacto(x,'mime,tipo')&&x.tipo==='imagen'&&x.mime==='image/webp'?{tipo:'imagen',mime:'image/webp'}:null
/** Only these fixed origin-relative paths may be used for private images. */
export function enlaceAdjuntoConsultaUI(admin:boolean,id:unknown,seq:unknown):string|null{
 if(!uuid(id)||!entero(seq,1))return null
 return (admin?'/api/admin/notificaciones/consultas':'/api/reto-diciembre/soporte')+'/'+id+'/'+String(seq)+'/adjunto'
}
const estadoConsulta=(x:unknown):x is EstadoConsulta=>typeof x==='string'&&Object.hasOwn(ESTADOS_CONSULTA,x)
function resumen(x:Record<string,unknown>):ResumenConsulta|null{
 if(!uuid(x.id)||!estadoConsulta(x.estado)||!entero(x.revision,1,999999999)||!fecha(x.actualizadoAt)||!entero(x.ultimoSeq,1)||x.revision<x.ultimoSeq||!entero(x.sinLeer,0,x.ultimoSeq))return null
 return {id:x.id,estado:x.estado,revision:x.revision,actualizadoAt:x.actualizadoAt,ultimoSeq:x.ultimoSeq,sinLeer:x.sinLeer}
}
function mensaje(x:unknown):MensajeConsulta|null{
 if(!objeto(x)||(!exacto(x,'autor,creadoAt,seq,texto')&&!exacto(x,'adjunto,autor,creadoAt,seq,texto'))||!entero(x.seq,1)||!(x.autor==='alumna'||x.autor==='equipo')||!fecha(x.creadoAt))return null
 const tieneAdjunto=Object.hasOwn(x,'adjunto'),adjunto=tieneAdjunto&&x.adjunto!==null?leerAdjuntoConsulta(x.adjunto):null
 if(tieneAdjunto&&x.adjunto!==null&&!adjunto)return null
 if(!(adjunto&&x.texto===''||textoConsultaValido(x.texto)&&normalizarTextoConsulta(x.texto)===x.texto))return null
 return {seq:x.seq,autor:x.autor,texto:x.texto as string,creadoAt:x.creadoAt,...(tieneAdjunto?{adjunto}:{})}
}
function conversacion(x:unknown,admin:false,antes:number|null):ConversacionConsulta|null
function conversacion(x:unknown,admin:true,antes:number|null):ConversacionConsultaAdmin|null
function conversacion(x:unknown,admin:boolean,antes:number|null):ConversacionConsulta|ConversacionConsultaAdmin|null{
 if(!objeto(x)||!exacto(x,admin?'actualizadoAt,estado,hayMasAntiguos,id,mensajes,nombre,revision,sinLeer,ultimoSeq':'actualizadoAt,estado,hayMasAntiguos,id,mensajes,revision,sinLeer,ultimoSeq')||typeof x.hayMasAntiguos!=='boolean'||!Array.isArray(x.mensajes)||x.mensajes.length>50||x.hayMasAntiguos&&x.mensajes.length!==50||admin&&!nombre(x.nombre))return null
 const r=resumen(x);if(!r)return null
 const mensajes:MensajeConsulta[]=[]
 for(const item of x.mensajes){const m=mensaje(item);if(!m||m.seq>r.ultimoSeq||antes!==null&&m.seq>=antes||mensajes.length&&m.seq<=mensajes[mensajes.length-1].seq)return null;mensajes.push(m)}
 if(antes===null&&(!mensajes.length||mensajes.at(-1)?.seq!==r.ultimoSeq))return null
 const c={...r,mensajes,hayMasAntiguos:x.hayMasAntiguos}
 return admin?{...c,nombre:x.nombre as string}:c
}
export function leerConsultaPropiaUI(x:unknown,antes:number|null=null):{conversacion:ConversacionConsulta|null}|null{
 if(!objeto(x)||!exacto(x,'conversacion,estado')||x.estado!=='lista')return null
 if(x.conversacion===null)return {conversacion:null}
 const c=conversacion(x.conversacion,false,antes);return c?{conversacion:c}:null
}
export function leerConsultaAdminUI(x:unknown,id:string,antes:number|null=null):ConversacionConsultaAdmin|null{
 if(!objeto(x)||!exacto(x,'conversacion,estado')||x.estado!=='lista')return null
 const c=conversacion(x.conversacion,true,antes);return c?.id===id?c:null
}
export function leerBandejaConsultasUI(x:unknown,pagina:number):BandejaConsultas|null{
 if(!objeto(x)||!exacto(x,'conversaciones,estado,pagina,pendientes,sinLeer,tamano,total')||x.estado!=='lista'||!Array.isArray(x.conversaciones)||x.conversaciones.length>50||!entero(x.total)||!entero(x.pendientes,0,x.total)||!entero(x.sinLeer,0,x.total)||!entero(x.pagina,1,10000)||x.pagina!==pagina||x.tamano!==50)return null
 const conversaciones:ResumenConsultaAdmin[]=[],vistos=new Set<string>()
 for(const row of x.conversaciones){if(!objeto(row)||!exacto(row,'actualizadoAt,estado,id,nombre,revision,sinLeer,ultimoSeq')||!nombre(row.nombre))return null;const r=resumen(row);if(!r||vistos.has(r.id))return null;vistos.add(r.id);conversaciones.push({...r,nombre:row.nombre})}
 if(conversaciones.length!==Math.max(0,Math.min(50,x.total-(x.pagina-1)*50)))return null
 return {conversaciones,total:x.total,pendientes:x.pendientes,sinLeer:x.sinLeer,pagina:x.pagina,tamano:50}
}
export const consultaGuardadaUI=(x:unknown):boolean=>objeto(x)&&exacto(x,'ok')&&x.ok===true
export function sumarMensajesAnteriores<T extends ConversacionConsulta>(actual:T,anterior:T):T|null{
 if(actual.id!==anterior.id||actual.revision!==anterior.revision||actual.ultimoSeq!==anterior.ultimoSeq||!actual.mensajes.length||anterior.mensajes.some(m=>m.seq>=actual.mensajes[0].seq)||!anterior.mensajes.length&&anterior.hayMasAntiguos)return null
 return {...actual,mensajes:[...anterior.mensajes,...actual.mensajes],hayMasAntiguos:anterior.hayMasAntiguos}
}
export function fechaConsulta(x:string){
 return new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Cordoba',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(x))
}
export const soporteRetoVisible=(env:Record<string,string|undefined>=process.env)=>env.RETO_DICIEMBRE_ENABLED==='true'&&env.SOCIAS_RETO_SOPORTE_ENABLED==='true'&&env.SOCIAS_RETO_SOPORTE_SCHEMA_READY==='true'

/** Older secure mobile browsers may lack randomUUID; use only CSPRNG bytes. */
export function nuevoRequestIdConsulta(cryptoApi:Pick<Crypto,'randomUUID'|'getRandomValues'>=globalThis.crypto):string{
 if(typeof cryptoApi?.randomUUID==='function')return cryptoApi.randomUUID()
 if(typeof cryptoApi?.getRandomValues!=='function')throw Error('No secure random source')
 const b=cryptoApi.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128
 const h=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('')
 return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20)
}
