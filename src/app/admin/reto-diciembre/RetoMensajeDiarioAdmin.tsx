'use client'
import {useEffect,useRef,useState} from 'react'
import {accionesMensajeReto,accionMensajeReto,construirMensajeDiarioReto,fechaEdicionMensaje,leerMensajeProgramadoReto,respaldoMensajeReto,type AccionMensajeReto,type MensajeProgramadoReto} from '@/lib/reto-mensaje-diario'
const api='/api/admin/reto-diciembre/mensaje-diario'
const input='mt-1 w-full min-w-0 rounded-xl border border-[#E7DDD5] bg-white px-3 py-3 text-base text-[#211C19] outline-offset-2 focus-visible:outline-[#7B2440]'
const btn='inline-flex min-h-11 items-center justify-center rounded-full bg-[#294A38] px-4 py-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] disabled:opacity-50'
type Registro=Record<string,MensajeProgramadoReto>
const lectura=(raw:unknown)=>{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null
 const x=raw as Record<string,unknown>
 if(typeof x.fecha!=='string'||!/^\d{4}-\d\d-\d\d$/.test(x.fecha)||!Array.isArray(x.mensajes)||x.mensajes.length>31)return null
 const mensajes:Registro={}
 for(const row of x.mensajes){const r=leerMensajeProgramadoReto(row);if(!r||mensajes[r.fecha])return null;mensajes[r.fecha]=r}
 return {fecha:x.fecha,mensajes}
}
const fechasEdicion=Array.from({length:31},(_,i)=>`2026-12-${String(i+1).padStart(2,'0')}`)
const fechaLinda=(fecha:string)=>new Intl.DateTimeFormat('es-AR',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(fecha+'T12:00:00Z'))
export default function RetoMensajeDiarioAdmin(){
 const [registro,setRegistro]=useState<Registro>({}),[hoy,setHoy]=useState(''),[fecha,setFecha]=useState(''),[apertura,setApertura]=useState(''),[mensaje,setMensaje]=useState(''),[accion,setAccion]=useState<AccionMensajeReto>(null),[revision,setRevision]=useState(0)
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[retry,setRetry]=useState(0),[stale,setStale]=useState(false)
 const lock=useRef(false)
 function cargarFecha(f:string,existentes:Registro){const r=existentes[f],base=respaldoMensajeReto(f);setFecha(f);setRevision(r?.revision??0);setApertura(r?.activo?r.apertura:'');setMensaje(r?.activo?r.mensaje:base.mensaje);setAccion(r?.activo?r.accion:base.accion);setStale(false);setNotice('');setError('')}
 useEffect(()=>{const c=new AbortController()
  void fetch(api,{cache:'no-store',credentials:'same-origin',signal:c.signal}).then(async r=>{const d=r.ok?lectura(await r.json()):null;if(!d)throw Error();if(c.signal.aborted)return;setRegistro(d.mensajes);setHoy(d.fecha);cargarFecha(fechaEdicionMensaje(d.fecha)?d.fecha:'2026-12-01',d.mensajes);setLoading(false)}).catch(()=>{if(!c.signal.aborted){setError('No pudimos cargar los saludos. Volvé a intentar.');setLoading(false)}})
  return()=>c.abort()
 },[retry])
 const edit=fechaEdicionMensaje(fecha)&&fecha>=hoy&&!loading&&!stale
 async function guardar(activo:boolean){
  if(lock.current||busy||!edit||!mensaje.trim()||mensaje.trim().length>240||apertura.trim().length>64)return
  lock.current=true;setBusy(true);setError('');setNotice('')
  const cuerpo={fecha,revision,apertura:apertura.trim(),mensaje:mensaje.trim(),accion,activo}
  try{const r=await fetch(api,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(cuerpo)}),d:unknown=await r.json()
   const v=d&&typeof d==='object'&&!Array.isArray(d)?d as Record<string,unknown>:null,guardado=r.ok&&v?.ok===true?leerMensajeProgramadoReto(v.mensaje):null
   if(!guardado||guardado.fecha!==fecha||guardado.revision!==revision+1||guardado.apertura!==cuerpo.apertura||guardado.mensaje!==cuerpo.mensaje||guardado.accion!==accion||guardado.activo!==activo)throw Error()
   const next={...registro,[fecha]:guardado};setRegistro(next);cargarFecha(fecha,next);setNotice(activo?(fecha===hoy?'Saludo de hoy guardado.':'Saludo programado.'): 'Se volvió al saludo automático.')
  }catch{setError('No pudimos confirmar el cambio. Actualizá antes de volver a guardar.');setStale(true)}finally{lock.current=false;setBusy(false)}
 }
 const preview=fechaEdicionMensaje(fecha)?construirMensajeDiarioReto('Socia',new Date(fecha+'T14:00:00Z'),{fecha,apertura:apertura.trim(),mensaje,accion,activo:true,revision:Math.max(1,revision)}):null
 const programados=Object.values(registro).filter(x=>x.activo).sort((a,b)=>a.fecha.localeCompare(b.fecha))
 return <section id="saludos-diarios" aria-labelledby="saludo-admin-titulo" className="mt-7 min-w-0 scroll-mt-24 rounded-2xl border border-[#E7DDD5] bg-[#FFFDFA] p-4 sm:p-6">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-[#7B2440]">Mi negocio · Reto Diciembre</p><h2 id="saludo-admin-titulo" className="mt-1 font-serif text-2xl">Saludo del día</h2><p className="mt-2 text-sm text-[#655B56]">Programá un mensaje para todas las alumnas. El saludo siempre se adapta al nombre y al horario argentino.</p></div><span className="rounded-full bg-[#F4CAD8] px-3 py-1 text-xs font-semibold text-[#7B2440]">{programados.length} programados</span></div>
  {loading?<p className="mt-4 text-sm" role="status">Cargando saludos…</p>:hoy&&fecha?<div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]">
   <form onSubmit={e=>{e.preventDefault();void guardar(true)}} className="min-w-0 space-y-3">
    <label className="block text-sm font-medium">Fecha del saludo<select className={input} value={fecha} disabled={busy} onChange={e=>{if(fechaEdicionMensaje(e.currentTarget.value))cargarFecha(e.currentTarget.value,registro)}}>{fechasEdicion.map(d=><option key={d} value={d}>{fechaLinda(d)}{d===hoy?" · Hoy":""}</option>)}</select></label>
    {fecha<hoy?<p className="text-xs text-[#746A64]">El día ya pasó. Podés consultar lo programado, sin editar el pasado.</p>:null}
    <label className="block text-sm font-medium">Frase del saludo (opcional)<input className={input} maxLength={64} disabled={!edit||busy} placeholder="Ej. ¡Vamos por una gran semana!" value={apertura} onChange={e=>setApertura(e.currentTarget.value)}/></label>
    <label className="block text-sm font-medium">Mensaje del día<textarea className={input} rows={3} maxLength={240} required disabled={!edit||busy} value={mensaje} onChange={e=>setMensaje(e.currentTarget.value)}/><span className="text-xs text-[#746A64]">{mensaje.length}/240</span></label>
    <label className="block text-sm font-medium">Acción rápida<select className={input} disabled={!edit||busy} value={accion??''} onChange={e=>{const x=e.currentTarget.value||null;if(accionMensajeReto(x))setAccion(x)}}><option value="">Sin botón</option><option value="agenda">Organizá tu agenda</option><option value="tareas">Elegí tu próxima tarea</option><option value="clases">Mirá tus clases</option></select></label>
    <div className="flex flex-wrap gap-2"><button className={btn} disabled={!edit||busy||!mensaje.trim()}>{busy?'Guardando…':fecha===hoy?'Guardar saludo':'Programar saludo'}</button>{registro[fecha]?.activo&&<button type="button" disabled={!edit||busy} className="min-h-11 rounded-full border border-[#E7DDD5] px-4 py-2 text-sm font-semibold text-[#655B56] disabled:opacity-50" onClick={()=>void guardar(false)}>Volver al automático</button>}</div>
   </form>
   <div className="min-w-0 space-y-3"><div className="min-w-0 rounded-2xl border border-[#EAD7DF] bg-[#FBF0F3] p-5 text-[#655B56]"><p className="text-xs font-medium text-[#746A64]">Vista previa · {fechaLinda(fecha)}</p><h3 className="mt-3 break-words font-serif text-2xl font-medium" style={{color:'#294A38'}}>{preview?.saludo??"Buenos días, Socia."}</h3><p className="mt-2 break-words text-sm leading-6">{mensaje||'Escribí tu mensaje.'}</p>{accion&&<span className="mt-4 inline-flex min-h-10 items-center rounded-full bg-[#294A38] px-3 text-xs font-medium text-white">{accionesMensajeReto[accion]} ↗</span>}</div>
    <div className="rounded-xl border border-[#E7DDD5] p-3"><h3 className="text-sm font-semibold">Calendario editorial</h3>{!programados.length?<p className="mt-2 text-xs text-[#746A64]">Por ahora, cada día tiene su mensaje automático.</p>:<ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">{programados.map(x=><li key={x.fecha}><button type="button" disabled={busy} onClick={()=>cargarFecha(x.fecha,registro)} className="flex min-h-10 w-full min-w-0 gap-2 rounded-lg p-2 text-left text-xs hover:bg-[#F4CAD8]"><strong className="shrink-0">{fechaLinda(x.fecha)}</strong><span className="line-clamp-2 min-w-0 break-words text-[#655B56]">{x.mensaje}</span></button></li>)}</ul>}</div></div>
  </div>:null}
  {error&&<p className="mt-3 text-sm font-semibold text-[#7C1D2A]" role="alert">{error}</p>}{notice&&<p className="mt-3 text-sm font-semibold text-[#294A38]" role="status">{notice}</p>}
  {(!loading&&!hoy||stale)&&<button type="button" onClick={()=>{setLoading(true);setError('');setStale(false);setRetry(n=>n+1)}} className="mt-3 min-h-11 text-sm font-semibold text-[#294A38] underline">Actualizar mensajes</button>}
 </section>
}
