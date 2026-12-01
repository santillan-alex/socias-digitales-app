'use client'
import { useRef,useState } from 'react'
import Link from 'next/link'
import { aliasCatalogoPersonal,esAliasPersonal,type EstadoMiCatalogo } from '@/lib/catalogo-personal'
const btn='inline-flex min-h-11 items-center justify-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2'
export default function MiCatalogoPersonal({inicial}:{inicial:EstadoMiCatalogo}){
 const actual=inicial.estado==='lista'?inicial.alias:null,elegible=inicial.estado==='lista'&&inicial.elegible
 const [guardado,setGuardado]=useState(actual),[alias,setAlias]=useState(actual?.alias??''),[consentimiento,setConsentimiento]=useState(actual?.consentimiento??false),[ocupado,setOcupado]=useState(false),[error,setError]=useState(''),[aviso,setAviso]=useState(''),[incierto,setIncierto]=useState(false)
 const lock=useRef(false)
 async function guardar(e:React.FormEvent){
  e.preventDefault();if(lock.current||incierto||!aliasCatalogoPersonal(alias)||!elegible&&(!guardado||consentimiento))return
  if(!guardado&&!window.confirm('Este alias quedará reservado y no se podrá cambiar. ¿Confirmás?'))return
  if(consentimiento&&!guardado?.consentimiento&&!window.confirm('¿Autorizás que tu alias se haga público cuando se verifique tu afiliación? Todavía no se publicará.'))return
  lock.current=true;setOcupado(true);setError('');setAviso('')
  try{
   const r=await fetch('/api/catalogo-personal',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({alias,consentimiento,esperado:guardado?.revision??null}),signal:AbortSignal.timeout(12000)}),body=await r.json()
   if(!r.ok){if(!guardado&&r.status===409&&body.error==='Ese alias no está disponible. Elegí otro.'){setError(body.error);return}throw Error(typeof body.error==='string'?body.error:'No pudimos confirmar el guardado.')}
   if(!esAliasPersonal(body.alias)||body.alias.alias!==alias||body.alias.consentimiento!==consentimiento||body.alias.revision!==(guardado?guardado.revision+1:1))throw Error('No pudimos confirmar el guardado.')
   setGuardado(body.alias);setAviso(consentimiento?'Alias y autorización guardados. Aún no se publicó tu catálogo.':'Alias guardado de forma privada. La publicación no está autorizada.')
  }catch(e){setError(e instanceof Error?e.message:'No pudimos confirmar el guardado.');setIncierto(true)}finally{setOcupado(false);lock.current=false}
 }
 return <main className="mx-auto min-w-0 max-w-3xl px-5 py-8 text-[#211C19] sm:px-8">
 <p className="text-xs font-semibold uppercase tracking-[.18em] text-[#294A38]">Tu negocio · Afiliadas</p><h1 className="mt-2 font-serif text-4xl">Mi catálogo personal.</h1><p className="mt-3 text-sm leading-6 text-[#655B56]">Reservá un alias. La muestra informativa tiene su propia autorización; la compra y su atribución siguen pendientes de verificación.</p>
 {inicial.estado!=='lista'?<p role={inicial.estado==='error'?'alert':'status'} className="mt-6 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 text-sm">{inicial.estado==='sin_confirmar'?'Confirmá tu correo.':inicial.estado==='error'?'No pudimos comprobar tu catálogo. Volvé a cargar.':'Esta función todavía está en preparación.'}</p>:
 <section className="mt-6 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-7"><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-[#F4CAD8] px-3 py-1 text-xs">En preparación</span><span className="text-xs text-[#746A64]">Sin publicación ni compras atribuidas</span></div>
 {!elegible&&!guardado?<p className="mt-4 text-sm leading-6">Este catálogo requiere una afiliación activa aprobada. Consultá con Flor.</p>:<form onSubmit={guardar} className="mt-5 space-y-4">
 <label className="block text-sm font-medium">Tu alias público<input type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} value={alias} onChange={e=>setAlias(e.target.value.toLowerCase())} required minLength={3} maxLength={32} disabled={Boolean(guardado)||ocupado||incierto} placeholder="maria-ventas" className="mt-2 w-full rounded-xl border border-[#D8CFC8] bg-white px-4 py-3 text-base"/></label>
 <p className="text-xs leading-5 text-[#655B56]">3 a 32 letras minúsculas y guiones; no incluyas información personal. Una vez reservado no cambia.</p>
 {aliasCatalogoPersonal(alias)&&<div className="min-w-0 rounded-2xl bg-[#FAF7F3] p-4"><p className="text-xs text-[#655B56]">Dirección prevista · aún no pública</p><p className="mt-2 break-all text-sm font-medium text-[#294A38]">app.sociasdigitales.com/catalogo/{alias}</p><p className="mt-2 text-xs text-[#655B56]">No compartas esta dirección todavía.</p></div>}
 <label className="flex items-start gap-3 rounded-xl border border-[#E7DDD5] p-4 text-sm leading-6"><input type="checkbox" checked={consentimiento} disabled={ocupado||incierto||!elegible&&!consentimiento} onChange={e=>setConsentimiento(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[#294A38]"/><span>Autorizo que este alias aparezca públicamente cuando se verifique la afiliación y se habilite el catálogo. Puedo retirar esta autorización.</span></label>
 <button disabled={ocupado||incierto||!aliasCatalogoPersonal(alias)||!elegible&&(!guardado||consentimiento)||Boolean(guardado&&guardado.consentimiento===consentimiento)} className={btn}>{ocupado?'Guardando…':guardado?'Guardar autorización':'Reservar mi alias'}</button>
 {aviso&&<p role="status" className="text-sm text-[#294A38]">{aviso} <button type="button" className="underline" onClick={()=>window.location.reload()}>Actualizar opciones de muestra</button></p>}{error&&<p role="alert" className="text-sm text-[#7C1D2A]">{error}</p>}{incierto&&<button type="button" className="min-h-11 underline" onClick={()=>window.location.reload()}>Recargar y comprobar</button>}
 </form>}</section>}
 <section className="mt-7 border-t border-[#E7DDD5] pt-6"><h2 className="font-serif text-2xl">Productos de Flor</h2><p className="mt-2 text-sm leading-6 text-[#655B56]">Reutilizaremos las fichas publicadas. No necesitás cargar productos nuevamente.</p><Link href="/catalogo" prefetch={false} className="mt-4 inline-flex min-h-11 items-center rounded-full border border-[#E7DDD5] px-5 text-sm font-medium text-[#294A38]">Ver catálogo común</Link></section>
 <Link href="/inicio" className="mt-6 inline-flex min-h-11 items-center text-sm font-medium text-[#294A38] underline">Volver a mi inicio</Link></main>
}
