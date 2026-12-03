'use client'
import {useRef,useState} from 'react'
import {useRouter} from 'next/navigation'
import type {ConsentimientoMuestra} from '@/lib/catalogo-personal'
export default function MuestraPersonal({inicial,elegible,habilitada,enlacesHabilitados=false,automatic=false,catalogoHabilitado=true}:{inicial:ConsentimientoMuestra|null;elegible:boolean;habilitada:boolean;enlacesHabilitados?:boolean;automatic?:boolean;catalogoHabilitado?:boolean}){
 const router=useRouter()
 const [estado,setEstado]=useState(inicial),[consent,setConsent]=useState(inicial?.publica??false),[pendiente,setPendiente]=useState(false),[error,setError]=useState(false)
 const lock=useRef(false)
 const publica=estado?.publica??false
 const url='https://app.sociasdigitales.com/catalogo/'+(estado?.alias??'')
 async function guardar(){
  if(lock.current||error||consent===publica||consent&&!elegible||!estado&&!automatic)return
  lock.current=true;setPendiente(true)
  try{
   const r=await fetch(estado?'/api/catalogo-personal/muestra':'/api/catalogo-personal/automatico',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',signal:AbortSignal.timeout(12000),body:JSON.stringify(estado?{publica:consent,revision:estado.revision,consentVersion:3}:{publica:true,consentVersion:3})})
   const p=await r.json(),m=p.muestra
   if(!r.ok||m?.publica!==consent||(estado?m?.alias!==estado.alias||m?.revision!==estado.revision+1:typeof m?.alias!=='string'||m.alias.length<3||m.alias.length>32||!/^[a-z]+(?:-[a-z]+)*$/.test(m.alias)||!Number.isSafeInteger(m.revision)||m.revision<1))throw Error()
   setEstado(m);router.refresh()
  }catch{setError(true)}finally{lock.current=false;setPendiente(false)}
 }
 if(!automatic&&!estado)return null
 return <section className="mt-5 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-7">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-impact text-xl font-semibold tracking-tight">{automatic?(publica?'Visibilidad de mi catálogo':'1. Autorizá tu catálogo'):'Mi catálogo para compartir'}</h2></div>
  <p className="mt-3 text-sm leading-6 text-[#655B56]">{automatic?(publica?'Te asignamos un enlace único y permanente. Se aplicará tu código de venta solo cuando Whop confirme tu afiliación.':'Autorizá tu catálogo para continuar. Después conectás Whop y solicitás tu afiliación. Te asignamos un enlace único y permanente con tu código de venta solo cuando Whop confirme tu afiliación.'):enlacesHabilitados?'Tu catálogo muestra los productos de Flor con tu alias. Para vender con tu código, conectá Whop y esperá la aprobación de Flor.':'Tu catálogo muestra los productos de Flor con tu alias. Podés compartir esta vista informativa sin vincular Whop.'}</p>
  {(!automatic||publica)&&<p role="status" className="mt-4 rounded-xl bg-[#F4EFEA] px-4 py-3 text-sm font-medium text-[#294A38]">{publica&&habilitada&&elegible?(catalogoHabilitado?'Autorización guardada':'Autorización guardada · vinculá tu cuenta para activar el catálogo'):publica?'Autorización guardada · muestra no disponible':'Muestra privada'}</p>}
  <label className="mt-4 flex min-h-11 items-start gap-3 rounded-xl border border-[#E7DDD5] p-3 text-sm leading-6 text-[#211C19] focus-within:border-[#294A38]"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={pendiente||error||!elegible&&!consent} className="mt-1 h-5 w-5 shrink-0 accent-[#294A38]"/><span className="min-w-0 flex-1 break-words">{automatic?'Autorizo publicar mi enlace y las fichas públicas de Flor como catálogo informativo, sin atribución comercial. Puedo retirar esta autorización.':'Autorizo publicar mi alias y las fichas públicas de Flor como catálogo informativo, sin atribución comercial. Puedo retirar esta autorización.'}</span></label>
  {(!automatic||!error)&&<button type="button" onClick={guardar} disabled={pendiente||error||consent===publica||consent&&!elegible} className="mt-4 min-h-11 w-full min-w-0 max-w-full whitespace-normal break-words rounded-full bg-[#294A38] px-5 py-3 text-center text-sm font-semibold leading-snug text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] sm:w-auto">{pendiente?'Guardando…':automatic?(publica?'Guardar cambio de visibilidad':'Autorizar y continuar'):'Guardar autorización de muestra'}</button>}
  {!automatic&&publica&&habilitada&&elegible&&catalogoHabilitado&&!error&&<div className="mt-5 min-w-0 border-t border-[#E7DDD5] pt-4"><a href={url} rel="noopener noreferrer" target="_blank" className="inline-flex min-h-11 w-full min-w-0 max-w-full items-center justify-center whitespace-normal break-words rounded-full text-center leading-snug sm:w-auto border border-[#294A38] px-5 py-3 text-sm font-semibold text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">Comprobar catálogo público</a><p className="mt-2 break-all text-xs leading-5 text-[#655B56]">{url}</p></div>}
  {error&&<p role="alert" className="mt-4 rounded-xl bg-[#F4CAD8] p-3 text-sm text-[#211C19]">No se confirmó el cambio. <button type="button" onClick={()=>window.location.reload()} className="inline-flex min-h-11 items-center font-medium underline">Recargar y comprobar</button> antes de reintentar.</p>}
 </section>
}
