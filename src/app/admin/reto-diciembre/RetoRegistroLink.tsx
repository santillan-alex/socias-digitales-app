'use client'
import {useState} from 'react'

const url='https://app.sociasdigitales.com/registro/reto-diciembre'
export default function RetoRegistroLink({mostrarGestion=false}:{mostrarGestion?:boolean}) {
 const [mensaje,setMensaje]=useState('')
 async function copiar(){
  setMensaje('')
  try{await navigator.clipboard.writeText(url);setMensaje('Enlace copiado. Ya podés compartirlo.')}
  catch{setMensaje('No se pudo copiar automáticamente. Seleccioná el enlace y copialo.')}
 }
 return <section aria-label="Invitación al Reto Diciembre" className="mt-4 min-w-0 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-4 sm:p-5">
  <h2 className="font-serif text-xl text-[#211C19]">Socias Reto Diciembre</h2>
  <p className="mt-2 text-sm leading-6 text-[#655B56]">Compartí este enlace para que se registren o ingresen con su cuenta. Deben confirmar el correo y completar los pasos de inscripción. El Reto es gratuito y no requiere aprobación de ingreso; la afiliación a Whop se gestiona por separado.</p>
  <label className="mt-3 block min-w-0 text-sm font-medium">Enlace de inscripción<input readOnly value={url} onFocus={e=>e.currentTarget.select()} className="mt-2 min-h-11 w-full min-w-0 rounded-xl border border-[#E7DDD5] bg-white px-3 py-3 text-base text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]"/></label>
  <div className="mt-3 flex flex-wrap gap-2">
   <button type="button" onClick={()=>void copiar()} className="inline-flex min-h-11 items-center rounded-full bg-[#294A38] px-4 py-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">Copiar enlace</button>
   <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full border border-[#E7DDD5] px-4 py-2 text-sm font-medium text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">Abrir enlace</a>
   {mostrarGestion&&<a href="/admin/reto-diciembre" className="inline-flex min-h-11 items-center rounded-full border border-[#E7DDD5] px-4 py-2 text-sm font-medium text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">Gestionar inscripciones</a>}
  </div>
  <p className="mt-3 text-xs leading-5 text-[#655B56]">Para probar la inscripción como alumna, abrí el enlace en una ventana privada sin tu sesión de administradora.</p>
  {mensaje&&<p role="status" className="mt-3 text-sm leading-5 text-[#294A38]">{mensaje}</p>}
 </section>
}
