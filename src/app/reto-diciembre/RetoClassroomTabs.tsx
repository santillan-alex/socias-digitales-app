'use client'
import {createContext,useContext,useEffect,useRef,useState,type KeyboardEvent,type ReactNode} from 'react'
import styles from './RetoClassroom.module.css'

export type PasoReto=0|1|2|3|4
type RutaReto={numero:string;titulo:string;detalle:string;completado:boolean}
type CambiarPaso=(paso:PasoReto)=>void
const NavegacionReto=createContext<CambiarPaso|null>(null)
const pasos=[0,1,2,3,4] as const
const nombresPaso=['bienvenida','afiliacion','whatsapp','clases','negocio'] as const
const anclasPaso=new Map<string,PasoReto>([
 ['bienvenida-reto',0],['bienvenida-titulo',0],['afiliacion-reto',1],['afiliacion-paso',1],
 ['grupo-whatsapp-reto',2],['grupo-whatsapp-titulo',2],['clases-reto',3],['clases-titulo',3],
 ['mi-negocio-reto',4],['negocio-titulo',4],['reto-agenda-personal',4],['reto-agenda-titulo',4],['reto-tareas-personales',4],
 ['ranking-reto',4],['para-redes-reto',4],['mis-pedidos',4],['mis-pedidos-titulo',4],['comunidad-reto',4],['comunidad-titulo',4],['socias-siguiente',4],
 ...pasos.flatMap(p=>[['reto-panel-0'+(p+1),p] as const,['reto-tab-0'+(p+1),p] as const]),
])
export function pasoDesdeParametro(valor:unknown):PasoReto|null{
 if(typeof valor!=='string')return null
 const n=nombresPaso.findIndex(x=>x===valor);return n===-1?null:pasos[n]
}
function anclaReconocida(hash:string):{id:string;paso:PasoReto}|null{
 try{const id=decodeURIComponent(hash.slice(1)),paso=anclasPaso.get(id);return paso===undefined?null:{id,paso}}catch{return null}
}
function pasoDeConsulta(url:URL){const valores=url.searchParams.getAll('paso');return valores.length===1?pasoDesdeParametro(valores[0]):null}
export function leerNavegacionReto(url:URL){
 const ancla=anclaReconocida(url.hash),consulta=pasoDeConsulta(url)
 // Known anchors from previous links continue to navigate to their own panel.
 return {paso:ancla?.paso??consulta??0,ancla:ancla?.id??null,consulta}
}
export function urlNavegacionReto(url:URL,paso:PasoReto){
 const next=new URL(url.href),ancla=anclaReconocida(next.hash)
 if(ancla&&ancla.paso!==paso)next.hash=''
 next.searchParams.set('paso',nombresPaso[paso])
 return next.pathname+next.search+next.hash
}
const rutaActual=(url:URL)=>url.pathname==='/reto-diciembre'||url.pathname==='/reto-diciembre/'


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
export default function RetoClassroomTabs({ruta,paneles,pasoInicial}:{ruta:readonly [RutaReto,RutaReto,RutaReto,RutaReto,RutaReto];paneles:readonly [ReactNode,ReactNode,ReactNode,ReactNode,ReactNode];pasoInicial?:string}){
 // Initial SSR selection comes from the current URL. It grants no access.
 const [actual,setActual]=useState<PasoReto>(pasoDesdeParametro(pasoInicial)??0)
 const refs=useRef<Array<HTMLButtonElement|null>>([]),lista=useRef<HTMLOListElement|null>(null),anclaPendiente=useRef<string|null>(null)
 useEffect(()=>{
  const sincronizar=()=>{
   const url=new URL(window.location.href);if(!rutaActual(url))return
   const r=leerNavegacionReto(url)
   anclaPendiente.current=r.ancla;setActual(r.paso)
   // An old hash-only link opens the correct panel on future reloads without
   // manufacturing a second history entry.
   if(r.ancla&&r.consulta!==r.paso){try{window.history.replaceState(null,'',urlNavegacionReto(url,r.paso))}catch{/* Keep panel navigation functional. */}}
  }
  sincronizar();window.addEventListener('popstate',sincronizar);window.addEventListener('hashchange',sincronizar)
  return()=>{window.removeEventListener('popstate',sincronizar);window.removeEventListener('hashchange',sincronizar)}
 },[pasoInicial])
 useEffect(()=>{
  // In the mobile carousel only, reveal the selected card without changing
  // the reader's vertical scroll during reload or browser-history restore.
  const elegido=refs.current[actual],track=lista.current
  if(elegido&&track&&track.scrollWidth>track.clientWidth){const item=elegido.getBoundingClientRect(),area=track.getBoundingClientRect();if(item.left<area.left||item.right>area.right)track.scrollLeft+=item.left-area.left}
  const ancla=anclaPendiente.current
  if(ancla&&anclasPaso.get(ancla)===actual){anclaPendiente.current=null;document.getElementById(ancla)?.scrollIntoView?.({block:'start'})}
 },[actual])
 function seleccionar(paso:PasoReto,focus=false){
  anclaPendiente.current=null;setActual(paso)
  if(typeof window!=='undefined'){
   const url=new URL(window.location.href)
   if(rutaActual(url)&&leerNavegacionReto(url).paso!==paso){try{window.history.pushState(null,'',urlNavegacionReto(url,paso))}catch{/* Same-page navigation still works. */}}
  }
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
   <ol ref={lista} className={styles.journeySteps} role="tablist" aria-label="Secciones del Reto">
    {ruta.map((paso,index)=><li key={paso.numero} role="presentation"><button type="button" id={'reto-tab-'+paso.numero} role="tab" aria-controls={'reto-panel-'+paso.numero} aria-selected={actual===index} tabIndex={actual===index?0:-1} ref={el=>{refs.current[index]=el}} onClick={()=>seleccionar(pasos[index])} onKeyDown={teclado} className={`${styles.journeyStep} ${actual===index?styles.journeyCurrent:''} ${paso.completado?styles.journeyDone:''}`}><span className={styles.journeyNumber}>{paso.completado?<Flecha check/>:paso.numero}</span><span><strong>{paso.titulo}</strong><small>{paso.detalle}</small></span>{actual===index&&<Flecha/>}</button></li>)}
   </ol>
   <div className={styles.journeySwipe} aria-hidden="true"><span>Deslizá para ver los cinco pasos</span><span>↔</span></div>
  </nav>
  {ruta.map((paso,index)=><div key={paso.numero} id={'reto-panel-'+paso.numero} role="tabpanel" aria-labelledby={'reto-tab-'+paso.numero} hidden={index!==actual} tabIndex={index===actual?0:-1} className={styles.journeyPanel}>{index===actual?paneles[index]:null}</div>)}
 </NavegacionReto.Provider>
}
