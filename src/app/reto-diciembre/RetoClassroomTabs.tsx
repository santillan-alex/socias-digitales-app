'use client'
import {createContext,useContext,useRef,useState,type KeyboardEvent,type ReactNode} from 'react'
import styles from './RetoClassroom.module.css'

export type PasoReto=0|1|2|3|4
type RutaReto={numero:string;titulo:string;detalle:string;completado:boolean}
type CambiarPaso=(paso:PasoReto)=>void
const NavegacionReto=createContext<CambiarPaso|null>(null)
const pasos=[0,1,2,3,4] as const

function Flecha({check=false}:{check?:boolean}){
 return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={check?undefined:styles.journeyArrow}>{check?<path d="m5 12 4 4L19 6"/>:<path d="M5 12h14m-6-6 6 6-6 6"/>}</svg>
}
/** A call-to-action inside a panel swaps sections in place, rather than
 * navigating the learner away or scrolling to another mounted module. */
export function RetoTabButton({paso,className,children}:{paso:PasoReto;className?:string;children:ReactNode}){
 const cambiar=useContext(NavegacionReto)
 return <button type="button" className={className} onClick={()=>cambiar?.(paso)}>{children}</button>
}
/** Selection is navigation, not a record of progress or authorization.
 * Server-rendered panel nodes have already been gated before arriving here. */
export default function RetoClassroomTabs({ruta,paneles}:{ruta:readonly [RutaReto,RutaReto,RutaReto,RutaReto,RutaReto];paneles:readonly [ReactNode,ReactNode,ReactNode,ReactNode,ReactNode]}){
 const [actual,setActual]=useState<PasoReto>(0)
 const refs=useRef<Array<HTMLButtonElement|null>>([])
 function seleccionar(paso:PasoReto,focus=false){
  setActual(paso)
  const elegido=refs.current[paso]
  if(focus)elegido?.focus({preventScroll:true})
  elegido?.scrollIntoView?.({block:'nearest',inline:'start'})
 }
 function teclado(event:KeyboardEvent<HTMLButtonElement>){
  let siguiente:PasoReto
  if(event.key==='Home')siguiente=0
  else if(event.key==='End')siguiente=pasos[pasos.length-1]
  else if(event.key==='ArrowRight'||event.key==='ArrowDown')siguiente=pasos[(actual+1)%pasos.length]
  else if(event.key==='ArrowLeft'||event.key==='ArrowUp')siguiente=pasos[(actual+pasos.length-1)%pasos.length]
  else return
  event.preventDefault();seleccionar(siguiente,true)
 }
 return <NavegacionReto.Provider value={paso=>seleccionar(paso,true)}>
  <nav aria-label="Tu recorrido del Reto" className={styles.journey}>
   <div className={styles.journeyHeading}><div><p className={styles.eyebrow}>Tu ruta de diciembre</p><h2>Un paso a la vez.</h2></div><span>Estás en el paso {actual+1} de {ruta.length}</span></div>
   <ol className={styles.journeySteps} role="tablist" aria-label="Secciones del Reto">
    {ruta.map((paso,index)=><li key={paso.numero} role="presentation"><button type="button" id={'reto-tab-'+paso.numero} role="tab" aria-controls={'reto-panel-'+paso.numero} aria-selected={actual===index} tabIndex={actual===index?0:-1} ref={el=>{refs.current[index]=el}} onClick={()=>seleccionar(pasos[index])} onKeyDown={teclado} className={`${styles.journeyStep} ${actual===index?styles.journeyCurrent:''} ${paso.completado?styles.journeyDone:''}`}><span className={styles.journeyNumber}>{paso.completado?<Flecha check/>:paso.numero}</span><span><strong>{paso.titulo}</strong><small>{paso.detalle}</small></span>{actual===index&&<Flecha/>}</button></li>)}
   </ol>
   <div className={styles.journeySwipe} aria-hidden="true"><span>Deslizá para ver los cinco pasos</span><span>↔</span></div>
  </nav>
  {ruta.map((paso,index)=><div key={paso.numero} id={'reto-panel-'+paso.numero} role="tabpanel" aria-labelledby={'reto-tab-'+paso.numero} hidden={index!==actual} tabIndex={index===actual?0:-1} className={styles.journeyPanel}>{index===actual?paneles[index]:null}</div>)}
 </NavegacionReto.Provider>
}
