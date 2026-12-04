'use client'
import {useState} from 'react'
import styles from '@/app/reto-diciembre/RetoClassroom.module.css'
/** The animated fill has the same exact verified value as its accessible label. */
export default function RetoPrizeProgress({puntos,meta}:{puntos:number;meta:number}){
 const [replay,setReplay]=useState(0),valor=Math.min(Math.max(puntos,0),meta),porcentaje=meta>0?valor/meta*100:0,repetir=()=>setReplay(n=>n+1)
 const label=`Avance hacia ${meta} puntos: ${new Intl.NumberFormat('es-AR',{maximumFractionDigits:2}).format(valor)} de ${meta}`
 return <button type="button" className={styles.prizeProgressButton} aria-label={label} onPointerEnter={e=>{if(e.pointerType==='mouse')repetir()}} onFocus={repetir} onClick={repetir}><progress className={styles.prizeProgressNative} aria-hidden="true" max={meta} value={valor}/><span aria-hidden="true" className={styles.prizeProgressTrack}><span key={replay} className={styles.prizeProgressFill} style={{width:`${porcentaje}%`}}/></span></button>
}
