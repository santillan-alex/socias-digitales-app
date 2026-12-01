'use client'
import {useState,useRef,useCallback,useEffect} from 'react'
import Link from 'next/link'
import Image from 'next/image'
import type {EstadoEntradaReto} from '@/lib/reto-diciembre-server'
import {DESTINO_INGRESO_RETO_DICIEMBRE,RUTA_RETO_DICIEMBRE,RUTA_REGISTRO_RETO_DICIEMBRE} from '@/lib/farmasi-registration'
const copy:Record<EstadoEntradaReto,string>={
 sin_solicitud:'Tu encuesta está completa. Completá tu inscripción al Reto Diciembre desde el registro; tus otros accesos no cambian.',
 pendiente:'Tu solicitud está pendiente. Cuando Flor la acepte, podrás entrar a las clases exclusivas.',
 aprobada:'Tu acceso está habilitado.', revocada:'Tu acceso al Reto no está habilitado. Consultá con el equipo.',
 sin_sesion:'Ingresá para comprobar el acceso.', sin_confirmar:'Confirmá tu correo para completar la inscripción.',
 encuesta:'Completá la encuesta habitual para finalizar la inscripción.', inactiva:'Necesitás una cuenta activa.',
 admin:'Revisá las solicitudes de esta edición desde el panel de Flor.',
 error:'No pudimos comprobar el estado de tu inscripción. Volvé a intentarlo.',
 deshabilitado:'Las inscripciones a esta edición todavía no están disponibles.',
}
const boton='inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#294A38] px-5 py-3 font-semibold text-white disabled:opacity-60'
export default function SolicitarReto({inicial,autoSolicitar=false}:{inicial:EstadoEntradaReto;autoSolicitar?:boolean}){
 const [estado,setEstado]=useState(inicial),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const lock=useRef(false), intentado=useRef(false)
 const solicitar=useCallback(async ()=>{
  if(lock.current)return;lock.current=true;setBusy(true);setError('')
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000)
  try{const res=await fetch('/api/reto-diciembre/solicitud',{method:'POST',credentials:'same-origin',signal:controller.signal});const data=await res.json()
   if(!res.ok||!['pendiente','aprobada','revocada'].includes(data.estado))throw new Error(data.error||'No pudimos comprobar la inscripción.')
   if(data.estado==='aprobada'||data.estado==='pendiente'){window.location.replace(RUTA_RETO_DICIEMBRE);return}
   setEstado(data.estado)
  }catch(e){setError(e instanceof Error&&e.name!=='AbortError'?e.message:'No pudimos confirmar tu inscripción. Volvé a comprobar el estado.')}finally{clearTimeout(timer);lock.current=false;setBusy(false)}
 },[])
 // Only the explicit authenticated registration entry opts into this action.
 // A classroom visit passes no autoSolicitar, so it cannot silently enroll someone.
 useEffect(()=>{
  if(autoSolicitar&&inicial==='sin_solicitud'&&!intentado.current){intentado.current=true;void solicitar()}
 },[autoSolicitar,inicial,solicitar])
 return <main className="grid min-h-dvh place-items-center bg-[#FAF7F3] px-5 py-10 text-[#171413]">
 <section className="w-full max-w-md rounded-3xl border border-[#F4CAD8] bg-white p-5 sm:p-8">
 <Image src="/academy-stacked-color.png" alt="Socias Digitales Academy" width={280} height={180} className="mx-auto mb-7 h-auto w-40"/>
 <p className="text-xs font-semibold uppercase tracking-wider text-[#294A38]">Desafío Socias</p>
 <h1 className="mt-2 font-serif text-4xl">Reto Diciembre.</h1>
 <p role="status" className="mt-4 text-sm leading-6 text-[#655B56]">{estado==='sin_solicitud'&&autoSolicitar ? busy||!error ? 'Confirmando tu inscripción al Reto Diciembre…' : 'No pudimos confirmar tu inscripción. Podés volver a comprobar el estado.' : copy[estado]}</p>
 {error&&<p role="alert" className="mt-4 text-sm text-[#7C1D2A]">{error}</p>}
 <div className="mt-6 space-y-2">
 {estado==='sin_solicitud'&&autoSolicitar&&error&&<button className={boton} onClick={solicitar} disabled={busy}>Volver a comprobar mi inscripción</button>}
 {estado==='sin_solicitud'&&!autoSolicitar&&<Link className={boton} href={RUTA_REGISTRO_RETO_DICIEMBRE}>Inscribirme al Reto Diciembre</Link>}
 {['pendiente','error'].includes(estado)&&<Link className={boton} href={RUTA_REGISTRO_RETO_DICIEMBRE} onClick={e=>{e.preventDefault();window.location.reload()}}>Comprobar mi acceso</Link>}
 {estado==='aprobada'&&<Link className={boton} href={RUTA_RETO_DICIEMBRE}>Entrar al Reto</Link>}
 {estado==='admin'&&<Link className={boton} href="/admin/reto-diciembre">Panel del Reto</Link>}
 {['sin_confirmar','sin_sesion'].includes(estado)&&<Link className={boton} href={DESTINO_INGRESO_RETO_DICIEMBRE}>Ingresar</Link>}
 {estado!=='deshabilitado'&&<Link className="inline-flex min-h-11 w-full items-center justify-center text-sm text-[#294A38] underline" href="/perfil">Mi perfil</Link>}
 </div></section></main>
}
