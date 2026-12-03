import 'server-only'
import {autorizarSoporteReto,errorSoporte} from './reto-support-server'
import {objetoSoporte} from './reto-support'
export type ResumenNotificacionesSoporte={estado:'lista';mensajesSinLeer:number;conversacionesSinLeer:number;pendientes:number;totalMensajesAlumna:number}
const entero=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0
/** Existing immutable message rows are the events. This read is count-only and
 * never changes the team's acknowledgment nor creates a second notification. */
export async function leerResumenNotificacionesSoporte(){
 const auth=await autorizarSoporteReto(true);if(auth.status!==200)return errorSoporte(auth.status)
 try{
  const r=await auth.db.rpc('resumen_reto_soporte_notificaciones',{p_actor:auth.actor,p_session:auth.session})
  if(r.error||!objetoSoporte(r.data))return errorSoporte(503)
  const d=r.data
  if(d.status==='denied')return errorSoporte(403)
  if(d.status!=='ok'||Object.keys(d).sort().join(',')!=='conversacionesSinLeer,mensajesSinLeer,pendientes,status,totalMensajesAlumna'||!entero(d.mensajesSinLeer)||!entero(d.conversacionesSinLeer)||!entero(d.pendientes)||!entero(d.totalMensajesAlumna)||d.conversacionesSinLeer>d.mensajesSinLeer||d.mensajesSinLeer>d.totalMensajesAlumna||d.pendientes>d.totalMensajesAlumna)return errorSoporte(503)
  const resumen:ResumenNotificacionesSoporte={estado:'lista',mensajesSinLeer:d.mensajesSinLeer,conversacionesSinLeer:d.conversacionesSinLeer,pendientes:d.pendientes,totalMensajesAlumna:d.totalMensajesAlumna}
  return {status:200,...resumen}
 }catch{return errorSoporte(503)}
}
