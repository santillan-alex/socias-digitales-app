'use client'
import {AgendaProvider,useAgenda} from '@/app/inicio/AgendaProvider'
import {fechaHito,type HitoAgenda} from '@/lib/agenda'
function ListaAgenda(){
  const agenda=useAgenda(); if(!agenda)return null
  return <section aria-label="Calendario" className="mt-7 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5"><h2 className="font-serif text-2xl">Calendario</h2>{agenda.error?<p role="alert" className="mt-3 text-sm text-[#655B56]">No pudimos actualizar los encuentros. Volvé a intentar.</p>:agenda.hitos.length?<ul className="mt-3 divide-y divide-[#E7DDD5]">{agenda.hitos.map(h=>{const fecha=fechaHito(h.fecha);return <li key={h.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="break-words text-sm font-medium">{h.titulo}</p><p className="mt-1 text-xs text-[#655B56]">{fecha.dia} {fecha.fecha} · {fecha.hora} hs</p></div>{h.enlace&&<a href={h.enlace} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full border border-[#294A38] px-4 text-sm font-medium text-[#294A38]">{h.accion}</a>}</li>})}</ul>:<p className="mt-3 text-sm text-[#655B56]">Todavía no hay encuentros publicados para tu acceso.</p>}</section>
}
export default function AgendaSegmento({hitos,error}:{hitos:HitoAgenda[];error:boolean}){return <AgendaProvider inicial={hitos} errorInicial={error}><ListaAgenda/></AgendaProvider>}
