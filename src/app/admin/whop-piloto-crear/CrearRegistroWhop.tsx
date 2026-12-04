'use client'
import {useRef,useState} from 'react'
import {esEstadoCrearWhopPiloto,type EstadoCrearWhopPiloto} from '@/lib/whop-explicit-affiliate-pilot'
const copy:Record<EstadoCrearWhopPiloto,string>={
 third_ready:'Los dos intentos previos fueron rechazados por permisos. Solo luego de verificar que el permiso quedó guardado en Whop, realizá este nuevo intento explícito. Se conservan ambos registros.',
 retry_ready:'Whop rechazó el primer intento por permisos. Está preparado un segundo intento autorizado; el registro anterior se conserva.',
 ready:'La acción está preparada. Se comprobarán de nuevo los permisos antes de contactar a Whop.',
 claimed:'El intento quedó registrado. Su resultado no está confirmado. No se repetirá.',
 created:'Whop confirmó el registro oficial. La alumna puede comprobar la vinculación desde su cuenta.',
 already_active:'Whop ya confirma el registro activo. No se creó otro.',
 blocked:'No se cumplen las comprobaciones necesarias. No se hizo ningún cambio comercial.',
 identity_unconfirmed:'Whop no confirmó la identidad prevista. No se hizo ningún cambio comercial.',
 read_unavailable:'No se pudo comprobar el estado comercial previo. No se enviará de nuevo esta solicitud.',
 write_denied:'Whop rechazó el intento de registro. No se repetirá.',
 write_unconfirmed:'No se pudo confirmar el resultado en Whop. El intento queda cerrado para evitar duplicados.',
 attempt_exists:'Ya hay un intento registrado. Actualizá para consultar su estado; no se enviará otro.',
 disabled:'La prueba ya no está habilitada.',denied:'Tu sesión no permite realizar esta acción.',
 unavailable:'No se pudo comprobar el estado. Actualizá para consultarlo; no reintentes a ciegas.',
 invalid_request:'La solicitud no es válida.'
}
export default function CrearRegistroWhop({initial}:{initial:EstadoCrearWhopPiloto}){
 const [estado,setEstado]=useState(initial),[busy,setBusy]=useState(false)
 const locked=useRef(false)
 async function crear(){
  if(locked.current||(estado!=='ready'&&estado!=='retry_ready'&&estado!=='third_ready'))return
  locked.current=true;setBusy(true)
  try{
   const response=await fetch('/api/admin/whop-piloto-crear',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(estado==='third_ready'?{confirm:true,attempt:3}:estado==='retry_ready'?{confirm:true,attempt:2}:{confirm:true}),cache:'no-store',signal:AbortSignal.timeout(60000)})
   const body:unknown=await response.json()
   const status=body&&typeof body==='object'&&'status' in body?body.status:null
   setEstado(esEstadoCrearWhopPiloto(status)&&status!=='ready'&&status!=='retry_ready'&&status!=='third_ready'?status:'unavailable')
  }catch{setEstado('unavailable')}finally{setBusy(false)}
 }
 return <section className="mt-6 min-w-0 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-6">
  <p role="status" aria-live="polite" className="break-words text-sm leading-6 text-[#655B56]">{busy?'Comprobando el registro con Whop…':copy[estado]}</p>
  {(estado==='ready'||estado==='retry_ready'||estado==='third_ready')&&<button type="button" onClick={crear} disabled={busy} className="mt-5 min-h-11 w-full break-words rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60 sm:w-auto">{estado==='third_ready'?'Crear registro oficial con permiso confirmado':estado==='retry_ready'?'Crear registro oficial con permiso temporal':'Crear registro oficial de afiliación'}</button>}
  {estado!=='ready'&&estado!=='retry_ready'&&estado!=='third_ready'&&<button type="button" onClick={()=>window.location.reload()} className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#E7DDD5] px-5 py-3 text-sm font-semibold text-[#294A38] sm:w-auto">Actualizar estado</button>}
 </section>
}
