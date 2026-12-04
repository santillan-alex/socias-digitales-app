import type {VistaRankingNegocioReto} from './reto-business-server'

/** Sólo se envían al navegador los diez puestos visibles y la posición propia;
 * nunca el listado completo de la cohorte ni una fila financiera privada. */
export type VistaRankingRetoVisible={estado:VistaRankingNegocioReto['estado'];miPosicion:number|null;filas:{nombre:string;puntos:number;posicion:number;esMiCuenta:boolean}[]}
export function rankingRetoNoDisponible(estado:Exclude<VistaRankingRetoVisible['estado'],'listo'>='error'):VistaRankingRetoVisible{return {estado,miPosicion:null,filas:[]}}
export function rankingRetoVisible(lectura:VistaRankingNegocioReto):VistaRankingRetoVisible{
 if(lectura.estado!=='listo')return rankingRetoNoDisponible(lectura.estado)
 const propia=lectura.filas.find(row=>row.esMiCuenta)
 return {estado:'listo',miPosicion:propia?.posicion??null,filas:lectura.filas.filter(row=>row.puntos>0&&row.posicion!==null).slice(0,10).map(row=>({nombre:row.nombre,puntos:row.puntos,posicion:row.posicion!,esMiCuenta:row.esMiCuenta}))}
}
const object=(v:unknown):v is Record<string,unknown>=>Boolean(v)&&typeof v==='object'&&!Array.isArray(v)
const position=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0
export function leerRankingRetoVisible(input:unknown):VistaRankingRetoVisible|null{
 if(!object(input)||Object.keys(input).sort().join()!=='estado,filas,miPosicion'||input.estado!=='listo'||!Array.isArray(input.filas)||input.filas.length>10||!(input.miPosicion===null||position(input.miPosicion)))return null
 let previous=0,miFila=false
 const filas:VistaRankingRetoVisible['filas']=[]
 for(const row of input.filas){
  if(!object(row)||Object.keys(row).sort().join()!=='esMiCuenta,nombre,posicion,puntos'||typeof row.nombre!=='string'||!row.nombre.trim()||row.nombre.length>120||typeof row.puntos!=='number'||!Number.isFinite(row.puntos)||row.puntos<=0||!position(row.posicion)||row.posicion<previous||typeof row.esMiCuenta!=='boolean'||row.esMiCuenta&&(miFila||row.posicion!==input.miPosicion))return null
  previous=row.posicion;miFila ||= row.esMiCuenta;filas.push({nombre:row.nombre,puntos:row.puntos,posicion:row.posicion,esMiCuenta:row.esMiCuenta})
 }
 return {estado:'listo',miPosicion:input.miPosicion,filas}
}
export const INTERVALO_RANKING_RETO=60_000
const MINIMO_ENTRE_LECTURAS=10_000,MAXIMA_ESPERA=20_000
export async function obtenerRankingReto(signal:AbortSignal,fetcher:typeof fetch=fetch):Promise<VistaRankingRetoVisible>{
 const response=await fetcher('/api/reto-diciembre/ranking',{method:'GET',cache:'no-store',credentials:'same-origin',signal})
 if(response.status===401||response.status===403)return rankingRetoNoDisponible('denegado')
 if(response.status===404)return rankingRetoNoDisponible('deshabilitado')
 if(!response.ok)return rankingRetoNoDisponible()
 return leerRankingRetoVisible(await response.json())??rankingRetoNoDisponible()
}
type RelojRanking={ahora:()=>number;intervalo:(callback:()=>void,ms:number)=>number;cancelarIntervalo:(id:number)=>void;timeout:(callback:()=>void,ms:number)=>number;cancelarTimeout:(id:number)=>void}
/** Una consulta a la vez. SSR ya comprobó el estado inicial, por eso no se
 * repite al hidratar. Focus/visibilidad aceleran la siguiente lectura, sin
 * volver a enviar una consulta ya iniciada ni pedir datos desde atrás. */
export function montarActualizacionRankingReto({visible,reloj,obtener,publicar}:{visible:()=>boolean;reloj:RelojRanking;obtener:(signal:AbortSignal)=>Promise<VistaRankingRetoVisible>;publicar:(vista:VistaRankingRetoVisible)=>void}){
 let activa=true,ultima=reloj.ahora(),pendiente:{controller:AbortController;timer:number}|null=null
 const cancelarPendiente=()=>{if(pendiente){const actual=pendiente;pendiente=null;reloj.cancelarTimeout(actual.timer);actual.controller.abort();ultima=-Infinity}}
 const cerrar=()=>{activa=false;reloj.cancelarIntervalo(intervalId);cancelarPendiente()}
 const refrescar=async()=>{
  if(!activa||!visible()||pendiente||reloj.ahora()-ultima<MINIMO_ENTRE_LECTURAS)return
  ultima=reloj.ahora()
  const peticion={controller:new AbortController(),timer:0};pendiente=peticion
  peticion.timer=reloj.timeout(()=>{if(pendiente!==peticion)return;cancelarPendiente();if(activa&&visible())publicar(rankingRetoNoDisponible())},MAXIMA_ESPERA)
  try{
   const resultado=await obtener(peticion.controller.signal)
   if(!activa||pendiente!==peticion||peticion.controller.signal.aborted||!visible())return
   publicar(resultado)
   if(resultado.estado==='denegado'||resultado.estado==='deshabilitado')cerrar()
  }catch{if(activa&&pendiente===peticion&&!peticion.controller.signal.aborted&&visible())publicar(rankingRetoNoDisponible())}
  finally{if(pendiente===peticion){pendiente=null;reloj.cancelarTimeout(peticion.timer)}}
 }
 const alCambiarVisibilidad=()=>{if(!activa)return;if(!visible())cancelarPendiente();else void refrescar()}
 const intervalId=reloj.intervalo(()=>void refrescar(),INTERVALO_RANKING_RETO)
 return {alCambiarVisibilidad,cerrar}
}
