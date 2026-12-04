'use client'
import {useEffect,useState} from 'react'
import {AgendaProvider,useAgenda} from '@/app/inicio/AgendaProvider'
import {fechaHito,hitosDeHoyConHoraPasada,type HitoAgenda} from '@/lib/agenda'
function ListaAgenda({desde}:{desde?:number}){
  const agenda=useAgenda(),[ahora,setAhora]=useState(desde)
  useEffect(()=>{if(desde===undefined)return;const timer=window.setInterval(()=>setAhora(Date.now()),60000);return()=>window.clearInterval(timer)},[desde])
  if(!agenda)return null
  const hitos=ahora===undefined?agenda.hitos:[...hitosDeHoyConHoraPasada(agenda.hitos,ahora),...agenda.hitos.filter(h=>Number.isFinite(Date.parse(h.fecha))&&Date.parse(h.fecha)>ahora)].sort((a,b)=>Date.parse(a.fecha)-Date.parse(b.fecha))
  return <section aria-label="Calendario" className="mt-7 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5"><h2 className="font-serif text-2xl">{desde===undefined?'Calendario':'Próximos encuentros'}</h2>{agenda.error?<p role="alert" className="mt-3 text-sm text-[#655B56]">No pudimos actualizar los encuentros. Volvé a intentar.</p>:hitos.length?<ul className="mt-3 divide-y divide-[#E7DDD5]">{hitos.map(h=>{const fecha=fechaHito(h.fecha);return <li key={h.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="break-words text-sm font-medium">{h.titulo}</p><p className="mt-1 text-xs text-[#655B56]">{fecha.dia} {fecha.fecha} · {fecha.hora} hs</p></div>{h.enlace&&<a href={h.enlace} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full border border-[#294A38] px-4 text-sm font-medium text-[#294A38]">{h.accion}</a>}</li>})}</ul>:<p className="mt-3 text-sm text-[#655B56]">{desde===undefined?'Todavía no hay encuentros publicados para tu acceso.':'Todavía no hay próximos encuentros publicados para tu acceso.'}</p>}</section>
}
export default function AgendaSegmento({hitos,error,desde}:{hitos:HitoAgenda[];error:boolean;desde?:number}){return <AgendaProvider inicial={hitos} errorInicial={error}><ListaAgenda desde={desde}/></AgendaProvider>}
