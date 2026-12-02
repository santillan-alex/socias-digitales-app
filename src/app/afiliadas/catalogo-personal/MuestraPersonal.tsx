'use client'
import {useRef,useState} from 'react'
import type {ConsentimientoMuestra} from '@/lib/catalogo-personal'
export default function MuestraPersonal({inicial,elegible,habilitada,enlacesHabilitados=false}:{inicial:ConsentimientoMuestra;elegible:boolean;habilitada:boolean;enlacesHabilitados?:boolean}){
 const [estado,setEstado]=useState(inicial),[consent,setConsent]=useState(inicial.publica),[pendiente,setPendiente]=useState(false),[error,setError]=useState(false)
 const lock=useRef(false)
 const url='https://app.sociasdigitales.com/catalogo/'+estado.alias
 async function guardar(){
  if(lock.current||error||consent===estado.publica||consent&&!elegible)return
  lock.current=true;setPendiente(true)
  try{
   const r=await fetch('/api/catalogo-personal/muestra',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',signal:AbortSignal.timeout(12000),body:JSON.stringify({publica:consent,revision:estado.revision,consentVersion:3})})
   const p=await r.json(),m=p.muestra
   if(!r.ok||m?.alias!==estado.alias||m?.publica!==consent||m?.revision!==estado.revision+1)throw Error()
   setEstado(m);if(enlacesHabilitados)window.location.reload()
  }catch{setError(true)}finally{lock.current=false;setPendiente(false)}
 }
 return <section className="mt-5 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-7">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-impact text-xl font-semibold tracking-tight">Mi catálogo para compartir</h2></div>
  <p className="mt-3 text-sm leading-6 text-[#655B56]">{enlacesHabilitados?'Una muestra pública de los productos de Flor con tu alias. La autorización de muestra no publica enlaces de venta; se autorizan y revisan por separado.':'Una muestra pública de los productos de Flor con tu alias. Sin ventas en línea, envíos cotizados ni comisiones atribuidas. No es necesario vincular Whop para mostrarla.'}</p>
  <p role="status" className="mt-4 rounded-xl bg-[#F4EFEA] px-4 py-3 text-sm font-medium text-[#294A38]">{estado.publica&&habilitada&&elegible?'Autorización guardada · comprobá tu enlace':estado.publica?'Autorización guardada · muestra no disponible':'Muestra privada'}</p>
  <label className="mt-4 flex min-h-11 items-start gap-3 rounded-xl border border-[#E7DDD5] p-3 text-sm leading-6 text-[#211C19] focus-within:border-[#294A38]"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={pendiente||error||!elegible&&!consent} className="mt-1 h-5 w-5 shrink-0 accent-[#294A38]"/><span>Autorizo publicar mi alias y las fichas públicas de Flor como catálogo informativo, sin atribución comercial. Puedo retirar esta autorización.</span></label>
  <button type="button" onClick={guardar} disabled={pendiente||error||consent===estado.publica||consent&&!elegible} className="mt-4 min-h-11 w-full rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] sm:w-auto">{pendiente?'Guardando…':'Guardar autorización de muestra'}</button>
  {estado.publica&&habilitada&&elegible&&!error&&<div className="mt-5 min-w-0 border-t border-[#E7DDD5] pt-4"><a href={url} rel="noreferrer" target="_blank" className="inline-flex min-h-11 items-center break-words rounded-full border border-[#294A38] px-5 py-3 text-sm font-semibold text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]">Comprobar catálogo público</a><p className="mt-2 break-all text-xs leading-5 text-[#655B56]">{url}</p></div>}
  {error&&<p role="alert" className="mt-4 rounded-xl bg-[#F4CAD8] p-3 text-sm text-[#211C19]">No se confirmó el cambio. <button type="button" onClick={()=>window.location.reload()} className="inline-flex min-h-11 items-center font-medium underline">Recargar y comprobar</button> antes de reintentar.</p>}
 </section>
}
