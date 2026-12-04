import {definicionEncuestaReto,preguntasVisiblesReto,type DefinicionEncuestaReto,type PreguntaEncuestaReto,type RespuestaEncuestaReto,type VersionEncuestaReto} from './reto-encuesta'

// Preset for a draft only. Published definitions, IDs and existing answers are
// never rewritten; the existing save/publication flow owns persistence.
export const PREGUNTAS_VENTAS_RETO:readonly PreguntaEncuestaReto[]=[
 {id:'ventas_actualmente',pregunta:'¿Te dedicás actualmente a las ventas?',tipo:'booleano',opcional:false},
 {id:'experiencia_venta_directa',pregunta:'¿Formás o formaste parte de alguna empresa de venta directa?',tipo:'opciones',opcional:false,opciones:['Actualmente','En el pasado','Nunca']},
 {id:'equipo_armado',pregunta:'¿Armaste un equipo?',tipo:'booleano',opcional:false},
]
const sinAcentos=(texto:string)=>texto.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es-AR').replace(/[¿?]/g,'').trim().replace(/\s+/g,' ')
const mismaPregunta=(a:PreguntaEncuestaReto,b:PreguntaEncuestaReto)=>sinAcentos(a.pregunta)===sinAcentos(b.pregunta)
const mismaForma=(a:PreguntaEncuestaReto,b:PreguntaEncuestaReto)=>mismaPregunta(a,b)&&a.tipo===b.tipo&&a.opcional===b.opcional&&!a.mostrarSi&&JSON.stringify(a.opciones??null)===JSON.stringify(b.opciones??null)
export type PresetVentasReto={estado:'lista';definicion:DefinicionEncuestaReto;agregadas:number}|{estado:'invalida'|'conflicto'|'limite'}
export function agregarPreguntasVentasReto(definicion:DefinicionEncuestaReto|null):PresetVentasReto{
 if(!definicion||!definicionEncuestaReto(definicion))return {estado:'invalida'}
 const agregar:PreguntaEncuestaReto[]=[]
 for(const objetivo of PREGUNTAS_VENTAS_RETO){
  const existentes=definicion.preguntas.filter(p=>p.id===objetivo.id||mismaPregunta(p,objetivo))
  if(existentes.length>1||existentes.length===1&&!mismaForma(existentes[0],objetivo))return {estado:'conflicto'}
  if(!existentes.length)agregar.push({...objetivo,...(objetivo.opciones?{opciones:[...objetivo.opciones]}:{})})
 }
 if(definicion.preguntas.length+agregar.length>30)return {estado:'limite'}
 if(!agregar.length)return {estado:'lista',definicion,agregadas:0}
 // Keep all original question ordering and conditions, especially the final
 // profile photo. New questions are inserted immediately before that photo.
 const foto=definicion.preguntas.findIndex(p=>p.tipo==='foto'),posicion=foto<0?definicion.preguntas.length:foto
 const siguiente={...definicion,preguntas:[...definicion.preguntas.slice(0,posicion),...agregar,...definicion.preguntas.slice(posicion)]}
 return definicionEncuestaReto(siguiente)?{estado:'lista',definicion:siguiente,agregadas:agregar.length}:{estado:'invalida'}
}
export function esPreguntaVentasReto(p:PreguntaEncuestaReto){return PREGUNTAS_VENTAS_RETO.some(q=>mismaForma(p,q))}
export function filtroVersionInicialReto(versiones:readonly VersionEncuestaReto[]){const activa=versiones.find(v=>v.estado==='publicada'&&v.activa);return activa?String(activa.version):'todas'}
export type MedicionOpcionReto={label:string;cantidad:number;porcentaje:number|null}
export type MedicionPreguntaReto={id:string;pregunta:string;ventas:boolean;aplicables:number;validas:number;omitidas:number;sinRespuesta:number;noAplicaban:number;opciones:MedicionOpcionReto[]}
export type MedicionVersionReto={id:string;version:number;activa:boolean;filas:number;preguntas:MedicionPreguntaReto[]}

/** Keep each published version separate, even when question IDs were copied
 * into a later form; a row is counted only with its exact own version+ID and
 * a valid recorded visible answer. Missing, skipped and stale branch answers
 * are never a fabricated "No" or part of the percentage denominator. */
export function medirEncuestaReto(versiones:readonly VersionEncuestaReto[],filas:readonly RespuestaEncuestaReto[],filtro:string):MedicionVersionReto[]|null{
 const elegidas=versiones.filter(v=>v.estado==='publicada'&&(filtro==='todas'||String(v.version)===filtro)).slice().sort((a,b)=>b.version-a.version)
 const mapa=new Map(elegidas.map(v=>[v.id,v])),vistas=new Set<string>()
 if(mapa.size!==elegidas.length||new Set(elegidas.map(v=>v.version)).size!==elegidas.length)return null
 for(const fila of filas){const v=mapa.get(fila.versionId);if(!v||v.version!==fila.version||vistas.has(fila.usuariaId))return null;vistas.add(fila.usuariaId)}
 return elegidas.map(version=>{
  const propias=filas.filter(f=>f.versionId===version.id&&f.version===version.version)
  const visibles=propias.map(f=>({fila:f,ids:new Set(preguntasVisiblesReto(version.definicion,f.respuestas).map(p=>p.id))}))
  const preguntas:MedicionPreguntaReto[]=version.definicion.preguntas.filter(p=>p.tipo==='booleano'||p.tipo==='opciones').map(p=>{
   const opciones=p.tipo==='booleano'?[{valor:true,label:'Sí'},{valor:false,label:'No'}]:(p.opciones??[]).map(valor=>({valor,label:valor}))
   const cantidades=opciones.map(()=>0);let aplicables=0,validas=0,omitidas=0
   for(const {fila,ids} of visibles){
    if(!ids.has(p.id))continue
    aplicables++
    if(!fila.respondidas.includes(p.id)||!Object.hasOwn(fila.respuestas,p.id))continue
    const valor=fila.respuestas[p.id]
    if(fila.omitidas.includes(p.id)){if(p.opcional&&valor===null)omitidas++;continue}
    const i=opciones.findIndex(o=>o.valor===valor)
    if(i<0)continue
    cantidades[i]++;validas++
   }
   return {id:p.id,pregunta:p.pregunta,ventas:esPreguntaVentasReto(p),aplicables,validas,omitidas,sinRespuesta:aplicables-validas-omitidas,noAplicaban:propias.length-aplicables,
    opciones:opciones.map((o,i)=>({label:o.label,cantidad:cantidades[i],porcentaje:validas>0?100*cantidades[i]/validas:null}))}
  })
  preguntas.sort((a,b)=>Number(b.ventas)-Number(a.ventas))
  return {id:version.id,version:version.version,activa:version.activa,filas:propias.length,preguntas}
 })
}
