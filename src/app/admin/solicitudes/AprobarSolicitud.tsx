'use client'
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { listaParaAprobar, type FilaSolicitud } from '@/lib/admin-solicitudes'

const boton = 'inline-flex min-h-11 items-center justify-center rounded-full border border-[#294A38] px-4 py-2 text-sm font-semibold text-[#294A38] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]'
function estado(valor:boolean|null|undefined, si:string, no:string) { return valor===true?si:valor===false?no:'Sin comprobar' }

export default function AprobarSolicitud({fila}: {fila:FilaSolicitud}) {
  const router=useRouter(), lock=useRef(false)
  const [ocupado,setOcupado]=useState(false),[error,setError]=useState(false),[confirmado,setConfirmado]=useState(false)
  const lista=listaParaAprobar('reto-diciembre',fila.preparacion)
  const etiqueta='Reto Diciembre'
  const nueva=fila.preparacion?.flujoWhop===true, desconocida=fila.preparacion?.flujoWhop===null
  const requisitos=fila.preparacion?.cuentaActiva===true&&fila.preparacion.correoConfirmado===true&&fila.preparacion.encuestaCompleta===true
  async function aprobar(){
    if(!lista||lock.current||error||confirmado)return
    if(!window.confirm(`¿Aprobar la solicitud de ${etiqueta} para ${fila.nombre}? Sus otros accesos no cambian.`))return
    lock.current=true;setOcupado(true)
    try{
      const response=await fetch('/api/admin/reto-diciembre',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({action:'aprobar',id:fila.id}),signal:AbortSignal.timeout(12000)})
      const data=await response.json()
      if(!response.ok||data.estado!=='aprobada')throw Error()
      setConfirmado(true);router.refresh()
    }catch{setError(true);router.refresh()}finally{lock.current=false;setOcupado(false)}
  }
  return <div className="min-w-0 space-y-2">
    <dl className="flex flex-wrap gap-x-3 gap-y-1 text-xs leading-5 text-[#655B56]">
      <div><dt className="inline">Cuenta: </dt><dd className="inline font-medium">{estado(fila.preparacion?.cuentaActiva,'Activa','No elegible')}</dd></div>
      <div><dt className="inline">Correo: </dt><dd className="inline font-medium">{estado(fila.preparacion?.correoConfirmado,'Confirmado','Por confirmar')}</dd></div>
      <div><dt className="inline">Encuesta: </dt><dd className="inline font-medium">{estado(fila.preparacion?.encuestaCompleta,'Completa','Pendiente')}</dd></div>
    </dl>
    {nueva?<div className="flex flex-wrap items-center gap-2"><p className="text-xs text-[#655B56]">{requisitos?'La inscripción se completa al verificar Whop. Revisá la solicitud de afiliación si la alumna ya la envió.':'La alumna debe completar los pasos de ingreso antes de vincular Whop.'}</p><a href="/admin/whop-single-code" className={boton}>Solicitudes de afiliación ↗</a></div>:desconocida?<p role="status" className="text-xs text-[#655B56]">No pudimos comprobar el recorrido de ingreso. Recargá la bandeja.</p>:confirmado?<p role="status" className="text-xs text-[#294A38]">Acceso aprobado. Actualizando solicitudes…</p>:error?<p role="alert" className="text-xs text-[#7C1D2A]">No pudimos confirmar el cambio. <button type="button" className="min-h-11 underline" onClick={()=>window.location.reload()}>Recargar y comprobar</button></p>:<button type="button" className={boton} disabled={ocupado||!lista} onClick={()=>void aprobar()}>{ocupado?'Comprobando…':`Aprobar ${etiqueta}`}</button>}
    {!nueva&&!desconocida&&!lista&&!confirmado&&!error&&<p className="text-xs text-[#655B56]">Faltan requisitos por completar o comprobar.</p>}
  </div>
}
