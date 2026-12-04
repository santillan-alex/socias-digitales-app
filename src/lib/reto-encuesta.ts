import {PASOS_PERFIL,OCUPACIONES,INGRESOS,normalizarNombre} from './perfil-preguntas'
export const EDICION_ENCUESTA_RETO='reto-diciembre-2026'
export type ValorEncuestaReto=string|boolean|null
export type PreguntaEncuestaReto={id:string;pregunta:string;tipo:'texto'|'telefono'|'fecha'|'opciones'|'booleano'|'foto';opcional:boolean;opciones?:string[];mostrarSi?:{preguntaId:string;igual:string|boolean}}
export type DefinicionEncuestaReto={titulo:string;introduccion:string;preguntas:PreguntaEncuestaReto[]}
export type VersionEncuestaReto={id:string;version:number;revision:number;estado:'borrador'|'publicada';activa:boolean;definicion:DefinicionEncuestaReto}
export type RespuestaEncuestaReto={usuariaId:string;versionId:string;version:number;revision:number;respuestas:Record<string,ValorEncuestaReto>;respondidas:string[];omitidas:string[];completadoAt:string|null;actualizadoAt:string}
export const PLANTILLA_ENCUESTA_RETO:DefinicionEncuestaReto={titulo:'Tu bienvenida al Reto Diciembre',introduccion:'Completá estas preguntas para empezar el Reto. Nos ayudan a conocerte y acompañarte mejor. Tus respuestas pertenecen a esta edición.',preguntas:PASOS_PERFIL.map(p=>({id:p.campo,pregunta:p.pregunta,tipo:p.tipo==='mama'?'booleano':p.tipo,opcional:p.opcional===true,...(p.campo==='ocupacion'?{opciones:[...OCUPACIONES]}:p.campo==='ingresos_actuales'?{opciones:[...INGRESOS]}:{}),...(p.campo==='titulo_profesional'?{mostrarSi:{preguntaId:'ocupacion',igual:'Profesional'}}:{})}))}
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
export const idEncuestaReto=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x)
const entero=(x:unknown)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0&&x<=999999999
const fecha=(x:unknown):x is string=>typeof x==='string'&&Number.isFinite(Date.parse(x))
const campo=(x:unknown):x is string=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,47}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x)
const claves=(x:Record<string,unknown>,permitidas:string[])=>Object.keys(x).every(k=>permitidas.includes(k))
export function definicionEncuestaReto(raw:unknown):DefinicionEncuestaReto|null{
 if(!obj(raw)||!claves(raw,['titulo','introduccion','preguntas'])||typeof raw.titulo!=='string'||raw.titulo.trim().length<3||raw.titulo.length>180||typeof raw.introduccion!=='string'||raw.introduccion.length>1500||!Array.isArray(raw.preguntas)||raw.preguntas.length<1||raw.preguntas.length>30)return null
 const vistas=new Set<string>(),preguntas:PreguntaEncuestaReto[]=[]
 for(const p of raw.preguntas){
  if(!obj(p)||!claves(p,['id','pregunta','tipo','opcional','opciones','mostrarSi'])||!campo(p.id)||vistas.has(p.id)||typeof p.pregunta!=='string'||p.pregunta.trim().length<3||p.pregunta.length>240||!['texto','telefono','fecha','opciones','booleano','foto'].includes(String(p.tipo))||typeof p.opcional!=='boolean')return null
  const pregunta:PreguntaEncuestaReto={id:p.id,pregunta:p.pregunta.trim(),tipo:p.tipo as PreguntaEncuestaReto['tipo'],opcional:p.opcional}
  if(p.tipo==='opciones'){
   if(!Array.isArray(p.opciones)||p.opciones.length<2||p.opciones.length>30||p.opciones.some(x=>typeof x!=='string'||x.trim().length<1||x.length>160))return null
   const opciones=(p.opciones as string[]).map(x=>x.trim());if(new Set(opciones).size!==opciones.length)return null
   pregunta.opciones=opciones
  }else if(p.opciones!==undefined)return null
  if(p.mostrarSi!==undefined){
   if(!obj(p.mostrarSi)||!claves(p.mostrarSi,['preguntaId','igual'])||!campo(p.mostrarSi.preguntaId)||!vistas.has(p.mostrarSi.preguntaId)||!['string','boolean'].includes(typeof p.mostrarSi.igual)||typeof p.mostrarSi.igual==='string'&&(p.mostrarSi.igual.length>160||!p.mostrarSi.igual.trim()))return null
   const condicion=p.mostrarSi,anterior=preguntas.find(q=>q.id===condicion.preguntaId)
   if(!anterior||anterior.tipo==='foto'||anterior.tipo==='booleano'&&typeof p.mostrarSi.igual!=='boolean'||anterior.tipo!=='booleano'&&typeof p.mostrarSi.igual!=='string'||anterior.tipo==='opciones'&&!anterior.opciones?.includes(p.mostrarSi.igual as string))return null
   pregunta.mostrarSi={preguntaId:p.mostrarSi.preguntaId,igual:p.mostrarSi.igual as string|boolean}
  }
  vistas.add(p.id);preguntas.push(pregunta)
 }
 return{titulo:raw.titulo.trim(),introduccion:raw.introduccion,preguntas}
}
export function versionEncuestaReto(raw:unknown):VersionEncuestaReto|null{
 if(!obj(raw)||raw.edicion!==EDICION_ENCUESTA_RETO||!idEncuestaReto(raw.id)||!entero(raw.version)||!entero(raw.revision)||!['borrador','publicada'].includes(String(raw.estado))||typeof raw.activa!=='boolean'||raw.activa&&raw.estado!=='publicada')return null
 const definicion=definicionEncuestaReto(raw.definicion);return definicion?{id:raw.id,version:raw.version as number,revision:raw.revision as number,estado:raw.estado as VersionEncuestaReto['estado'],activa:raw.activa,definicion}:null
}
export function respuestaEncuestaReto(raw:unknown,ownerId:string):RespuestaEncuestaReto|null{
 if(!idEncuestaReto(ownerId)||!obj(raw)||raw.usuaria_id!==ownerId||raw.edicion!==EDICION_ENCUESTA_RETO||!idEncuestaReto(raw.version_id)||!entero(raw.version)||!entero(raw.revision)||!obj(raw.respuestas)||Object.keys(raw.respuestas).length>30||Object.entries(raw.respuestas).some(([key,value])=>!campo(key)||!(value===null||typeof value==='boolean'||typeof value==='string'&&value.length<=2000))||!Array.isArray(raw.respondidas)||!Array.isArray(raw.omitidas)||[raw.respondidas,raw.omitidas].some(arr=>arr.length>30||new Set(arr).size!==arr.length||arr.some(x=>!campo(x)))||raw.omitidas.some(x=>!(raw.respondidas as unknown[]).includes(x))||!(raw.completado_at===null||fecha(raw.completado_at))||!fecha(raw.actualizado_at))return null
 return{usuariaId:ownerId,versionId:raw.version_id,version:raw.version as number,revision:raw.revision as number,respuestas:raw.respuestas as Record<string,ValorEncuestaReto>,respondidas:raw.respondidas as string[],omitidas:raw.omitidas as string[],completadoAt:raw.completado_at as string|null,actualizadoAt:raw.actualizado_at}
}
export function preguntasVisiblesReto(def:DefinicionEncuestaReto,respuestas:Record<string,ValorEncuestaReto>){return def.preguntas.filter(p=>!p.mostrarSi||respuestas[p.mostrarSi.preguntaId]===p.mostrarSi.igual)}
export function normalizarRespuestaReto(p:PreguntaEncuestaReto,raw:unknown,omitir:boolean,contexto:{userId:string;supabaseUrl:string}):ValorEncuestaReto{
 if(omitir){if(!p.opcional)throw Error('Completá esta respuesta para continuar.');return null}
 if(p.tipo==='booleano'){if(typeof raw!=='boolean')throw Error('Elegí una respuesta.');return raw}
 if(typeof raw!=='string'||raw.trim().length===0)throw Error('Completá esta respuesta para continuar.')
 const text=raw.trim().normalize('NFC')
 if(text.length>2000)throw Error('La respuesta es demasiado larga.')
 if(p.tipo==='opciones'&&!p.opciones?.includes(text))throw Error('Elegí una de las opciones.')
 if(p.tipo==='telefono'&&!/^[+\d()\s.-]{6,30}$/.test(text))throw Error('Revisá el teléfono e incluí el código de país.')
 if(p.tipo==='fecha'&&(!/^\d{4}-\d{2}-\d{2}$/.test(text)||!Number.isFinite(Date.parse(text))||new Date(text).toISOString().slice(0,10)!==text||Date.parse(text)>Date.now()))throw Error('Revisá la fecha de nacimiento.')
 if(p.tipo==='foto'){
  const prefix=contexto.supabaseUrl.replace(/\/$/,'')+'/storage/v1/object/public/avatars/'+contexto.userId+'/'
  if(!text.startsWith(prefix)||!/^reto-[A-Za-z0-9-]+\.(?:jpg|jpeg|png|webp)$/.test(text.slice(prefix.length)))throw Error('Subí tu foto desde este formulario.')
 }
 if(p.id==='nombre'){if(text.length<2||text.length>120)throw Error('Escribí un nombre de entre 2 y 120 caracteres.');return normalizarNombre(text)}
 if(['pais','provincia','titulo_profesional'].includes(p.id)&&(text.length>160||p.id==='pais'&&text.length<2))throw Error('Revisá esta respuesta.')
 return text
}
export function estadoRespuestasReto(def:DefinicionEncuestaReto,respuestas:Record<string,ValorEncuestaReto>,respondidas:readonly string[],omitidas:readonly string[],contexto:{userId:string;supabaseUrl:string}){
 const visibles=preguntasVisiblesReto(def,respuestas)
 const pendiente=visibles.find(p=>{if(!respondidas.includes(p.id))return true;try{normalizarRespuestaReto(p,respuestas[p.id],omitidas.includes(p.id),contexto);return false}catch{return true}})
 return{visibles,siguiente:pendiente?.id??null,completa:!pendiente}
}
export function entradaRespuestaReto(raw:unknown):{versionId:string;expected:number|null;preguntaId:string;valor:unknown;omitir:boolean}|null{
 if(!obj(raw)||Object.keys(raw).sort().join(',')!=='expected,omitir,preguntaId,valor,versionId'||!idEncuestaReto(raw.versionId)||!(raw.expected===null||entero(raw.expected))||!campo(raw.preguntaId)||typeof raw.omitir!=='boolean')return null
 return{versionId:raw.versionId,expected:raw.expected as number|null,preguntaId:raw.preguntaId,valor:raw.valor,omitir:raw.omitir}
}
export function csvEncuestaReto(celdas:unknown[]){return celdas.map(value=>{let text=value==null?'':String(value);if(/^[\s]*[=+\-@]/.test(text))text="'"+text;return'"'+text.replaceAll('"','""')+'"'}).join(',')}
