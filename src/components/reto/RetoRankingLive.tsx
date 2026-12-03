'use client'
import {useEffect,useState} from 'react'
import {montarActualizacionRankingReto,obtenerRankingReto,type VistaRankingRetoVisible} from '@/lib/reto-ranking-live'
import s from './RetoVentas.module.css'
export default function RetoRankingLive({lectura}:{lectura:VistaRankingRetoVisible}){
 const [actual,setActual]=useState<{base:VistaRankingRetoVisible;vista:VistaRankingRetoVisible}|null>(null)
 const vista=actual?.base===lectura?actual.vista:lectura
 useEffect(()=>{
  if(lectura.estado==='denegado'||lectura.estado==='deshabilitado')return
  const control=montarActualizacionRankingReto({visible:()=>document.visibilityState==='visible'&&document.hasFocus(),reloj:{ahora:Date.now,intervalo:(fn,ms)=>window.setInterval(fn,ms),cancelarIntervalo:id=>window.clearInterval(id),timeout:(fn,ms)=>window.setTimeout(fn,ms),cancelarTimeout:id=>window.clearTimeout(id)},obtener:obtenerRankingReto,publicar:view=>setActual({base:lectura,vista:view})})
  window.addEventListener('focus',control.alCambiarVisibilidad);window.addEventListener('blur',control.alCambiarVisibilidad);document.addEventListener('visibilitychange',control.alCambiarVisibilidad)
  return()=>{window.removeEventListener('focus',control.alCambiarVisibilidad);window.removeEventListener('blur',control.alCambiarVisibilidad);document.removeEventListener('visibilitychange',control.alCambiarVisibilidad);control.cerrar()}
 },[lectura])
 if(vista.estado!=='listo')return <section className={s.panel} aria-label="Ranking del Reto"><h3>Tu lugar en el ranking</h3><p className={s.help} role={vista.estado==='error'?'alert':'status'}>{vista.estado==='error'?'No pudimos comprobar el ranking. Se volverá a actualizar automáticamente.':'El ranking todavía no está disponible.'}</p></section>
 return <section className={s.panel} aria-label="Ranking del Reto"><h3>Tu lugar en el ranking</h3><p className={s.help} aria-live="polite">{vista.miPosicion?`Estás en el puesto ${vista.miPosicion}. ¡Seguí por tu próxima meta!`:'Tus ventas aprobadas te van a dar tu lugar acá.'}</p>{vista.filas.length?<ol className={s.list} style={{marginTop:18,padding:0,listStyle:'none'}}>{vista.filas.map((row,i)=><li key={row.nombre+':'+i} className={row.esMiCuenta?s.preview:s.source}><div className={s.sourceHead}><span style={{overflowWrap:'anywhere',minWidth:0}}><strong>{row.posicion}.</strong> {row.nombre}{row.esMiCuenta?' · Vos':''}</span><strong>{row.puntos.toLocaleString('es-AR',{maximumFractionDigits:2})} pts</strong></div></li>)}</ol>:<p className={s.empty}>Todavía no hay ventas en el ranking.</p>}</section>
}
