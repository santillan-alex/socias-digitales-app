'use client'
import {useEffect,useRef,useState,type SyntheticEvent} from 'react'
import {useRouter} from 'next/navigation'
import styles from './RetoClassroom.module.css'

const ESPERA_REAL_MS=8000,MARGEN_VENCIMIENTO_MS=30000,DIFERENCIA_AVANCE=.08
const POSTER_BIENVENIDA='/reto-diciembre/bienvenida-video.webp'
// The existing published Envíos class only; never infer a poster from a mutable title.
const CLASE_ENVIOS='b849196f-1841-41b4-9adf-fb224f1fbbb1'
const POSTER_ENVIOS='/reto-diciembre/envios-poster.webp'
export default function RetoVideo({id,registro=false,completada=false,bienvenida=false}:{id:string;registro?:boolean;completada?:boolean;bienvenida?:boolean}){
 const router=useRouter()
 const esEnvios=!bienvenida&&id===CLASE_ENVIOS
 const poster=bienvenida?POSTER_BIENVENIDA:esEnvios?POSTER_ENVIOS:undefined
 const [url,setUrl]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const lock=useRef(false),reintentoAutomatico=useRef(false)
 const [version,setVersion]=useState(0),[autoplay,setAutoplay]=useState(false)
 const posicion=useRef(0),reproduciendo=useRef(false)
 const videoActual=useRef<HTMLVideoElement|null>(null),venceEn=useRef(0)
 const espera=useRef<{timer:ReturnType<typeof setTimeout>;video:HTMLVideoElement;posicion:number}|null>(null)
 const cargaAbort=useRef<AbortController|null>(null),montado=useRef(true)
 function cancelarEspera(){if(espera.current){clearTimeout(espera.current.timer);espera.current=null}}
 useEffect(()=>{
  montado.current=true
  const visibilidad=()=>{if(document.hidden)cancelarEspera()}
  if(typeof document!=='undefined')document.addEventListener('visibilitychange',visibilidad)
  return ()=>{montado.current=false;cancelarEspera();cargaAbort.current?.abort();if(typeof document!=='undefined')document.removeEventListener('visibilitychange',visibilidad)}
 },[id])
 const reanudar=useRef<{tiempo:number;reproducir:boolean}|null>(null)
 const [guardando,setGuardando]=useState(false),[guardada,setGuardada]=useState(completada),[errorAvance,setErrorAvance]=useState('')
 const progresoLock=useRef(false),terminada=useRef(false)
 async function guardarAvance(){
  if(!registro||guardada||completada||!terminada.current||progresoLock.current)return
  progresoLock.current=true;setGuardando(true);setErrorAvance('')
  try{
   const response=await fetch('/api/reto-diciembre/progreso',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({claseId:id}),cache:'no-store',signal:AbortSignal.timeout(60000)}),data=await response.json()
   if(!response.ok||data.claseId!==id||data.completada!==true)throw Error()
   setGuardada(true);router.refresh()
  }catch{setErrorAvance('Terminaste la clase, pero no pudimos guardar tu avance. Podés reintentar.')}finally{progresoLock.current=false;setGuardando(false)}
 }
 async function cargar(automatico=false){
  if(lock.current||!montado.current)return;lock.current=true;cancelarEspera()
  if(!automatico)reintentoAutomatico.current=false;setBusy(true);setError('');setUrl('')
  const controller=new AbortController();cargaAbort.current=controller
  try{const response=await fetch('/api/reto-diciembre/'+encodeURIComponent(id)+'/video',{cache:'no-store',credentials:'same-origin',signal:controller.signal});const data=await response.json()
   if(!response.ok||typeof data.url!=='string')throw new Error(data.error||'El video no está disponible.')
   if(!montado.current||controller.signal.aborted)return
   // The existing API signs for only five minutes. Never extend a permission
   // locally, and never reload a healthy playback merely as time elapses.
   venceEn.current=data.expiresIn===300?Date.now()+300000:0
   setAutoplay(bienvenida&&reanudar.current===null);setVersion(v=>v+1);setUrl(data.url)
  }catch(cause){if(montado.current&&!controller.signal.aborted)setError(cause instanceof Error?cause.message:'No pudimos cargar el video.')}
  finally{if(cargaAbort.current===controller){cargaAbort.current=null;lock.current=false;if(montado.current)setBusy(false)}}
 }
 // A private signed URL may expire during a later Range request. Recheck the
 // same authenticated endpoint once and resume from the last position; never
 // extend its permissions or mark a class complete merely because it retried.
 function recordar(event:SyntheticEvent<HTMLVideoElement>){
  const tiempo=event.currentTarget.currentTime
  if(!event.currentTarget.error&&!reanudar.current&&Number.isFinite(tiempo)&&tiempo>=0)posicion.current=tiempo
  if(espera.current&&espera.current.video===event.currentTarget&&Number.isFinite(tiempo)&&Math.abs(tiempo-espera.current.posicion)>DIFERENCIA_AVANCE)cancelarEspera()
 }
 function puedeVigilar(video:HTMLVideoElement){
  return !bienvenida&&montado.current&&!lock.current&&!reintentoAutomatico.current&&!reanudar.current&&video===videoActual.current&&
   reproduciendo.current&&!video.paused&&!video.seeking&&!video.ended&&Number.isFinite(video.currentTime)&&video.currentTime>=0&&
   (typeof document==='undefined'||!document.hidden)&&venceEn.current>0
 }
 // Safari can report waiting/stalled without raising an error. Wait for a
 // genuinely static playhead while the current signature is near expiry; a
 // normal seek, pause, healthy buffered playback or background is not an error.
 function vigilarEspera(event:SyntheticEvent<HTMLVideoElement>){
  const video=event.currentTarget
  if(!puedeVigilar(video)||espera.current)return
  const tiempo=video.currentTime
  const timer=setTimeout(()=>{
   const pendiente=espera.current
   if(!pendiente||pendiente.timer!==timer)return
   espera.current=null
   if(!puedeVigilar(video)||Math.abs(video.currentTime-tiempo)>DIFERENCIA_AVANCE||Date.now()<venceEn.current-MARGEN_VENCIMIENTO_MS)return
   reanudar.current={tiempo:video.currentTime,reproducir:true}
   reintentoAutomatico.current=true;void cargar(true)
  },ESPERA_REAL_MS)
  espera.current={timer,video,posicion:tiempo}
 }
 function recargarDesdeAca(){
  const video=videoActual.current
  if(bienvenida||!video||lock.current||!montado.current)return
  cancelarEspera()
  const tiempo=Number.isFinite(video.currentTime)&&video.currentTime>=0?video.currentTime:posicion.current
  reanudar.current={tiempo,reproducir:!video.paused&&!video.ended}
  void cargar()
 }
 function recuperar(event:SyntheticEvent<HTMLVideoElement>){
  if(lock.current||!montado.current||videoActual.current&&videoActual.current!==event.currentTarget)return
  cancelarEspera()
  const video=event.currentTarget,tiempo=video.currentTime
  if(!reanudar.current){
   const ultimo=Number.isFinite(tiempo)&&tiempo>0?tiempo:posicion.current
   reanudar.current={tiempo:ultimo,reproducir:reproduciendo.current||!video.paused}
  }
  if(!reintentoAutomatico.current){reintentoAutomatico.current=true;void cargar(true);return}
  setError('No pudimos reproducir el video. Volvé a cargarlo.');setUrl('')
 }
 function videoListo(event:SyntheticEvent<HTMLVideoElement>){
  const previo=reanudar.current
  if(!previo)return
  reanudar.current=null
  const video=event.currentTarget
  if(previo.tiempo>0){
   const destino=Number.isFinite(video.duration)?Math.min(previo.tiempo,Math.max(0,video.duration-.25)):previo.tiempo
   try{video.currentTime=destino;posicion.current=destino}catch{/* Native controls remain available. */}
  }
  if(previo.reproducir)void video.play().catch(()=>{/* Mobile autoplay policy: user can press Play. */})
 }
 return <div className={bienvenida?styles.welcomePlayer:"mt-4"}>
 {url?<video ref={videoActual} key={`${id}:${version}`} controls playsInline preload="metadata" aria-label={bienvenida?'Video de bienvenida':'Video de la clase'} src={url} poster={poster} autoPlay={autoplay||undefined} className={bienvenida?styles.welcomePlayback:"aspect-video w-full rounded-xl bg-black"} onTimeUpdate={recordar} onSeeking={event=>{cancelarEspera();recordar(event)}} onSeeked={cancelarEspera} onPlay={()=>{reproduciendo.current=true}} onPlaying={()=>{reproduciendo.current=true;cancelarEspera()}} onWaiting={vigilarEspera} onStalled={vigilarEspera} onPause={event=>{cancelarEspera();if(!event.currentTarget.error)reproduciendo.current=false;recordar(event)}} onLoadedMetadata={videoListo} onEnded={()=>{cancelarEspera();reproduciendo.current=false;terminada.current=true;void guardarAvance()}} onError={recuperar}/>:
 bienvenida?<button type="button" className={styles.welcomePlay} aria-label={busy?'Cargando video de bienvenida':'Reproducir video de bienvenida'} aria-busy={busy} disabled={busy} onClick={()=>cargar()} style={{backgroundImage:`linear-gradient(0deg,#211c1984,#211c1910 55%),url("${POSTER_BIENVENIDA}")`}}><span className={styles.welcomePlayCenter}><span className={styles.welcomePlayIcon}><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>{busy&&<span className={styles.welcomePlayLabel}>Cargando…</span>}</span><span className={styles.welcomePosterText} aria-hidden="true"><strong>BIENVENIDA</strong><small>RETO DICIEMBRE</small></span></button>:
 esEnvios?<button type="button" className={styles.classPosterButton} aria-label={busy?'Cargando clase: Envíos':'Ver clase: Envíos'} aria-busy={busy} disabled={busy} onClick={()=>cargar()} style={{backgroundImage:`url("${POSTER_ENVIOS}")`}}><span className={styles.classPosterAction}><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>{busy?'Cargando…':'Ver clase'}</span></button>:
 <button type="button" className="min-h-11 rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} onClick={()=>cargar()}>{busy?'Cargando…':'Ver clase'}</button>}
 {!bienvenida&&url&&<button type="button" disabled={busy} onClick={recargarDesdeAca} className="mt-2 min-h-11 text-left text-xs font-semibold text-[#294A38] underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] disabled:opacity-60">¿Sin sonido? Recargar desde donde estaba</button>}
 {error&&<p role="alert" className="mt-3 text-sm text-[#7C1D2A]">{error}</p>}
 {registro&&(guardada||completada)&&<p role="status" className={bienvenida?styles.welcomeNotice:"mt-3 rounded-xl border border-[#E7DDD5] bg-[#F4CAD8] px-4 py-3 text-sm font-medium text-[#294A38]"}>{bienvenida?'¡Bienvenida completada!':'¡Clase completada! Seguís avanzando.'}</p>}
 {registro&&guardando&&<p role="status" className="mt-3 text-sm text-[#294A38]">Guardando tu avance…</p>}
 {registro&&errorAvance&&<div className="mt-3 rounded-xl border border-[#E7DDD5] bg-[#FFFDFA] p-3"><p role="alert" className="text-sm text-[#7C1D2A]">{errorAvance}</p><button type="button" disabled={guardando} onClick={()=>void guardarAvance()} className="mt-2 min-h-11 text-sm font-semibold text-[#294A38] underline disabled:opacity-60">Reintentar guardar avance</button></div>}
 </div>
}
