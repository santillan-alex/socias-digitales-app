'use client'
import Link from 'next/link'
import {useState} from 'react'
import {RETO_PREMIOS,type PremioRetoAdmin} from '@/lib/reto-prizes'
import {btn,numero,fechaPremio,usePremiosReto} from './RetoPremios'
export default function RetoPremiosAdmin(){
 const {rows,busy,error,unavailable,actualizar,accion}=usePremiosReto<PremioRetoAdmin>(true)
 const [filter,setFilter]=useState<'pendientes'|'entregados'|'revision'|'todos'>('pendientes')
 const data=rows??[],pendientes=data.filter(p=>!p.enRevision&&!p.entregado),entregados=data.filter(p=>!p.enRevision&&p.entregado),revision=data.filter(p=>p.enRevision)
 const visibles=filter==='pendientes'?pendientes:filter==='entregados'?entregados:filter==='revision'?revision:data
 return <main className="min-w-0 px-5 py-7 sm:px-8 lg:px-10">
  <Link href="/admin/reto-diciembre" className="inline-flex min-h-11 items-center text-sm font-semibold text-[#294A38]">← Reto Diciembre</Link>
  <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-[#294A38]">Ranking del reto</p>
  <h1 className="mt-2 font-serif text-4xl">Premios</h1>
  <p className="mt-2 max-w-xl text-sm leading-6 text-[#655B56]">Los objetivos se registran según la facturación verificada. Confirmá la entrega cuando la alumna reciba el premio.</p>
  <div className="mt-6 grid gap-3 sm:grid-cols-3">
   {([{label:'Por entregar',value:pendientes.length,key:'pendientes',color:'bg-[#F4CAD8]'},{label:'Entregados',value:entregados.length,key:'entregados',color:'bg-[#E3EBE0]'},{label:'En revisión',value:revision.length,key:'revision',color:'bg-[#F1E6D6]'}] as const).map(c=><button key={c.key} onClick={()=>setFilter(c.key)} aria-pressed={filter===c.key} className={c.color+' rounded-2xl p-4 text-left text-[#294A38] focus-visible:outline-2 aria-pressed:ring-2 aria-pressed:ring-[#294A38]'}><span className="block text-xs font-semibold">{c.label}</span><strong className="mt-2 block text-3xl [font-family:var(--font-poppins)]">{rows?c.value:'—'}</strong></button>)}
  </div>
  <div className="mt-6 flex flex-wrap gap-2"><button className={btn} onClick={()=>setFilter('todos')} aria-pressed={filter==='todos'}>Todos</button><button className={btn} disabled={busy} onClick={actualizar}>Actualizar</button></div>
  {unavailable&&<p role="alert" className="mt-4">Premios no disponibles por el momento.</p>}
  {error&&<p role="alert" className="mt-4 rounded-xl bg-[#F4CAD8] p-4 text-sm text-[#7C1D2A]">{error}</p>}
  {!rows&&!error&&!unavailable&&<p role="status" className="mt-5 text-sm">Comprobando premios…</p>}
  {rows&&visibles.length===0&&<p className="mt-6 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5 text-sm text-[#655B56]">No hay premios en esta vista.</p>}
  <section className="mt-5 grid gap-3 lg:grid-cols-2">
   {visibles.map(p=><article key={p.ownerId+':'+p.meta} className="min-w-0 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-5">
    <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="break-words text-lg font-semibold">{p.nombre}</h2>{!p.leido&&<span className="rounded-full bg-[#F4CAD8] px-3 py-1 text-xs font-semibold">Nuevo</span>}</div>
    <p className="mt-2 font-semibold text-[#294A38]">{RETO_PREMIOS[p.meta]} · <span className="[font-family:var(--font-poppins)]">{numero(p.meta)} puntos</span></p>
    <p className="mt-1 text-sm text-[#655B56]">Logrado: {fechaPremio(p.logrado)}</p>
    <p className="mt-1 text-sm text-[#655B56]">{p.puntos===null?'Facturación sin verificar':numero(p.puntos)+' puntos actuales'}{p.entregado?' · Entregado: '+fechaPremio(p.entregado):''}</p>
    <p className={'mt-3 text-sm font-semibold '+(p.enRevision?'text-[#7C1D2A]':'text-[#294A38]')}>{p.enRevision?'En revisión · El saldo verificado cambió':p.entregado?'Entregado':'Pendiente de entrega'}</p>
    <div className="mt-3 flex flex-wrap gap-2">
     {!p.leido&&<button className={btn} disabled={busy} onClick={()=>accion('read',p.meta,p.ownerId)}>Marcar como leído</button>}
     {!p.enRevision&&!p.entregado&&<button className={btn+' !bg-[#294A38] !text-white'} disabled={busy} onClick={()=>{if(window.confirm('¿Confirmás que '+p.nombre+' ya recibió '+RETO_PREMIOS[p.meta]+'?'))void accion('deliver',p.meta,p.ownerId)}}>Confirmar entrega</button>}
    </div>
   </article>)}
  </section>
 </main>
}
