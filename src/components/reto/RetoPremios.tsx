'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import Link from 'next/link'
import {RETO_PREMIOS,type PremioReto,type PremioRetoAdmin,type MetaReto} from '@/lib/reto-prizes'
const studentPath='/api/reto-diciembre/premios',adminPath='/api/admin/reto-diciembre/premios'
export const btn='inline-flex min-h-11 items-center justify-center rounded-full border border-[#D7CBC3] bg-white px-4 py-2 text-sm font-semibold text-[#294A38] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38]'
export const numero=(value:number)=>new Intl.NumberFormat('es-AR',{maximumFractionDigits:2}).format(value)
export const fechaPremio=(value:string)=>new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Cordoba',day:'numeric',month:'short',year:'numeric'}).format(new Date(value))

export function usePremiosReto<T extends PremioReto>(admin:boolean){
 const path=admin?adminPath:studentPath,[rows,setRows]=useState<T[]|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[unavailable,setUnavailable]=useState(false)
 const generation=useRef(0),locked=useRef(false)
 const actualizar=useCallback(async()=>{
  if(locked.current)return
  const current=++generation.current
  try{
   const r=await fetch(path,{cache:'no-store'}),d=await r.json()
   if(generation.current!==current)return
   if(r.status===404){setUnavailable(true);setRows(null);return}
   if(!r.ok||!Array.isArray(d.premios))throw Error('No pudimos comprobar los premios. Volvé a intentar.')
   setUnavailable(false);setRows(d.premios);setError('')
  }catch{if(generation.current===current){setRows(null);setError('No pudimos comprobar los premios. Volvé a intentar.')}}
 },[path])
 useEffect(()=>{
  void actualizar()
  const refresh=()=>{if(document.visibilityState==='visible')void actualizar()}
  document.addEventListener('visibilitychange',refresh);window.addEventListener('focus',refresh)
  const timer=window.setInterval(refresh,60_000)
  return()=>{++generation.current;window.clearInterval(timer);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('focus',refresh)}
 },[actualizar])
 async function accion(action:'read'|'deliver',meta:MetaReto,ownerId?:string){
  if(locked.current)return
  locked.current=true;++generation.current;setBusy(true);setError('')
  try{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,meta,confirmed:true,...(admin?{ownerId}:{})})}),d=await r.json()
   if(!r.ok||!Array.isArray(d.premios))throw Error(typeof d.error==='string'?d.error:'No pudimos confirmar el cambio.')
   setRows(d.premios)
  }catch(e){setRows(null);setError(e instanceof Error?e.message:'No pudimos confirmar el cambio.')}finally{locked.current=false;setBusy(false)}
 }
 return {rows,error,busy,unavailable,actualizar,accion}
}
export default function RetoPremios(){
 const {rows,error,busy,unavailable,actualizar,accion}=usePremiosReto<PremioReto>(false)
 if(unavailable||(!rows&&!error)||rows?.length===0)return null
 if(error)return <p className="my-4 text-sm text-[#655B56]">No pudimos comprobar tus premios. <button onClick={actualizar} className="min-h-11 font-semibold underline">Reintentar</button></p>
 return <section className="my-6 space-y-3" aria-label="Tus premios">
 <h2 className="font-serif text-xl text-[#294A38]">Tus premios</h2>
 {(rows??[]).map(p=>p.enRevision?<article key={p.meta} className="rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-4 text-sm"><p className="font-semibold">Meta de {numero(p.meta)} puntos · En revisión</p><p className="mt-1 text-[#655B56]">Tu facturación verificada cambió. {p.entregado?'El registro de entrega se conserva.':'El premio se revisará cuando se confirme tu progreso.'}</p></article>:
 <article role={!p.leido?'status':undefined} key={p.meta} className={"min-w-0 break-words rounded-2xl border p-4 sm:p-5 "+(!p.leido?'border-[#E8A9C1] bg-[#F4CAD8]':'border-[#D6E0D5] bg-[#F2F6F0]')}>
  <div className="flex min-w-0 items-start justify-between gap-3"><p className="min-w-0 text-xs font-semibold uppercase tracking-wider text-[#294A38]">{p.entregado?'Premio entregado':'Objetivo cumplido'}</p>
  {!p.leido&&<span aria-hidden="true" className="shrink-0 text-3xl leading-none">🎉</span>}</div>
  <h3 className="mt-2 text-lg font-semibold text-[#294A38]">{!p.leido?'¡Felicitaciones, lo lograste!':'¡Meta alcanzada!'}</h3>
  <p className="mt-2 text-sm text-[#294A38]">Llegaste a <strong className="[font-family:var(--font-poppins)]">{numero(p.meta)} puntos</strong> y ganaste: <strong>{RETO_PREMIOS[p.meta]}</strong>.</p>
  {!p.entregado&&<p className="mt-1 text-sm text-[#655B56]">Flor ya tiene tu logro registrado para coordinar el premio.</p>}
  {!p.leido&&<button className={btn+' mt-4'} disabled={busy} onClick={()=>accion('read',p.meta)}>¡Gracias!</button>}
 </article>)}
 </section>
}
export function RetoPremiosBadge({soloPendientes=false}:{soloPendientes?:boolean}={}){
 const {rows,unavailable}=usePremiosReto<PremioRetoAdmin>(true)
 if(unavailable||rows===null)return null
 const unread=rows.filter(p=>!p.leido).length,pendientes=rows.filter(p=>!p.enRevision&&!p.entregado).length,revision=rows.filter(p=>p.enRevision).length
 if(soloPendientes&&unread+pendientes+revision===0)return null
 return <Link href="/admin/reto-diciembre/premios" className="mt-4 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-[#E7DDD5] bg-[#FFFDFA] px-4 py-3 text-sm hover:border-[#E8A9C1] focus-visible:outline-2 focus-visible:outline-[#294A38]"><span className="font-semibold text-[#294A38]">🎁 Premios del ranking →</span>{unread>0&&<span className="rounded-full bg-[#F4CAD8] px-3 py-1 font-semibold">{unread} nuevos</span>}<span className="text-[#655B56]">{pendientes} por entregar{revision>0?' · '+revision+' en revisión':''}</span></Link>
}
