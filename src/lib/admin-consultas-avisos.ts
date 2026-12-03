/** Count-only projection. Never keep message bodies, names or student IDs in the shell. */
export type ResumenAvisosConsultas={estado:'lista';mensajesSinLeer:number;conversacionesSinLeer:number;pendientes:number;totalMensajesAlumna:number}
export type AlertaConsultas={tipo:'sinLeer'|'nuevos';cantidad:number}
export const CONSULTAS_RESUMEN_ENDPOINT='/api/admin/notificaciones/consultas/resumen'
export const CONSULTAS_RESUMEN_INTERVAL_MS=30_000
export const CONSULTAS_BANDEJA_ACTUALIZADA='socias:consultas-bandeja-actualizada'
const campos=['estado','mensajesSinLeer','conversacionesSinLeer','pendientes','totalMensajesAlumna'].sort().join(',')
const entero=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0
export function leerResumenAvisosConsultas(d:unknown):ResumenAvisosConsultas|null{
 if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).sort().join(',')!==campos)return null
 const {estado,mensajesSinLeer,conversacionesSinLeer,pendientes,totalMensajesAlumna}=d as Record<string,unknown>
 if(estado!=='lista'||!entero(mensajesSinLeer)||!entero(conversacionesSinLeer)||!entero(pendientes)||!entero(totalMensajesAlumna)||mensajesSinLeer>totalMensajesAlumna||conversacionesSinLeer>mensajesSinLeer||pendientes>totalMensajesAlumna)return null
 return {estado,mensajesSinLeer,conversacionesSinLeer,pendientes,totalMensajesAlumna}
}
export function siguienteAlertaConsultas(anterior:ResumenAvisosConsultas|null,actual:ResumenAvisosConsultas,visible:AlertaConsultas|null):AlertaConsultas|null{
 // Ordinary reads/replies never lower the cumulative message count. A lower
 // count (e.g. an authorized history deletion) establishes a new baseline.
 if(!anterior)return actual.mensajesSinLeer>0?{tipo:'sinLeer',cantidad:actual.mensajesSinLeer}:null
 const nuevos=actual.totalMensajesAlumna-anterior.totalMensajesAlumna
 if(nuevos<0)return actual.mensajesSinLeer>0?{tipo:'sinLeer',cantidad:actual.mensajesSinLeer}:null
 if(nuevos>0)return {tipo:'nuevos',cantidad:Math.min(Number.MAX_SAFE_INTEGER,nuevos+(visible?.tipo==='nuevos'?visible.cantidad:0))}
 return visible?.tipo==='sinLeer'?(actual.mensajesSinLeer>0?{tipo:'sinLeer',cantidad:actual.mensajesSinLeer}:null):visible
}
export const textoCantidadConsultas=(cantidad:number)=>cantidad===1?'1 mensaje de alumnas sin leer':cantidad+' mensajes de alumnas sin leer'
export const etiquetaCantidadConsultas=(cantidad:number)=>cantidad>99?'99+':String(cantidad)
export function avisarBandejaConsultasActualizada(){
 if(typeof window!=='undefined')window.dispatchEvent(new Event(CONSULTAS_BANDEJA_ACTUALIZADA))
}
