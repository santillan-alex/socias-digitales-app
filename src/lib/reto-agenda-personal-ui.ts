export type TipoAgendaPersonal='evento'|'tarea'|'nota'
export type ItemAgendaPersonal={id:string;tipo:TipoAgendaPersonal;fecha:string;titulo:string;detalle:string|null;hora:string|null;completada:boolean;revision:number}
export type CamposAgendaPersonal=Pick<ItemAgendaPersonal,'tipo'|'fecha'|'titulo'|'detalle'|'hora'>
export type VistaAgendaPersonal='mes'|'semana'
export type RangoAgendaPersonal={desde:string;hasta:string;dias:string[]}
export type AccionAgendaPersonal=
 |({accion:'crear';requestId:string}&CamposAgendaPersonal)
 |({accion:'editar';id:string;revision:number}&Omit<CamposAgendaPersonal,'tipo'>)
 |{accion:'completar';id:string;revision:number;completada:boolean}
 |{accion:'eliminar';id:string;revision:number}
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const exact=(v:Record<string,unknown>,k:string)=>Object.keys(v).sort().join(',')===k
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v)&&v!=='00000000-0000-0000-0000-000000000000'
const revision=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=1&&v<=999999999
export const tiposAgendaPersonal:Record<TipoAgendaPersonal,string>={evento:'Evento',tarea:'Tarea',nota:'Nota'}
export const esTipoAgendaPersonal=(v:unknown):v is TipoAgendaPersonal=>typeof v==='string'&&Object.hasOwn(tiposAgendaPersonal,v)
const iso=(ms:number)=>new Date(ms).toISOString().slice(0,10)
const DIA=86400000
export function fechaAgendaPersonal(v:unknown):v is string{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false
 const n=Date.parse(v+'T12:00:00Z');return Number.isFinite(n)&&iso(n)===v
}
export const fechaRetoEditable=(v:unknown):v is string=>fechaAgendaPersonal(v)&&v>='2026-12-01'&&v<='2026-12-31'
const texto=(v:unknown,max:number,multiline=false):string|null=>{
 if(typeof v!=='string')return null
 const normal=v.replace(/\r\n?/g,'\n').trim()
 return normal&&Array.from(normal).length<=max&&!/[\uD800-\uDFFF]/u.test(normal)&&!(multiline?/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/:/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/).test(normal)?normal:null
}
const esHora=(v:unknown):v is string=>typeof v==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)
export function normalizarCamposAgendaPersonal(raw:unknown):CamposAgendaPersonal|null{
 if(!obj(raw)||!exact(raw,'detalle,fecha,hora,tipo,titulo')||!esTipoAgendaPersonal(raw.tipo)||!fechaRetoEditable(raw.fecha))return null
 const titulo=texto(raw.titulo,120),detalle=typeof raw.detalle==='string'&&raw.detalle.trim()===''?null:raw.detalle===null?null:texto(raw.detalle,1000,true),hora=raw.hora===null||raw.hora===''?null:esHora(raw.hora)?raw.hora:null
 if(!titulo||raw.detalle!==null&&!(typeof raw.detalle==='string'&&raw.detalle.trim()==='')&&!detalle||raw.hora!==null&&raw.hora!==''&&!hora)return null
 return {tipo:raw.tipo,fecha:raw.fecha,titulo,detalle,hora}
}
export function leerItemAgendaPersonalUI(raw:unknown):ItemAgendaPersonal|null{
 if(!obj(raw)||!exact(raw,'completada,detalle,fecha,hora,id,revision,tipo,titulo')||!uuid(raw.id)||!revision(raw.revision)||typeof raw.completada!=='boolean'||raw.tipo!=='tarea'&&raw.completada)return null
 const {tipo,fecha,titulo,detalle,hora}=raw,d=normalizarCamposAgendaPersonal({tipo,fecha,titulo,detalle,hora})
 if(!d||d.titulo!==titulo||d.detalle!==detalle||d.hora!==hora)return null
 return {id:raw.id,...d,completada:raw.completada,revision:raw.revision}
}
export function leerAgendaPersonalUI(raw:unknown,rango:Pick<RangoAgendaPersonal,'desde'|'hasta'>):ItemAgendaPersonal[]|null{
 if(!obj(raw)||!exact(raw,'estado,items')||raw.estado!=='lista'||!Array.isArray(raw.items)||raw.items.length>300)return null
 const rows:ItemAgendaPersonal[]=[],seen=new Set<string>()
 for(const value of raw.items){const item=leerItemAgendaPersonalUI(value);if(!item||seen.has(item.id)||item.fecha<rango.desde||item.fecha>rango.hasta)return null;seen.add(item.id);rows.push(item)}
 return rows.sort(ordenAgendaPersonal)
}
export const ordenAgendaPersonal=(a:ItemAgendaPersonal,b:ItemAgendaPersonal)=>a.fecha.localeCompare(b.fecha)||(a.hora??'99:99').localeCompare(b.hora??'99:99')||a.id.localeCompare(b.id)
const mismosCampos=(item:ItemAgendaPersonal,campos:CamposAgendaPersonal)=>item.tipo===campos.tipo&&item.fecha===campos.fecha&&item.titulo===campos.titulo&&item.detalle===campos.detalle&&item.hora===campos.hora
export function confirmarAgendaPersonalUI(raw:unknown,accion:AccionAgendaPersonal,previo?:ItemAgendaPersonal|null):ItemAgendaPersonal|'eliminado'|null{
 if(!obj(raw)||raw.estado!=='lista')return null
 if(accion.accion==='eliminar')return exact(raw,'estado,id')&&raw.id===accion.id?'eliminado':null
 if(!exact(raw,'estado,item'))return null
 const item=leerItemAgendaPersonalUI(raw.item);if(!item)return null
 if(accion.accion==='crear')return item.id===accion.requestId&&item.revision===1&&!item.completada&&mismosCampos(item,accion)?item:null
 if(!previo||previo.id!==accion.id||previo.revision!==accion.revision||item.id!==previo.id||item.revision!==previo.revision+1||item.tipo!==previo.tipo)return null
 return accion.accion==='editar'?mismosCampos(item,{...accion,tipo:previo.tipo})&&item.completada===previo.completada?item:null:mismosCampos(item,previo)&&item.completada===accion.completada&&item.tipo==='tarea'?item:null
}
export function moverDiaAgendaPersonal(dia:string,incremento:number){return iso(Date.parse(dia+'T12:00:00Z')+incremento*DIA)}
export function moverMesAgendaPersonal(dia:string,incremento:number){const [a,m]=dia.split('-').map(Number);return iso(Date.UTC(a,m-1+incremento,1,12))}
export function rangoAgendaPersonal(dia:string,vista:VistaAgendaPersonal):RangoAgendaPersonal{
 if(!fechaAgendaPersonal(dia))throw Error('Fecha incorrecta')
 const n=new Date(dia+'T12:00:00Z'),start=vista==='semana'?n:new Date(Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),1,12))
 const desde=moverDiaAgendaPersonal(iso(start.getTime()),-((start.getUTCDay()+6)%7))
 const fin=vista==='semana'?moverDiaAgendaPersonal(desde,6):iso(Date.UTC(n.getUTCFullYear(),n.getUTCMonth()+1,0,12))
 const hasta=vista==='semana'?fin:moverDiaAgendaPersonal(fin,6-((new Date(fin+'T12:00:00Z').getUTCDay()+6)%7))
 const total=Math.round((Date.parse(hasta+'T12:00:00Z')-Date.parse(desde+'T12:00:00Z'))/DIA)+1
 return {desde,hasta,dias:Array.from({length:total},(_,i)=>moverDiaAgendaPersonal(desde,i))}
}
export function nuevoIdAgendaPersonal(cryptoApi:Pick<Crypto,'randomUUID'|'getRandomValues'>=globalThis.crypto){
 if(typeof cryptoApi?.randomUUID==='function')return cryptoApi.randomUUID()
 if(typeof cryptoApi?.getRandomValues!=='function')throw Error('No secure random')
 const b=cryptoApi.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('')
 return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20)
}
