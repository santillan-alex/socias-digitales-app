'use client'
import {useRef,useState} from 'react'
import Image from 'next/image'
import {createClient} from '@/lib/supabase/client'
import {preguntasVisiblesReto,normalizarRespuestaReto,estadoRespuestasReto,respuestaEncuestaReto,type VersionEncuestaReto,type RespuestaEncuestaReto,type ValorEncuestaReto} from '@/lib/reto-encuesta'
export default function EncuestaRetoForm({version,inicial,userId,nombreInicial,editar=false}:{version:VersionEncuestaReto;inicial:RespuestaEncuestaReto|null;userId:string;nombreInicial:string;editar?:boolean}){
 const [guardado,setGuardado]=useState(inicial),[datos,setDatos]=useState<Record<string,ValorEncuestaReto>>({...(!inicial?.respuestas.nombre&&nombreInicial?{nombre:nombreInicial}:{}),...inicial?.respuestas})
 const contexto={userId,supabaseUrl:process.env.NEXT_PUBLIC_SUPABASE_URL!}
 const [actual,setActual]=useState(()=>{const s=estadoRespuestasReto(version.definicion,inicial?.respuestas??{},inicial?.respondidas??[],inicial?.omitidas??[],contexto);return editar?version.definicion.preguntas[0].id:s.siguiente??version.definicion.preguntas[0].id})
 const [busy,setBusy]=useState(false),[subiendo,setSubiendo]=useState(false),[error,setError]=useState(''),[blocked,setBlocked]=useState(false),lock=useRef(false),heading=useRef<HTMLHeadingElement>(null)
 const visibles=preguntasVisiblesReto(version.definicion,datos),pregunta=visibles.find(p=>p.id===actual)??visibles[0],posicion=visibles.findIndex(p=>p.id===pregunta.id),valor=datos[pregunta.id]??null
 const ultimo=posicion===visibles.length-1
 function cambiar(value:ValorEncuestaReto){setDatos(old=>({...old,[pregunta.id]:value}));setError('')}
 async function avanzar(omitir=false){
  if(lock.current||subiendo||blocked)return
  let normalizado:ValorEncuestaReto;try{normalizado=normalizarRespuestaReto(pregunta,valor,omitir,contexto)}catch(e){setError(e instanceof Error?e.message:'Revisá tu respuesta.');return}
  const preguntaId=pregunta.id,previa=actual,respuestas={...datos,[preguntaId]:normalizado},siguientes=preguntasVisiblesReto(version.definicion,respuestas),index=siguientes.findIndex(p=>p.id===preguntaId),siguiente=siguientes[index+1]?.id
  lock.current=true;setBusy(true);setError('');setDatos(old=>({...old,[preguntaId]:normalizado}))
  if(siguiente&&!editar){setActual(siguiente);requestAnimationFrame(()=>heading.current?.focus())}
  try{
   const r=await fetch('/api/reto-diciembre/encuesta',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({versionId:version.id,expected:guardado?.revision??null,preguntaId,valor:normalizado,omitir}),signal:AbortSignal.timeout(20000)}),body=await r.json()
   const saved=body.respuesta
   const parsed=saved&&respuestaEncuestaReto({usuaria_id:saved.usuariaId,edicion:'reto-diciembre-2026',version_id:saved.versionId,version:saved.version,revision:saved.revision,respuestas:saved.respuestas,respondidas:saved.respondidas,omitidas:saved.omitidas,completado_at:saved.completadoAt,actualizado_at:saved.actualizadoAt},userId)
   if(!r.ok||!parsed||parsed.versionId!==version.id||parsed.revision!==(guardado?.revision??0)+1||parsed.respuestas[preguntaId]!==normalizado||!parsed.respondidas.includes(preguntaId)||typeof body.completa!=='boolean'||body.completa!==Boolean(parsed.completadoAt)||!(body.siguiente===null||typeof body.siguiente==='string'&&version.definicion.preguntas.some(p=>p.id===body.siguiente))||body.completa!==(body.siguiente===null))throw Error(typeof body.error==='string'?body.error:'No pudimos confirmar el guardado.')
   setGuardado(parsed)
   if(body.completa){window.location.assign(body.inscripcionConfirmada===true?'/reto-diciembre':'/registro/reto-diciembre');return}
   if(typeof body.siguiente==='string')setActual(body.siguiente)
  }catch(e){setActual(previa);setBlocked(true);setError((e instanceof Error?e.message:'No pudimos confirmar el guardado.')+' Tus respuestas siguen acá. Actualizá antes de reintentar.');requestAnimationFrame(()=>heading.current?.focus())}
  finally{lock.current=false;setBusy(false)}
 }
 async function subirFoto(event:React.ChangeEvent<HTMLInputElement>){
  const file=event.target.files?.[0];if(!file||subiendo||busy||blocked)return
  const extension=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'} as Record<string,string>)[file.type]
  if(!extension||file.size>5*1024*1024){setError('Elegí una foto JPG, PNG o WebP de hasta 5 MB.');return}
  setSubiendo(true);setError('')
  try{const db=createClient(),key=userId+'/reto-'+crypto.randomUUID()+'.'+extension,r=await db.storage.from('avatars').upload(key,file);if(r.error)throw Error();cambiar(db.storage.from('avatars').getPublicUrl(key).data.publicUrl)}catch{setError('No pudimos subir tu foto. Podés volver a intentar o usar tu inicial.')}
  finally{setSubiendo(false)}
 }
 const field='mt-5 min-h-12 w-full rounded-2xl border border-[#D8CFC8] bg-[#FFFDFA] px-4 py-4 text-base text-[#211C19] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#701F32]'
 return <main className="min-h-dvh bg-[#F4EFEA] px-5 pb-12 pt-6 text-[#211C19]">
  <header className="mx-auto flex max-w-4xl items-center justify-between gap-4"><Image src="/academy-horizontal-color.png" alt="Socias Digitales Academy" width={220} height={77} priority className="h-11 w-auto max-w-[65%] object-contain"/><a href="/perfil" className="inline-flex min-h-11 items-center text-xs text-[#655B56] underline">Mi cuenta</a></header>
  <section className="mx-auto mt-9 max-w-xl sm:mt-14"><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#701F32]">The Revolution Argentina · Reto Diciembre</p><h1 className="mt-3 font-serif text-3xl leading-tight sm:text-4xl">{version.definicion.titulo}</h1><p className="mt-4 text-sm leading-6 text-[#655B56]">{version.definicion.introduccion}</p>
   <div className="mt-7 flex items-center gap-4"><progress aria-label="Progreso de tu encuesta del Reto" max={visibles.length} value={posicion} className="h-1.5 min-w-0 flex-1 accent-[#701F32]"/><span className="text-xs tabular-nums text-[#655B56]">{posicion+1} de {visibles.length}</span></div>
   <form aria-busy={busy||subiendo} onSubmit={e=>{e.preventDefault();void avanzar()}} className="mt-6 rounded-[24px] border border-[#E7DDD5] bg-[#FFFDFA] p-6 sm:p-8">
    <h2 id="reto-pregunta" ref={heading} tabIndex={-1} className="font-impact text-xl leading-snug outline-none sm:text-2xl">{pregunta.pregunta}</h2>
    {['texto','telefono','fecha'].includes(pregunta.tipo)&&<input key={pregunta.id} aria-labelledby="reto-pregunta" type={pregunta.tipo==='fecha'?'date':pregunta.tipo==='telefono'?'tel':'text'} maxLength={pregunta.id==='nombre'?120:pregunta.tipo==='telefono'?30:160} autoComplete={pregunta.id==='nombre'?'name':pregunta.tipo==='telefono'?'tel':pregunta.id==='pais'?'country-name':pregunta.id==='provincia'?'address-level1':undefined} value={typeof valor==='string'?valor:''} onChange={e=>cambiar(e.target.value)} disabled={blocked||subiendo||busy&&ultimo} className={field}/>}
    {pregunta.tipo==='opciones'&&<div role="group" aria-labelledby="reto-pregunta" className="mt-5 space-y-2">{pregunta.opciones?.map(opcion=><button key={opcion} type="button" aria-pressed={valor===opcion} disabled={blocked||subiendo||busy&&ultimo} onClick={()=>cambiar(opcion)} className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm leading-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#701F32] ${valor===opcion?'border-[#701F32] bg-[#F4CAD8]':'border-[#E7DDD5] bg-[#FAF7F3]'}`}><span>{opcion}</span><span aria-hidden="true" className={`h-4 w-4 shrink-0 rounded-full border ${valor===opcion?'border-[#701F32] bg-[#701F32]':'border-[#D8CFC8]'}`}/></button>)}</div>}
    {pregunta.tipo==='booleano'&&<div role="group" aria-labelledby="reto-pregunta" className="mt-5 grid grid-cols-2 gap-3">{[true,false].map(v=><button key={String(v)} type="button" aria-pressed={valor===v} disabled={blocked||subiendo||busy&&ultimo} onClick={()=>cambiar(v)} className={`min-h-12 rounded-xl border px-4 py-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#701F32] ${valor===v?'border-[#701F32] bg-[#F4CAD8]':'border-[#E7DDD5] bg-[#FAF7F3]'}`}>{v?'Sí':'No'}</button>)}</div>}
    {pregunta.tipo==='foto'&&<div className="mt-5 flex flex-col items-center gap-4">{typeof valor==='string'&&valor?<Image src={valor} alt="Tu foto para esta edición del Reto" width={96} height={96} unoptimized className="h-24 w-24 rounded-full object-cover"/>:<div className="grid h-24 w-24 place-items-center rounded-full bg-[#F4CAD8] font-serif text-4xl text-[#701F32]">{String(datos.nombre||'S').slice(0,1).toUpperCase()}</div>}<label className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-[#D8CFC8] px-5 py-3 text-sm font-medium focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#701F32]">{subiendo?'Subiendo…':'Elegir foto'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy||subiendo||blocked} onChange={subirFoto} className="sr-only"/></label></div>}
    {error&&<p role="alert" className="mt-5 text-sm leading-6 text-[#7C1D2A]">{error}</p>}
    <div className="mt-7 flex items-center justify-between gap-3"><button type="button" disabled={posicion===0||busy||subiendo||blocked} onClick={()=>{setActual(visibles[posicion-1].id);setError('');requestAnimationFrame(()=>heading.current?.focus())}} className="min-h-11 text-sm text-[#655B56] underline disabled:opacity-40">Atrás</button><button type="submit" disabled={busy||subiendo||blocked} className="min-h-12 rounded-full bg-[#701F32] px-6 py-3 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#701F32]">{busy&&ultimo?'Guardando…':editar?'Guardar y volver':ultimo?'Entrar al Reto':'Continuar'}</button></div>
    {pregunta.opcional&&<button type="button" disabled={busy||subiendo||blocked} onClick={()=>void avanzar(true)} className="mt-4 min-h-11 w-full text-xs text-[#655B56] underline disabled:opacity-40">{pregunta.tipo==='foto'?'Usar mi inicial como foto':'Prefiero no responder'}</button>}
    {blocked&&<button type="button" onClick={()=>window.location.reload()} className="mt-3 min-h-11 w-full text-sm font-medium text-[#294A38] underline">Actualizar y comprobar</button>}
   </form>
   <p role="status" className="mt-4 text-center text-[11px] leading-5 text-[#655B56]">{busy?'Guardando tu respuesta… Podés completar la siguiente.':'Tus respuestas se guardan al avanzar.'}</p>
  </section>
 </main>
}
