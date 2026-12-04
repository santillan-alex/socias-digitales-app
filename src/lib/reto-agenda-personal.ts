/** Own private Reto Diciembre agenda. Official class/calendar data is separate. */
export type TipoAgendaPersonal='evento'|'tarea'|'nota'
export type AgendaPersonalItem={id:string;tipo:TipoAgendaPersonal;fecha:string;titulo:string;detalle:string|null;hora:string|null;completada:boolean;revision:number}
type Campos={fecha:string;titulo:string;detalle:string|null;hora:string|null}
export type AgendaPersonalInput=
 |({accion:'crear';requestId:string;tipo:TipoAgendaPersonal}&Campos)
 |({accion:'editar';id:string;revision:number}&Campos)
 |{accion:'completar';id:string;revision:number;completada:boolean}
 |{accion:'eliminar';id:string;revision:number}
export type RangoAgendaPersonal={desde:string;hasta:string}
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const exact=(x:Record<string,unknown>,keys:string)=>Object.keys(x).sort().join(',')===keys
const id=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x)
const revision=(x:unknown,max=999999999):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=1&&x<=max
const tipo=(x:unknown):x is TipoAgendaPersonal=>x==='evento'||x==='tarea'||x==='nota'
const texto=(x:unknown,max:number,multiline=false):x is string=>typeof x==='string'&&x.trim()===x&&x.length>0&&Array.from(x).length<=max&&!/[\uD800-\uDFFF]/u.test(x)&&!(multiline?/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/:/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/).test(x)
const hora=(x:unknown):x is string|null=>x===null||typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x)
export const fechaAgendaEdicion=(x:unknown):x is string=>typeof x==='string'&&/^2026-12-(0[1-9]|[12][0-9]|3[01])$/.test(x)
const fechaCalendario=(x:unknown):x is string=>{
 if(typeof x!=='string'||!/^20\d\d-\d\d-\d\d$|^2100-\d\d-\d\d$/.test(x))return false
 const n=Date.parse(x+'T00:00:00.000Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===x
}
export function rangoAgendaPersonal(url:URL):RangoAgendaPersonal|null{
 const q=url.searchParams,desde=q.get('desde'),hasta=q.get('hasta')
 if(q.size!==2||q.getAll('desde').length!==1||q.getAll('hasta').length!==1||!fechaCalendario(desde)||!fechaCalendario(hasta))return null
 const delta=Date.parse(hasta+'T00:00:00.000Z')-Date.parse(desde+'T00:00:00.000Z')
 return delta>=0&&delta<=41*86400000?{desde,hasta}:null
}
function campos(x:Record<string,unknown>):Campos|null{
 return fechaAgendaEdicion(x.fecha)&&texto(x.titulo,120)&&(x.detalle===null||texto(x.detalle,1000,true))&&hora(x.hora)?{fecha:x.fecha,titulo:x.titulo,detalle:x.detalle,hora:x.hora}:null
}
export function validarAgendaPersonal(raw:unknown):AgendaPersonalInput|null{
 if(!obj(raw))return null
 if(raw.accion==='crear'&&exact(raw,'accion,detalle,fecha,hora,requestId,tipo,titulo')&&id(raw.requestId)&&tipo(raw.tipo)){
  const d=campos(raw);return d?{accion:'crear',requestId:raw.requestId,tipo:raw.tipo,...d}:null
 }
 if(!id(raw.id)||!revision(raw.revision,999999998))return null
 if(raw.accion==='editar'&&exact(raw,'accion,detalle,fecha,hora,id,revision,titulo')){
  const d=campos(raw);return d?{accion:'editar',id:raw.id,revision:raw.revision,...d}:null
 }
 if(raw.accion==='completar'&&exact(raw,'accion,completada,id,revision')&&typeof raw.completada==='boolean')return {accion:'completar',id:raw.id,revision:raw.revision,completada:raw.completada}
 if(raw.accion==='eliminar'&&exact(raw,'accion,id,revision'))return {accion:'eliminar',id:raw.id,revision:raw.revision}
 return null
}
export function leerAgendaPersonalItem(raw:unknown):AgendaPersonalItem|null{
 if(!obj(raw)||!exact(raw,'completada,detalle,fecha,hora,id,revision,tipo,titulo')||!id(raw.id)||!revision(raw.revision)||!tipo(raw.tipo)||typeof raw.completada!=='boolean'||raw.tipo!=='tarea'&&raw.completada)return null
 const d=campos(raw);return d?{id:raw.id,tipo:raw.tipo,revision:raw.revision,completada:raw.completada,...d}:null
}
export function leerAgendaPersonalLista(raw:unknown,rango:RangoAgendaPersonal):AgendaPersonalItem[]|null{
 if(!obj(raw)||!exact(raw,'items,status')||raw.status!=='ok'||!Array.isArray(raw.items)||raw.items.length>300)return null
 const result:AgendaPersonalItem[]=[],ids=new Set<string>()
 for(const row of raw.items){const item=leerAgendaPersonalItem(row);if(!item||ids.has(item.id)||item.fecha<rango.desde||item.fecha>rango.hasta)return null;ids.add(item.id);result.push(item)}
 return result
}
export function leerAgendaPersonalGuardado(raw:unknown,input:AgendaPersonalInput):{item:AgendaPersonalItem}|{id:string}|null{
 if(!obj(raw)||raw.status!=='ok')return null
 if(input.accion==='eliminar')return exact(raw,'id,status')&&raw.id===input.id?{id:raw.id}:null
 if(!exact(raw,'item,status'))return null
 const item=leerAgendaPersonalItem(raw.item)
 if(!item||item.id!==(input.accion==='crear'?input.requestId:input.id)||item.revision!==(input.accion==='crear'?1:input.revision+1))return null
 if(input.accion==='crear'&&(item.tipo!==input.tipo||item.completada))return null
 if(input.accion==='crear'||input.accion==='editar'){
  if(item.fecha!==input.fecha||item.titulo!==input.titulo||item.detalle!==input.detalle||item.hora!==input.hora)return null
 }
 if(input.accion==='completar'&&(item.tipo!=='tarea'||item.completada!==input.completada))return null
 return {item}
}
