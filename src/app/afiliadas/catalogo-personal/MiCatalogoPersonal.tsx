'use client'
import { useRef,useState } from 'react'
import Link from 'next/link'
import {useRouter} from 'next/navigation'
import { aliasCatalogoPersonal,esAliasPersonal,type EstadoMiCatalogo } from '@/lib/catalogo-personal'
const btn='inline-flex min-h-11 items-center justify-center rounded-full bg-[#294A38] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2'
export default function MiCatalogoPersonal({inicial,enlacesHabilitados=false,automatic=false,retoEstado}:{inicial:EstadoMiCatalogo;enlacesHabilitados?:boolean;automatic?:boolean;retoEstado?:'aprobada'|'pendiente'|'revocada'}){
 const router=useRouter()
 const actual=inicial.estado==='lista'?inicial.alias:null,elegible=inicial.estado==='lista'&&inicial.elegible
 const [guardado,setGuardado]=useState(actual),[alias,setAlias]=useState(actual?.alias??''),[ocupado,setOcupado]=useState(false),[error,setError]=useState(''),[aviso,setAviso]=useState(''),[incierto,setIncierto]=useState(false)
 const consentimiento=false
 const lock=useRef(false)
 async function guardar(e:React.FormEvent){
  e.preventDefault();if(lock.current||incierto||!aliasCatalogoPersonal(alias)||!elegible&&(!guardado||consentimiento))return
  if(!guardado&&!window.confirm('Este alias quedará reservado de forma privada y no se podrá cambiar. ¿Confirmás?'))return
  lock.current=true;setOcupado(true);setError('');setAviso('')
  try{
   const r=await fetch('/api/catalogo-personal',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({alias,consentimiento,esperado:guardado?.revision??null}),signal:AbortSignal.timeout(12000)}),body=await r.json()
   if(!r.ok){if(!guardado&&r.status===409&&body.error==='Ese alias no está disponible. Elegí otro.'){setError(body.error);return}throw Error(typeof body.error==='string'?body.error:'No pudimos confirmar el guardado.')}
   if(!esAliasPersonal(body.alias)||body.alias.alias!==alias||body.alias.consentimiento!==consentimiento||body.alias.revision!==(guardado?guardado.revision+1:1))throw Error('No pudimos confirmar el guardado.')
   setGuardado(body.alias);setAviso('Alias guardado. Ya podés continuar con tu catálogo.');router.refresh()
  }catch(e){setError(e instanceof Error?e.message:'No pudimos confirmar el guardado.');setIncierto(true)}finally{setOcupado(false);lock.current=false}
 }
 return <main className="mx-auto min-w-0 max-w-3xl px-5 pb-2 pt-7 text-[#211C19] sm:px-8 sm:pt-8">
 <nav aria-label="Volver a la plataforma" className="mb-5"><Link href={automatic||retoEstado?'/reto-diciembre':'/inicio'} prefetch={false} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#E7DDD5] bg-[#FFFDFA] px-4 text-sm font-medium text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#294A38]"><span aria-hidden="true">←</span> {automatic||retoEstado?'Volver al Reto':'Volver a mi inicio'}</Link></nav>
 <header className="rounded-[24px] border border-[#E7DDD5] bg-[#F4CAD8] px-5 py-6 sm:px-8 sm:py-8">
  <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#294A38]">Tu negocio · {automatic||retoEstado?'Reto Diciembre':'Afiliadas'}</p>
  <h1 className="mt-2 font-serif text-3xl font-semibold tracking-[-.035em] sm:text-4xl">Mi catálogo personal.</h1>
  <p className="mt-3 max-w-lg text-sm leading-6 text-[#294A38]">{retoEstado==='pendiente'?(automatic?'Conectá tu cuenta Whop y pegá un enlace de un producto. Tu acceso se activa al verificarse tu afiliación.':'Tu inscripción al Reto todavía está pendiente. Cuando se habilite tu acceso, vas a poder conectar tu cuenta Whop y activar tu catálogo.'):retoEstado==='revocada'?'Tu acceso al Reto está retirado. Podés consultar tu estado y gestionar las autorizaciones anteriores.':inicial.estado==='lista'&&!elegible?'Tu acceso actual no incluye el catálogo de ventas. Si tenías una autorización anterior, podés retirarla desde acá.':automatic?'Elegí el nombre de tu catálogo, conectá tu cuenta Whop y pegá el enlace de un producto para activar tu espacio.':enlacesHabilitados?'Elegí el nombre de tu catálogo y conectá tu cuenta con un enlace de Whop. Flor revisará la vinculación.':'Reservá el nombre de tu catálogo y elegí cuándo compartirlo.'}</p>
  {automatic&&<a href="#conexion-whop" className={`${btn} mt-5`}>Conectar mi enlace <span aria-hidden="true">→</span></a>}
 </header>
 {inicial.estado!=='lista'?<p role={inicial.estado==='error'?'alert':'status'} className="mt-5 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 text-sm">{inicial.estado==='sin_confirmar'?'Confirmá tu correo.':inicial.estado==='error'?'No pudimos comprobar tu catálogo. Volvé a cargar.':'Esta función todavía está en preparación.'}</p>:
 <section id="alias-catalogo" className="mt-5 scroll-mt-6 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-5 sm:p-7">
  <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-impact text-xl font-semibold tracking-tight">Tu alias</h2><span className="rounded-full bg-[#F4CAD8] px-3 py-1.5 text-xs font-medium text-[#294A38]">{guardado?'Alias reservado':elegible?'Alias por reservar':'Acceso no habilitado'}</span></div>
  {!elegible&&!guardado?<p className="mt-4 text-sm leading-6 text-[#655B56]">{automatic?'Tu catálogo necesita una afiliación activa en Whop.':'Este catálogo requiere una afiliación activa aprobada. Consultá con Flor.'}</p>:
   <form onSubmit={guardar} className="mt-5 space-y-4">
    <label className="block text-sm font-medium">Nombre de tu catálogo<input type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} value={alias} onChange={e=>setAlias(e.target.value.toLowerCase())} required minLength={3} maxLength={32} disabled={Boolean(guardado)||ocupado||incierto} placeholder="mi-tienda" aria-describedby="alias-personal-ayuda" className="mt-2 min-h-11 w-full rounded-xl border border-[#D8CFC8] bg-[#FAF7F3] px-4 py-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#294A38] disabled:text-[#655B56]"/></label>
    <p id="alias-personal-ayuda" className="text-xs leading-5 text-[#655B56]">{guardado?'El alias reservado no se puede cambiar.':'3 a 32 letras minúsculas y guiones; no incluyas información personal ni nombres completos. Una vez reservado no cambia.'}</p>
    {guardado?.consentimiento&&<p className="text-sm leading-6 text-[#655B56]">Podés retirar una autorización de publicación anterior. No se otorgan nuevas autorizaciones en esta etapa.</p>}
    <p className="text-sm leading-6 text-[#655B56]">Reservar el alias por sí solo no autoriza su publicación.</p>
    {(!guardado||guardado.consentimiento)&&<button disabled={ocupado||incierto||!aliasCatalogoPersonal(alias)||!elegible&&(!guardado||consentimiento)||Boolean(guardado&&guardado.consentimiento===consentimiento)} className={`${btn} w-full sm:w-auto`}>{ocupado?'Guardando…':guardado?(guardado.consentimiento?'Retirar autorización anterior':'Alias reservado'):'Reservar mi alias'}</button>}
    {aviso&&<p role="status" className="text-sm text-[#294A38]">{aviso}</p>}{error&&<p role="alert" className="text-sm text-[#7C1D2A]">{error}</p>}{incierto&&<button type="button" className="min-h-11 text-sm font-medium text-[#294A38] underline" onClick={()=>window.location.reload()}>Recargar y comprobar</button>}
   </form>}
 </section>}
 {elegible&&<section aria-label="Afiliación Whop" className="mt-5 rounded-[24px] border border-[#E7DDD5] bg-[#FAF7F3] p-5 sm:p-7">
  <div className="flex flex-wrap items-center justify-between gap-4">
   <div className="min-w-0 max-w-[27rem]"><p className="text-xs font-semibold uppercase tracking-[.12em] text-[#294A38]">Ventas · MujerBlack</p><h2 className="mt-1 font-impact text-xl font-semibold tracking-tight">Afiliación en Whop</h2><p className="mt-2 text-sm leading-6 text-[#655B56]">{automatic?'Afiliate a MujerBlack. Después conectá esa misma cuenta de Whop y pegá el enlace de un producto.':'Solicitá tu afiliación. Una vez aprobada, pegá el enlace de un producto para conectar tu catálogo.'}</p></div>
   <a href="https://whop.com/mujerblack/affiliates" target="_blank" rel="noopener noreferrer" className={`${btn} w-full sm:w-auto`}>{automatic?'Afiliarme a MujerBlack':'Afiliarme a Flor en Whop'}</a>
  </div>
 </section>}
 {elegible&&<section className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[#E7DDD5] py-4">
  <div className="min-w-0"><h2 className="font-impact text-lg font-semibold">Productos de Flor</h2><p className="mt-1 text-sm leading-5 text-[#655B56]">Tu catálogo muestra la selección de productos publicada por Flor.</p></div>
  <Link href="/catalogo" prefetch={false} className="inline-flex min-h-11 items-center rounded-full border border-[#E7DDD5] bg-[#FFFDFA] px-5 text-sm font-medium text-[#294A38] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#294A38]">Ver catálogo común</Link>
 </section>}
 </main>
}
